import { migrateTables } from "../shared-io.js";
import { assetSchema, intakeSchema, workbookJobSchema, workbookRecaptureSchema } from "./intake-schema.js";
import { workbookTransaction } from "./rows.js";
const schema = `
  CREATE TABLE workbook_assets(
    id TEXT PRIMARY KEY, workbook TEXT NOT NULL REFERENCES workbooks(id), request TEXT,
    pageId TEXT NOT NULL REFERENCES workbook_scans(id), photoId TEXT NOT NULL, batchId TEXT NOT NULL, captureSeq INTEGER NOT NULL,
    uploadedAt REAL, deviceRequestId TEXT, recaptureId TEXT, sha256 TEXT NOT NULL, role TEXT NOT NULL, derivedFrom TEXT, crop TEXT,
    UNIQUE(workbook,request)
  ) STRICT;
  CREATE INDEX workbook_assets_workbook ON workbook_assets(workbook);
  CREATE TABLE workbook_recaptures(
    id TEXT PRIMARY KEY, workbook TEXT NOT NULL, owner TEXT NOT NULL, pageId TEXT REFERENCES workbook_scans(id),
    kind TEXT NOT NULL, role TEXT NOT NULL, section TEXT NOT NULL, printedPage TEXT NOT NULL, number INTEGER NOT NULL,
    reason TEXT NOT NULL, detail TEXT NOT NULL, createdAt REAL NOT NULL, resolvedAt REAL,
    FOREIGN KEY(workbook,owner) REFERENCES workbooks(id,owner)
  ) STRICT;
  CREATE INDEX workbook_recaptures_owner_workbook ON workbook_recaptures(owner,workbook);
  CREATE TABLE workbook_jobs(
    id TEXT PRIMARY KEY, workbook TEXT NOT NULL, owner TEXT NOT NULL, sessionId TEXT NOT NULL,
    kind TEXT NOT NULL, state TEXT NOT NULL, provider TEXT NOT NULL, model TEXT NOT NULL, indexHash TEXT NOT NULL,
    retryUncertain INTEGER NOT NULL, createdAt REAL NOT NULL, message TEXT NOT NULL,
    FOREIGN KEY(workbook,owner) REFERENCES workbooks(id,owner)
  ) STRICT;
  CREATE INDEX workbook_jobs_owner ON workbook_jobs(owner);
  CREATE TABLE workbook_job_items(
    job TEXT NOT NULL REFERENCES workbook_jobs(id) ON DELETE CASCADE, pos INTEGER NOT NULL,
    pageId TEXT NOT NULL REFERENCES workbook_scans(id), revision INTEGER NOT NULL, phase TEXT NOT NULL, message TEXT NOT NULL,
    PRIMARY KEY(job,pos)
  ) STRICT;
  CREATE TABLE workbook_intake(
    page TEXT PRIMARY KEY REFERENCES workbook_scans(id), rev INTEGER NOT NULL,
    sourceId TEXT NOT NULL, sha256 TEXT, pageRevision INTEGER NOT NULL, indexHash TEXT NOT NULL, approval TEXT NOT NULL,
    transcriptionHash TEXT NOT NULL, repairs INTEGER NOT NULL, message TEXT NOT NULL
  ) STRICT;
  CREATE TABLE workbook_preflight(
    page TEXT PRIMARY KEY REFERENCES workbook_intake(page) ON DELETE CASCADE,
    sha256 TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL, signature TEXT NOT NULL,
    mean REAL NOT NULL, deviation REAL NOT NULL, edge REAL NOT NULL, similarTo TEXT, duplicateOf TEXT
  ) STRICT;
  CREATE TABLE workbook_organization(
    page TEXT PRIMARY KEY REFERENCES workbook_intake(page) ON DELETE CASCADE,
    role TEXT NOT NULL, section TEXT NOT NULL, printedPage TEXT NOT NULL, title TEXT NOT NULL, duplicateOf TEXT,
    handwriting TEXT NOT NULL, marks TEXT NOT NULL, evidence TEXT NOT NULL
  ) STRICT;
  CREATE TABLE workbook_answer_ranges(
    page TEXT NOT NULL REFERENCES workbook_organization(page) ON DELETE CASCADE, pos INTEGER NOT NULL,
    section TEXT NOT NULL, first_page INTEGER NOT NULL, last_page INTEGER NOT NULL, PRIMARY KEY(page,pos)
  ) STRICT;
  CREATE TABLE workbook_intake_lessons(
    page TEXT NOT NULL REFERENCES workbook_organization(page) ON DELETE CASCADE, pos INTEGER NOT NULL,
    lesson_id TEXT NOT NULL, PRIMARY KEY(page,pos)
  ) STRICT;
  CREATE TABLE workbook_intake_issues(
    page TEXT NOT NULL REFERENCES workbook_intake(page) ON DELETE CASCADE, pos INTEGER NOT NULL,
    origin TEXT NOT NULL CHECK(origin IN ('warning','issue','accepted')), issue TEXT NOT NULL, PRIMARY KEY(page,origin,pos)
  ) STRICT;
  CREATE TABLE workbook_reviews(
    page TEXT NOT NULL REFERENCES workbook_intake(page) ON DELETE CASCADE,
    stage TEXT NOT NULL CHECK(stage IN ('organization','transcription')), requestId TEXT NOT NULL, PRIMARY KEY(page,stage)
  ) STRICT;
  CREATE TABLE workbook_review_scores(
    page TEXT NOT NULL, stage TEXT NOT NULL, category TEXT NOT NULL, score REAL NOT NULL CHECK(score BETWEEN 0 AND 1),
    PRIMARY KEY(page,stage,category), FOREIGN KEY(page,stage) REFERENCES workbook_reviews(page,stage) ON DELETE CASCADE
  ) STRICT;
  CREATE TABLE workbook_review_checks(
    page TEXT NOT NULL, stage TEXT NOT NULL, pos INTEGER NOT NULL, criterion TEXT NOT NULL, verdict TEXT NOT NULL,
    originalEvidence TEXT NOT NULL, transcriptionEvidence TEXT NOT NULL, reason TEXT NOT NULL,
    PRIMARY KEY(page,stage,pos), FOREIGN KEY(page,stage) REFERENCES workbook_reviews(page,stage) ON DELETE CASCADE
  ) STRICT;
  CREATE TABLE IF NOT EXISTS workbook_splits(source_page TEXT PRIMARY KEY REFERENCES workbook_scans(id),source_revision INTEGER NOT NULL,left_page TEXT NOT NULL REFERENCES workbook_scans(id),right_page TEXT NOT NULL REFERENCES workbook_scans(id),axis TEXT NOT NULL CHECK(axis IN ('horizontal','vertical'))) STRICT;`;
