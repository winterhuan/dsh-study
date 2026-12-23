import { randomUUID } from 'node:crypto';
import { assetSchema, intakeSchema, isUnassignedAssessment, workbookJobSchema, workbookRecaptureSchema } from "./intake-schema.js";
import { pageSchema } from "./schema.js";
/** Intake metadata uses page-local revisions and the existing workspace transaction queue. */
export class WorkbookIntakeStore {
    db;
    migrated = new Set();
    constructor(db) {
        this.db = db;
        db.exec(`CREATE TABLE IF NOT EXISTS workbook_assets(id TEXT PRIMARY KEY,workbook TEXT NOT NULL REFERENCES workbooks(id),request TEXT,body TEXT NOT NULL CHECK(json_valid(body)),UNIQUE(workbook,request)) STRICT;
      CREATE INDEX IF NOT EXISTS workbook_assets_workbook ON workbook_assets(workbook);
      CREATE TABLE IF NOT EXISTS workbook_intake(page TEXT PRIMARY KEY REFERENCES workbook_pages(id),rev INTEGER NOT NULL,body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
      CREATE TABLE IF NOT EXISTS workbook_jobs(id TEXT PRIMARY KEY,workbook TEXT NOT NULL REFERENCES workbooks(id),owner TEXT NOT NULL,body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
      CREATE INDEX IF NOT EXISTS workbook_jobs_owner ON workbook_jobs(owner);
      CREATE TABLE IF NOT EXISTS workbook_recaptures(id TEXT PRIMARY KEY,workbook TEXT NOT NULL REFERENCES workbooks(id),owner TEXT NOT NULL,body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
      CREATE INDEX IF NOT EXISTS workbook_recaptures_owner_workbook ON workbook_recaptures(owner, workbook);
      CREATE TABLE IF NOT EXISTS workbook_splits(source_page TEXT PRIMARY KEY REFERENCES workbook_pages(id),source_revision INTEGER NOT NULL,left_page TEXT NOT NULL REFERENCES workbook_pages(id),right_page TEXT NOT NULL REFERENCES workbook_pages(id),axis TEXT NOT NULL CHECK(axis IN ('horizontal','vertical'))) STRICT;`);
    }
    authorize(owner, workbookId) {
        if (!this.db.prepare('SELECT id FROM workbooks WHERE id=? AND owner=?').get(workbookId, owner))
            throw new Error('找不到这本练习册');
    }
    /** Resolve a workbook only through its learner-and-term owner. */
    workbook(owner, workbookId) {
        this.authorize(owner, workbookId);
        return JSON.parse(String(this.db.prepare('SELECT body FROM workbooks WHERE id=? AND owner=?').get(workbookId, owner).body));
    }
    /** Backfill stable capture identities without inventing legacy timestamps or altering page bodies. */
    migrate(owner, workbookId, preloadedPages) {
        this.authorize(owner, workbookId);
        const pages = preloadedPages ?? this.db.prepare('SELECT body FROM workbook_pages WHERE workbook=? ORDER BY rowid').all(workbookId).map(row => pageSchema.parse(JSON.parse(String(row.body))));
        const cacheKey = `${owner}\0${workbookId}`;
        if (this.migrated.has(cacheKey))
            return pages;
        const existingAssets = new Set(this.db.prepare('SELECT id FROM workbook_assets WHERE workbook=?').all(workbookId).map(row => String(row.id)));
        const existingIntakes = new Set(this.db.prepare('SELECT i.page FROM workbook_intake i JOIN workbook_pages p ON p.id=i.page WHERE p.workbook=?').all(workbookId).map(row => String(row.page)));
        const missingAssets = [];
        const missingIntakes = [];
        pages.forEach((page, i) => {
            for (const photo of page.photos) {
                if (!existingAssets.has(photo.id)) {
                    missingAssets.push({ id: photo.id, workbookId, pageId: page.id, photoId: photo.id, batchId: 'legacy-' + workbookId, captureSeq: i + 1, uploadedAt: null, deviceRequestId: null, sha256: photo.sha256, role: photo.id === page.answerKey ? 'key' : 'work' });
                }
            }
            if (!existingIntakes.has(page.id))
                missingIntakes.push(page);
        });
        if (missingAssets.length || missingIntakes.length) {
            this.db.exec('BEGIN IMMEDIATE');
            try {
                const insertAsset = this.db.prepare('INSERT OR IGNORE INTO workbook_assets VALUES(?,?,?,?)');
                for (const asset of missingAssets)
                    insertAsset.run(asset.id, workbookId, null, JSON.stringify(asset));
                for (const page of missingIntakes) {
                    if (!this.raw(page.id))
                        this.put(page, this.fresh(page), 0);
                }
                this.db.exec('COMMIT');
            }
            catch (error) {
                this.db.exec('ROLLBACK');
                throw error;
            }
        }
        this.migrated.add(cacheKey);
        return pages;
    }
    /** One request identity cannot be reused for a different upload. */
    requested(owner, workbookId, request) {
        this.authorize(owner, workbookId);
        const row = this.db.prepare('SELECT body FROM workbook_assets WHERE workbook=? AND request=?').get(workbookId, request);
        return row ? assetSchema.parse(JSON.parse(String(row.body))) : undefined;
    }
    /** Open phone-facing requests are durable until a matching upload is accepted. */
    recaptures(owner, workbookId) {
        if (workbookId)
            this.authorize(owner, workbookId);
        const rows = workbookId
            ? this.db.prepare('SELECT body FROM workbook_recaptures WHERE owner=? AND workbook=? ORDER BY rowid').all(owner, workbookId)
            : this.db.prepare('SELECT body FROM workbook_recaptures WHERE owner=? ORDER BY rowid').all(owner);
        return rows.map(row => workbookRecaptureSchema.parse(JSON.parse(String(row.body)))).filter(value => value.resolvedAt === null);
    }
    recapture(owner, workbookId, id) {
        const value = this.recaptures(owner, workbookId).find(item => item.id === id);
        if (!value)
            throw new Error('找不到补拍任务');
        return value;
    }
    /** Resolve a task only after the exact workbook upload has been retained. */
    resolveRecapture(owner, workbookId, id) {
        this.authorize(owner, workbookId);
        const row = this.db.prepare('SELECT body FROM workbook_recaptures WHERE id=? AND owner=? AND workbook=?').get(id, owner, workbookId);
        if (!row)
            throw new Error('找不到补拍任务');
        const task = workbookRecaptureSchema.parse(JSON.parse(String(row.body)));
        if (task.resolvedAt === null)
            this.db.prepare('UPDATE workbook_recaptures SET body=? WHERE id=?').run(JSON.stringify({ ...task, resolvedAt: Date.now() }), id);
    }
    split(sourcePage) {
        const row = this.db.prepare('SELECT source_revision,left_page,right_page,axis FROM workbook_splits WHERE source_page=?').get(sourcePage);
        return row ? { sourceRevision: Number(row.source_revision), leftPage: String(row.left_page), rightPage: String(row.right_page), axis: String(row.axis) } : undefined;
    }
    saveSplit(sourcePage, sourceRevision, leftPage, rightPage, axis) {
        this.db.prepare('INSERT INTO workbook_splits VALUES(?,?,?,?,?)').run(sourcePage, sourceRevision, leftPage, rightPage, axis);
    }
    /** Derived crops keep the original upload asset addressable and identify their source. */
    captureDerived(owner, page, sourcePage, crop) {
        this.authorize(owner, page.workbookId);
        const photo = page.photos.find(item => item.id === page.sourceId);
        const asset = { id: photo.id, workbookId: page.workbookId, pageId: page.id, photoId: photo.id, batchId: `split-${sourcePage}`, captureSeq: crop === 'left' || crop === 'top' ? 1 : 2, uploadedAt: Date.now(), deviceRequestId: null, sha256: photo.sha256, role: 'work', derivedFrom: sourcePage, crop };
        this.db.prepare('INSERT OR IGNORE INTO workbook_assets VALUES(?,?,?,?)').run(asset.id, page.workbookId, null, JSON.stringify(asset));
        this.put(page, this.fresh(page), 0);
    }
    /** Create one task per missing printed page, or one replacement task per referenced page. */
    createRecaptures(owner, workbookId, reason, pageIds, detail, pages) {
        this.authorize(owner, workbookId);
        const selected = pages.filter(page => page.workbookId === workbookId && pageIds.includes(page.id));
        if (selected.length !== pageIds.length)
            throw new Error('补拍任务包含不属于当前练习册的页面');
        const created = [];
        const insert = (task) => {
            const prior = this.db.prepare('SELECT body FROM workbook_recaptures WHERE owner=? AND workbook=?').all(owner, workbookId)
                .map(row => workbookRecaptureSchema.parse(JSON.parse(String(row.body))))
                .find(value => value.resolvedAt === null && value.kind === task.kind && value.role === task.role && (task.kind === 'missing'
                ? value.section === task.section && value.printedPage === task.printedPage
                : value.pageId === task.pageId));
            if (prior) {
                created.push(prior);
                return;
            }
            this.db.prepare('INSERT INTO workbook_recaptures VALUES(?,?,?,?)').run(task.id, workbookId, owner, JSON.stringify(task));
            created.push(task);
        };
        if (reason === 'gap') {
            const range = detail.match(/(?:^|:)\s*(\d+)(?:\s*-\s*(\d+))?/u);
            if (!range)
                throw new Error('缺页任务缺少可识别的页码范围');
            const from = Number(range[1]), to = Number(range[2] ?? range[1]);
            if (to < from || to - from > 100)
                throw new Error('缺页范围过大，请分段发起补拍');
            const section = detail.split(':', 1)[0]?.trim() || selected[0] && this.get(selected[0]).organization?.section || 'main';
            let slot = Number(this.db.prepare('SELECT COALESCE(MAX(num),0) AS n FROM workbook_pages WHERE workbook=?').get(workbookId)?.n ?? 0);
            slot = Math.max(slot, ...this.recaptures(owner, workbookId).map(task => task.number));
            for (let printed = from; printed <= to; printed++) {
                const prior = this.db.prepare('SELECT body FROM workbook_recaptures WHERE owner=? AND workbook=?').all(owner, workbookId)
                    .map(row => workbookRecaptureSchema.parse(JSON.parse(String(row.body))))
                    .find(value => value.resolvedAt === null && value.kind === 'missing' && value.section === section && value.printedPage === String(printed));
                if (prior)
                    created.push(prior);
                else
                    insert(workbookRecaptureSchema.parse({ id: randomUUID(), workbookId, pageId: null, kind: 'missing', role: 'work', section, printedPage: String(printed), number: ++slot, reason, detail, createdAt: Date.now(), resolvedAt: null }));
            }
        }
        else {
            for (const page of selected) {
                const organization = this.get(page).organization;
                insert(workbookRecaptureSchema.parse({ id: randomUUID(), workbookId, pageId: page.id, kind: 'replace', role: organization?.role === 'answer_key' ? 'key' : 'work', section: organization?.section || 'main', printedPage: organization?.printedPage || String(page.number), number: page.number, reason, detail, createdAt: Date.now(), resolvedAt: null }));
            }
        }
        return created;
    }
    /** Register an original only after its bytes have been durably retained. */
    capture(owner, page, input, photoId = page.sourceId) {
        this.authorize(owner, page.workbookId);
        const photo = page.photos.find(item => item.id === photoId);
        const asset = assetSchema.parse({ id: input.requestId ?? photoId, workbookId: page.workbookId, pageId: page.id, photoId, batchId: input.batchId ?? 'upload-' + page.workbookId, captureSeq: input.captureSeq ?? page.number, uploadedAt: Date.now(), deviceRequestId: input.requestId ?? null, recaptureId: input.recaptureId, sha256: photo.sha256, role: photoId === page.answerKey ? 'key' : 'work' });
        this.db.prepare('INSERT OR IGNORE INTO workbook_assets VALUES(?,?,?,?)').run(asset.id, page.workbookId, input.requestId ?? null, JSON.stringify(asset));
        if (!this.raw(page.id))
            this.put(page, this.fresh(page), 0);
    }
    /** Order pages by capture sequence within a batch and upload time across batches. */
    captureOrder(page) {
        const row = this.db.prepare(`SELECT rowid,body FROM workbook_assets
      WHERE workbook=? AND json_extract(body,'$.pageId')=? AND json_extract(body,'$.photoId')=?
      ORDER BY rowid DESC LIMIT 1`).get(page.workbookId, page.id, page.sourceId);
        if (!row)
            return { batchId: '', captureSeq: page.number, uploadedAt: null, ordinal: 0 };
        const asset = assetSchema.parse(JSON.parse(String(row.body)));
        return { batchId: asset.batchId, captureSeq: asset.captureSeq, uploadedAt: asset.uploadedAt, ordinal: Number(row.rowid) };
    }
    raw(pageId) {
        const row = this.db.prepare('SELECT body FROM workbook_intake WHERE page=?').get(pageId);
        return row ? intakeSchema.parse(JSON.parse(String(row.body))) : undefined;
    }
    fresh(page) {
        return { pageId: page.id, sourceId: page.sourceId, sha256: page.photos.find(photo => photo.id === page.sourceId).sha256, revision: 1, pageRevision: page.revision, indexHash: '', preflight: null, organization: null, approval: 'pending', organizationReview: null, transcriptionReview: null, transcriptionHash: '', repairs: 0, acceptedIssues: [], message: '' };
    }
    /** A changed source invalidates all automatic approvals without removing its old assets. */
    get(page) {
        const prior = this.raw(page.id);
        if (!prior)
            return this.fresh(page);
        if (prior.sourceId !== page.sourceId || prior.sha256 !== page.photos.find(photo => photo.id === page.sourceId).sha256)
            return { ...this.fresh(page), revision: prior.revision };
        return prior;
    }
    /** Caller holds StudentRecords.run; unrelated pages do not participate in this CAS. */
    put(page, value, revision) {
        const next = intakeSchema.parse({ ...value, pageRevision: page.revision, revision: revision + 1 });
        if (!revision)
            this.db.prepare('INSERT INTO workbook_intake VALUES(?,?,?)').run(page.id, 1, JSON.stringify(next));
        else if (!this.db.prepare('UPDATE workbook_intake SET rev=?,body=? WHERE page=? AND rev=?').run(next.revision, JSON.stringify(next), page.id, revision).changes)
            throw new Error('整理记录已变化，请刷新后重试');
        return next;
    }
    /** List only tasks scoped to this learner and term. */
    jobs(owner) {
        return this.db.prepare('SELECT body FROM workbook_jobs WHERE owner=? ORDER BY rowid DESC').all(owner).map(row => workbookJobSchema.parse(JSON.parse(String(row.body))));
    }
    /** Persist scheduling intent before starting any paid work. */
    saveJob(job) {
        this.authorize(job.owner, job.workbookId);
        const value = workbookJobSchema.parse(job);
        const prior = this.db.prepare('SELECT owner,workbook FROM workbook_jobs WHERE id=?').get(job.id);
        if (prior && (prior.owner !== job.owner || prior.workbook !== job.workbookId))
            throw new Error('处理任务编号已被使用');
        this.db.prepare('INSERT INTO workbook_jobs VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET body=excluded.body').run(job.id, job.workbookId, job.owner, JSON.stringify(value));
        return value;
    }
    /** Bulk-load current intake projections for a list of pages without N+1 queries. */
    getAll(pages) {
        const out = new Map();
        if (!pages.length)
            return out;
        const byWorkbook = new Set(pages.map(page => page.workbookId));
        const rawByPage = new Map();
        const stmt = this.db.prepare('SELECT i.page, i.body FROM workbook_intake i JOIN workbook_pages p ON p.id=i.page WHERE p.workbook=?');
        for (const workbookId of byWorkbook) {
            for (const row of stmt.all(workbookId)) {
                rawByPage.set(String(row.page), intakeSchema.parse(JSON.parse(String(row.body))));
            }
        }
        for (const page of pages) {
            const prior = rawByPage.get(page.id);
            if (!prior) {
                out.set(page.id, this.fresh(page));
                continue;
            }
            const source = page.photos.find(photo => photo.id === page.sourceId);
            if (prior.sourceId !== page.sourceId || (source && prior.sha256 !== source.sha256)) {
                out.set(page.id, { ...this.fresh(page), revision: prior.revision });
            }
            else {
                out.set(page.id, prior);
            }
        }
        return out;
    }
    /** Build issues across all capture batches, keeping numbering resets separate. */
    problems(pages, indexHash, preloadedIntakes) {
        const problems = [], numbers = new Map();
        const add = (kind, pageIds, detail) => problems.push({ kind, pageIds, detail });
        if (!pages.length)
            return problems;
        const intakes = preloadedIntakes ?? this.getAll(pages);
        const orderByKey = new Map();
        const assetStmt = this.db.prepare('SELECT rowid, body FROM workbook_assets WHERE workbook=? ORDER BY rowid ASC');
        for (const workbookId of new Set(pages.map(page => page.workbookId))) {
            for (const row of assetStmt.all(workbookId)) {
                const asset = assetSchema.parse(JSON.parse(String(row.body)));
                orderByKey.set(`${asset.pageId}\0${asset.photoId}`, {
                    batchId: asset.batchId,
                    captureSeq: asset.captureSeq,
                    uploadedAt: asset.uploadedAt,
                    ordinal: Number(row.rowid),
                });
            }
        }
        const orderOf = (page) => orderByKey.get(`${page.id}\0${page.sourceId}`) ?? { batchId: '', captureSeq: page.number, uploadedAt: null, ordinal: 0 };
        const ordered = [...pages].sort((left, right) => {
            const a = orderOf(left), b = orderOf(right);
            if (a.batchId && a.batchId === b.batchId)
                return a.captureSeq - b.captureSeq || a.ordinal - b.ordinal;
            return (a.uploadedAt ?? 0) - (b.uploadedAt ?? 0) || a.ordinal - b.ordinal;
        });
        for (const page of ordered) {
            const record = intakes.get(page.id) ?? this.get(page), org = record.organization;
            if (!org) {
                if (record.preflight?.warnings.length)
                    add('quality', [page.id], record.preflight.warnings.join(', '));
                if (record.preflight?.duplicateOf && !record.acceptedIssues.includes('duplicate'))
                    add('duplicate', [page.id, record.preflight.duplicateOf], '完全重复照片需确认其规范原图');
                continue;
            }
            const organizationIssues = isUnassignedAssessment(org) ? org.issues.filter(kind => kind !== 'lesson') : org.issues;
            for (const kind of new Set([...organizationIssues, ...(record.preflight?.warnings.length ? ['quality'] : [])]))
                if (!record.acceptedIssues.includes(kind))
                    add(kind, [page.id], org.evidence);
            const duplicateOf = record.preflight?.duplicateOf ?? org.duplicateOf;
            if (duplicateOf && !record.acceptedIssues.includes('duplicate'))
                add('duplicate', [page.id, duplicateOf], org.evidence || '完全重复照片需确认其规范原图');
            if (org.role === 'spread' && !record.acceptedIssues.includes('spread'))
                add('spread', [page.id], org.evidence);
            if (['practice', 'test'].includes(org.role)) {
                if (((!org.lessons.length && !isUnassignedAssessment(org)) || record.indexHash !== indexHash) && !record.acceptedIssues.includes('lesson'))
                    add('lesson', [page.id], org.evidence);
                if (!org.printedPage && !record.acceptedIssues.includes('number'))
                    add('number', [page.id], org.evidence);
                if (/^\d+$/u.test(org.printedPage)) {
                    const key = `${org.role}:${org.section}`, list = numbers.get(key) ?? [];
                    list.push({ page, n: Number(org.printedPage) });
                    numbers.set(key, list);
                }
            }
            if (record.message || record.approval === 'pending')
                add('review', [page.id], record.message || org.evidence);
            if (page.state === 'edit' && page.questions.some(q => q.response.trim() || q.teacher !== 'none' || q.status !== 'blank'))
                add('handwriting', [page.id], '');
        }
        for (const list of numbers.values()) {
            const sorted = [...list].sort((a, b) => a.n - b.n);
            for (let i = 1; i < sorted.length; i++) {
                const a = sorted[i - 1], b = sorted[i], record = intakes.get(b.page.id) ?? this.get(b.page);
                if (b.n === a.n && !record.acceptedIssues.includes('number'))
                    add('number', [a.page.id, b.page.id], `${record.organization?.section ?? 'unknown'}: ${b.n}`);
                if (b.n > a.n + 1 && !record.acceptedIssues.includes('gap'))
                    add('gap', [a.page.id, b.page.id], `${record.organization?.section ?? 'unknown'}: ${a.n + 1}-${b.n - 1}`);
            }
            for (let i = 1; i < list.length; i++) {
                const record = intakes.get(list[i].page.id) ?? this.get(list[i].page);
                if (list[i].n < list[i - 1].n && !record.acceptedIssues.includes('order'))
                    add('order', [list[i - 1].page.id, list[i].page.id], record.organization?.section ?? 'unknown');
            }
        }
        return problems;
    }
}
//# sourceMappingURL=intake-store.js.map