/** Upload history, scheduling and review receipts are independent of graded attempts. */
export class IntakeRows {
    db;
    constructor(db) {
        this.db = db;
        const current = () => db.prepare("SELECT 1 FROM pragma_table_info('workbook_intake') WHERE name='pageRevision'").get();
        if (current())
            return;
        migrateTables(db, () => {
            if (current())
                return;
            const previous = (table) => {
                if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table))
                    return [];
                const rows = db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all();
                db.exec(`DROP TABLE ${table}`);
                return rows;
            };
            const assets = previous('workbook_assets'), recaptures = previous('workbook_recaptures');
            const jobs = previous('workbook_jobs'), intake = previous('workbook_intake');
            db.exec(schema);
            for (const row of assets)
                this.asset(assetSchema.parse(JSON.parse(String(row.body))), row.request === null ? null : String(row.request));
            for (const row of recaptures)
                this.recapture(String(row.owner), workbookRecaptureSchema.parse(JSON.parse(String(row.body))));
            for (const row of jobs) {
                const job = workbookJobSchema.parse(JSON.parse(String(row.body)));
                if (job.owner !== row.owner || job.workbookId !== row.workbook || job.id !== row.id)
                    throw new Error('练习处理任务归属不一致');
                this.job(job);
            }
            for (const row of intake) {
                const record = intakeSchema.parse(JSON.parse(String(row.body)));
                if (row.page !== record.pageId || row.rev !== record.revision)
                    throw new Error('练习整理记录版本不一致');
                this.put(record, 0);
            }
        });
    }
    asset(a, request) {
        this.db.prepare('INSERT INTO workbook_assets VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT DO NOTHING').run(a.id, a.workbookId, request, a.pageId, a.photoId, a.batchId, a.captureSeq, a.uploadedAt, a.deviceRequestId, a.recaptureId ?? null, a.sha256, a.role, a.derivedFrom ?? null, a.crop ?? null);
    }
    requested(workbookId, request) {
        const row = this.db.prepare('SELECT * FROM workbook_assets WHERE workbook=? AND request=?').get(workbookId, request);
        if (!row)
            return;
        const { workbook, request: _request, ...fields } = row;
        return assetSchema.parse({ workbookId: workbook, ...Object.fromEntries(Object.entries(fields).filter(([key, value]) => value !== null || key === 'uploadedAt' || key === 'deviceRequestId')) });
    }
    recapture(owner, r) {
        this.db.prepare('INSERT INTO workbook_recaptures VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').run(r.id, r.workbookId, owner, r.pageId, r.kind, r.role, r.section, r.printedPage, r.number, r.reason, r.detail, r.createdAt, r.resolvedAt);
    }
    recaptures(owner, workbookId) {
        const sql = 'SELECT * FROM workbook_recaptures WHERE owner=? AND resolvedAt IS NULL';
        const rows = workbookId ? this.db.prepare(sql + ' AND workbook=? ORDER BY rowid').all(owner, workbookId) : this.db.prepare(sql + ' ORDER BY rowid').all(owner);
        return rows.map(({ owner: _owner, workbook, ...row }) => workbookRecaptureSchema.parse({ ...row, workbookId: workbook }));
    }
    job(j) {
        workbookTransaction(this.db, () => {
            this.db.prepare(`INSERT INTO workbook_jobs VALUES(?,?,?,?,?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET
        sessionId=excluded.sessionId, kind=excluded.kind, state=excluded.state, provider=excluded.provider, model=excluded.model,
        indexHash=excluded.indexHash, retryUncertain=excluded.retryUncertain, createdAt=excluded.createdAt, message=excluded.message`)
                .run(j.id, j.workbookId, j.owner, j.sessionId, j.kind, j.state, j.model.provider, j.model.model, j.indexHash, Number(j.retryUncertain), j.createdAt, j.message);
            this.db.prepare('DELETE FROM workbook_job_items WHERE job=?').run(j.id);
            const insert = this.db.prepare('INSERT INTO workbook_job_items VALUES(?,?,?,?,?,?)');
            j.items.forEach((item, i) => insert.run(j.id, i, item.pageId, item.revision, item.phase, item.message));
        });
    }
    jobs(owner) {
        return workbookTransaction(this.db, () => {
            const items = this.db.prepare('SELECT pageId,revision,phase,message FROM workbook_job_items WHERE job=? ORDER BY pos');
            return this.db.prepare('SELECT * FROM workbook_jobs WHERE owner=? ORDER BY rowid DESC').all(owner).map(({ workbook, provider, model, retryUncertain, ...j }) => workbookJobSchema.parse({ ...j, workbookId: workbook, model: { provider, model }, retryUncertain: !!retryUncertain, items: items.all(String(j.id)) }));
        });
    }
    put(record, revision) {
        const db = this.db, page = record.pageId, p = record.preflight, o = record.organization;
        workbookTransaction(db, () => {
            if (revision && !db.prepare('DELETE FROM workbook_intake WHERE page=? AND rev=?').run(page, revision).changes)
                throw new Error('整理记录已变化，请刷新后重试');
            // During a parent-table rebuild SQLite cannot cascade. Clear the old details inside this savepoint.
            if (revision && !db.prepare('PRAGMA foreign_keys').get()?.foreign_keys) {
                for (const table of ['review_scores', 'review_checks', 'reviews', 'intake_issues', 'intake_lessons', 'answer_ranges', 'organization', 'preflight']) {
                    db.prepare(`DELETE FROM workbook_${table} WHERE page=?`).run(page);
                }
            }
            db.prepare('INSERT INTO workbook_intake VALUES(?,?,?,?,?,?,?,?,?,?)').run(page, record.revision, record.sourceId, record.sha256, record.pageRevision, record.indexHash, record.approval, record.transcriptionHash, record.repairs, record.message);
            if (p)
                db.prepare('INSERT INTO workbook_preflight VALUES(?,?,?,?,?,?,?,?,?,?)').run(page, p.sha256, p.width, p.height, p.signature, p.mean, p.deviation, p.edge, p.similarTo, p.duplicateOf);
            if (o) {
                db.prepare('INSERT INTO workbook_organization VALUES(?,?,?,?,?,?,?,?,?)').run(page, o.role, o.section, o.printedPage, o.title, o.duplicateOf, o.handwriting, o.marks, o.evidence);
                const range = db.prepare('INSERT INTO workbook_answer_ranges VALUES(?,?,?,?,?)');
                o.answerFor.forEach((r, i) => range.run(page, i, r.section, r.from, r.to));
                const lesson = db.prepare('INSERT INTO workbook_intake_lessons VALUES(?,?,?)');
                o.lessons.forEach((id, i) => lesson.run(page, i, id));
            }
            const issue = db.prepare('INSERT INTO workbook_intake_issues VALUES(?,?,?,?)');
            p?.warnings.forEach((v, i) => issue.run(page, i, 'warning', v));
            o?.issues.forEach((v, i) => issue.run(page, i, 'issue', v));
            record.acceptedIssues.forEach((v, i) => issue.run(page, i, 'accepted', v));
            for (const stage of ['organization', 'transcription']) {
                const review = stage === 'organization' ? record.organizationReview : record.transcriptionReview;
                if (!review)
                    continue;
                db.prepare('INSERT INTO workbook_reviews VALUES(?,?,?)').run(page, stage, review.requestId);
                const score = db.prepare('INSERT INTO workbook_review_scores VALUES(?,?,?,?)');
                for (const [name, value] of Object.entries(review.scores))
                    score.run(page, stage, name, value);
                const check = db.prepare('INSERT INTO workbook_review_checks VALUES(?,?,?,?,?,?,?,?)');
                review.adjudication.forEach((v, i) => check.run(page, stage, i, v.check, v.verdict, v.originalEvidence, v.transcriptionEvidence, v.reason));
            }
        });
    }
    read(scope, id) {
        const db = this.db;
        return workbookTransaction(db, () => {
            const rows = (table, sort = '') => {
                const sql = scope === 'page' ? `SELECT * FROM ${table} WHERE page=?` : `SELECT * FROM ${table} WHERE page IN (SELECT id FROM workbook_scans WHERE workbook=?)`;
                return db.prepare(sql + sort).all(id);
            };
            const records = rows('workbook_intake');
            if (!records.length)
                return [];
            const preflight = Map.groupBy(rows('workbook_preflight'), r => r.page), organization = Map.groupBy(rows('workbook_organization'), r => r.page);
            const list = (table) => Map.groupBy(rows(table, ' ORDER BY page,pos'), r => r.page);
            const issues = list('workbook_intake_issues'), lessons = list('workbook_intake_lessons'), ranges = list('workbook_answer_ranges');
            const reviews = Map.groupBy(rows('workbook_reviews'), r => r.page), scores = Map.groupBy(rows('workbook_review_scores'), r => r.page), checks = list('workbook_review_checks');
            return records.map(({ page, rev, ...record }) => {
                const { page: _p, ...p } = preflight.get(page)?.[0] ?? {}, { page: _o, ...o } = organization.get(page)?.[0] ?? {};
                const flags = (origin) => issues.get(page)?.filter(i => i.origin === origin).map(i => i.issue) ?? [];
                const review = (stage) => {
                    const row = reviews.get(page)?.find(r => r.stage === stage);
                    return row ? { requestId: row.requestId,
                        scores: Object.fromEntries(scores.get(page)?.filter(s => s.stage === stage).map(s => [s.category, s.score]) ?? []),
                        adjudication: checks.get(page)?.filter(c => c.stage === stage).map(({ page: _page, stage: _stage, pos: _pos, criterion, ...c }) => ({ check: criterion, ...c })) ?? [],
                    } : null;
                };
                return intakeSchema.parse({ ...record, pageId: page, revision: rev, acceptedIssues: flags('accepted'),
                    preflight: _p ? { ...p, warnings: flags('warning') } : null,
                    organization: _o ? { ...o, issues: flags('issue'), lessons: lessons.get(page)?.map(l => l.lesson_id) ?? [],
                        answerFor: ranges.get(page)?.map(r => ({ section: r.section, from: r.first_page, to: r.last_page })) ?? [] } : null,
                    organizationReview: review('organization'), transcriptionReview: review('transcription'),
                });
            });
        });
    }
}
//# sourceMappingURL=intake-rows.js.map