/** SQLite owns one current value per entity; deletion retains only a synchronization marker. */
import { runImmediateTransaction } from "../shared-io.js";
import { mistakeRecord } from "./projections.js";
import { MistakeRows } from "./rows.js";
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { lstatSync, readdirSync, rmSync } from 'node:fs';
import { mkdir, lstat, writeFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { materialBytes, materialBytesAsync } from "../records/textbooks.js";
import { TextbookError, textbookId } from "../textbooks/schema.js";
import { captureSchema, mistakeSchema, missing } from "./schema.js";
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
/** Source paths depend only on host-generated IDs, never filenames or labels. */
export const workbookPhotoPath = (id) => '.study/workbook-sources/' + textbookId.parse(id) + '/original';
/** Used only by the owning StudentRecordStore connection. */
export class MistakeStore {
    db;
    workspace;
    owner;
    previews = new Map();
    data;
    constructor(db, workspace, owner = () => workspace) {
        this.db = db;
        this.workspace = workspace;
        this.owner = owner;
        this.data = new MistakeRows(db, owner);
        db.exec("CREATE TABLE IF NOT EXISTS mistake_clock (id INTEGER PRIMARY KEY CHECK(id=1), value INTEGER NOT NULL) STRICT; INSERT OR IGNORE INTO mistake_clock VALUES(1,0)");
    }
    decode(row, sync = true) {
        const key = String(row.key);
        const value = row.deleted ? null : this.data.read(key);
        return { key, revision: Number(row.revision), operationId: String(row.operation_id), value,
            ...(sync && value && 'stem' in value && { record: mistakeRecord(this.db, key) }) };
    }
    row(key) { const row = this.db.prepare('SELECT * FROM mistake_current WHERE key=? AND owner=?').get(key, this.owner()); return row ? this.decode(row) : undefined; }
    /** Retrieve confirmation metadata when an error is reinstated after regrading. */
    retained(id) {
        const row = this.db.prepare('SELECT m.key FROM mistakes m JOIN mistake_current c USING(key) WHERE m.id=? AND c.owner=?').get(id, this.owner());
        return row && mistakeSchema.parse(this.data.read(String(row.key)));
    }
    batch(id) { const row = this.row('batch/' + textbookId.parse(id)); if (!row?.value)
        missing(); return captureSchema.parse(row.value); }
    questions(batchId) {
        const rows = this.db.prepare("SELECT * FROM mistake_current WHERE key LIKE 'question/%' AND deleted=0 AND owner=?").all(this.owner());
        const out = [];
        for (const row of rows) {
            const value = this.decode(row, false).value;
            if (value && 'stem' in value && (!batchId || value.batchId === batchId))
                out.push(value);
        }
        return out;
    }
    /** Read current questions and revisions together for profile counts and practice eligibility. */
    questionsWithRevision() {
        const history = Map.groupBy(this.db.prepare('SELECT * FROM mistake_link_revisions ORDER BY previous').all(), row => row.key);
        return this.db.prepare(`SELECT c.*,a.question_id,a.answered_at FROM mistake_current c JOIN mistakes m USING(key)
      JOIN answers a ON a.id=m.answer_id WHERE c.deleted=0 AND c.owner=? ORDER BY c.rowid`).all(this.owner())
            .flatMap(row => {
            const decoded = this.decode(row, false);
            const questionId = String(row.question_id), answeredAt = row.answered_at == null ? null : Number(row.answered_at);
            const prior = history.get(decoded.key);
            return decoded.value && 'stem' in decoded.value ? [{ question: decoded.value, revision: decoded.revision, questionId, answeredAt, ...(prior?.[0]?.current_revision === decoded.revision ? { equivalentRevisions: prior.map(r => Number(r.previous)) } : {}) }] : [];
        });
    }
    trackLinks(key, old, revision, value) {
        if (!key.startsWith('question/') || !old || old.deleted)
            return;
        const prior = this.db.prepare('SELECT previous FROM mistake_link_revisions WHERE key=? AND current_revision=? ORDER BY previous').all(key, Number(old.revision));
        this.db.prepare('DELETE FROM mistake_link_revisions WHERE key=?').run(key);
        if (!value || !('stem' in value) || !value.confirmed)
            return;
        const before = mistakeSchema.parse(this.data.read(key));
        if (before.workbookSource && !isDeepStrictEqual({ ...before.workbookSource, points: undefined, noMatch: undefined }, { ...value.workbookSource, points: undefined, noMatch: undefined }))
            return;
        if (!isDeepStrictEqual({ ...before, workbookSource: undefined, links: [] }, { ...value, workbookSource: undefined, links: [] }))
            return;
        const insert = this.db.prepare('INSERT INTO mistake_link_revisions VALUES(?,?,?)');
        for (const previous of [...prior.map(row => Number(row.previous)), Number(old.revision)])
            insert.run(key, revision, previous);
    }
    /** Only model submissions hash the question itself; human saves hash their complete command. */
    recognitionCandidates(batchId) {
        return this.questions(batchId).map(question => {
            const row = this.db.prepare('SELECT * FROM mistake_current WHERE key=?').get('question/' + question.id);
            if (question.confirmed || row.operation_hash !== hash(JSON.stringify(question)))
                throw new TextbookError('conflict', '已有人工核对内容，请继续核对或手动补题；重新识别需新建录入');
            return { key: String(row.key), revision: Number(row.revision) };
        });
    }
    batches() {
        const rows = this.db.prepare("SELECT * FROM mistake_current WHERE key LIKE 'batch/%' AND deleted=0 AND owner=?").all(this.owner());
        const out = [];
        for (const row of rows) {
            const value = this.decode(row, false).value;
            if (value && 'pages' in value)
                out.push(value);
        }
        return out;
    }
    changes(after) { const all = this.db.prepare('SELECT * FROM mistake_current WHERE owner=? AND revision>? ORDER BY revision LIMIT 201').all(this.owner(), after), rows = all.slice(0, 200).map(row => this.decode(row)); return { rows, cursor: rows.at(-1)?.revision ?? after, more: all.length > 200 }; }
    /** One transaction covers the latest content and the retry receipt, never old content. */
    write(key, revision, operationId, input, change) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const old = this.db.prepare('SELECT * FROM mistake_current WHERE key=?').get(key), fingerprint = hash(JSON.stringify(input));
            if (old && old.owner !== this.owner())
                throw new TextbookError('conflict', '这条记录属于其他学习档案');
            if (old?.operation_id === operationId) {
                if (old.operation_hash !== fingerprint)
                    throw new TextbookError('conflict', '相同请求不能修改内容');
                this.db.exec('COMMIT');
                return this.decode(old);
            }
            if ((Number(old?.revision) || 0) !== revision || old?.deleted)
                throw new TextbookError('conflict', '资料已有更新，请同步后核对再保存');
            const value = change();
            this.db.exec('UPDATE mistake_clock SET value=value+1 WHERE id=1');
            const next = Number(this.db.prepare('SELECT value FROM mistake_clock WHERE id=1').get().value);
            this.trackLinks(key, old, next, value);
            this.db.prepare('INSERT INTO mistake_current VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET revision=excluded.revision,operation_id=excluded.operation_id,operation_hash=excluded.operation_hash,deleted=excluded.deleted').run(key, this.owner(), next, operationId, fingerprint, Number(value === null));
            this.data.save(key, value, 'manual');
            this.db.exec('COMMIT');
            return this.row(key);
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
    /** The two sync rows and one historical answer are a single replayable write. */
    record(command) {
        return runImmediateTransaction(this.db, () => {
            const { subject, date, stem, reference, judgment, note, errorReason, operationId } = command;
            const request = JSON.stringify([this.owner(), operationId]);
            const id = hash('record/' + request).slice(0, 40), batchId = hash('intake/' + request).slice(0, 40);
            const key = 'question/' + id;
            if (this.row('batch/' + batchId)) {
                const previous = this.db.prepare('SELECT operation_id,operation_hash FROM mistake_current WHERE key=? AND owner=?').get('batch/' + batchId, this.owner());
                if (previous?.operation_id !== operationId || previous.operation_hash !== hash(JSON.stringify(command)))
                    throw new TextbookError('conflict', '请为新的错题使用新的录入编号');
                const existing = this.row(key);
                if (!existing)
                    missing();
                return existing;
            }
            const answer = command.answer?.trim() ? command.answer : null;
            const q = mistakeSchema.parse({ id, batchId, stem, reference, judgment, note, errorReason,
                number: '', answer: answer ?? '', confirmed: true, grading: 'parent', links: [],
                responseEvidence: { firstResponse: answer, firstResponseStatus: answer === null ? 'not-recorded' : 'visible', correctedResponse: command.correction?.trim() || null } });
            const batch = captureSchema.parse({ id: batchId, subject, date, title: '独立录入', pages: [], closed: true });
            this.writeSourceInTransaction('batch/' + batchId, operationId, command, batch);
            return this.writeSourceInTransaction(key, operationId, command, q);
        });
    }
    /** Write a source-owned mistake projection inside the caller's existing SQLite transaction. */
    writeSourceInTransaction(key, operationId, input, value, answerId) {
        const fingerprint = hash(JSON.stringify(input));
        const old = this.db.prepare('SELECT * FROM mistake_current WHERE key=?').get(key);
        if (old && old.owner !== this.owner())
            throw new TextbookError('conflict', '这条记录属于其他学习档案');
        if (old?.operation_id === operationId) {
            if (old.operation_hash !== fingerprint)
                throw new TextbookError('conflict', '相同来源请求不能更改内容');
            return this.decode(old);
        }
        this.db.exec('UPDATE mistake_clock SET value=value+1 WHERE id=1');
        const revision = Number(this.db.prepare('SELECT value FROM mistake_clock WHERE id=1').get().value);
        this.trackLinks(key, old, revision, value);
        this.db.prepare('INSERT INTO mistake_current VALUES(?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET revision=excluded.revision,operation_id=excluded.operation_id,operation_hash=excluded.operation_hash,deleted=excluded.deleted')
            .run(key, this.owner(), revision, operationId, fingerprint, Number(value === null));
        this.data.save(key, value, 'source', answerId);
        return this.row(key);
    }
    /** Close a reviewed intake or remove an empty one, checking current content in the write transaction.
     * @param command - Revision-checked close or empty cleanup request.
     * @returns The resulting current row, including the deletion marker for empty intakes.
     */
    endIntake(command) {
        const result = this.write('batch/' + command.id, command.revision, command.operationId, command, () => {
            const batch = this.batch(command.id), questions = this.questions(batch.id);
            if (batch.schoolPaper)
                throw new TextbookError('conflict', '学校试卷请在原卷核对');
            if (command.action === 'clean-empty') {
                if (batch.pages.length || questions.length)
                    throw new TextbookError('conflict', '录入已有照片或题目，请刷新后继续核对');
                return null;
            }
            if (batch.pages.some(page => page.state === 'running') || questions.some(q => !q.confirmed))
                throw new TextbookError('conflict', '请先完成识别并核对本次录入的全部候选');
            return { ...batch, closed: true };
        });
        if (command.action === 'finish')
            this.cleanup(command.id);
        return this.row(result.key);
    }
    path(batchId, pageId) { return `.study/mistake-sources/${textbookId.parse(batchId)}/pages/${textbookId.parse(pageId)}/original`; }
    image(batchId, pageId) { const page = this.batch(batchId).pages.find(p => p.id === pageId); if (!page)
        missing(); const bytes = materialBytes(this.workspace, this.path(batchId, pageId)); if (hash(bytes) !== page.sha256)
        throw new TextbookError('conflict', '来源照片已改变，请重新录入'); return { bytes, mediaType: page.mediaType }; }
    /** Asynchronously read an intake original photo without blocking the event loop. */
    async imageAsync(batchId, pageId) {
        const page = this.batch(batchId).pages.find(p => p.id === pageId);
        if (!page)
            missing();
        const bytes = await materialBytesAsync(this.workspace, this.path(batchId, pageId));
        if (hash(bytes) !== page.sha256)
            throw new TextbookError('conflict', '来源照片已改变，请重新录入');
        return { bytes, mediaType: page.mediaType };
    }
    /** Share bounded, orientation-correct previews without persisting another source image.
     * @param batchId - Owning intake identity.
     * @param pageId - Retained source identity.
     * @param sha256 - Source digest observed by the reader.
     * @returns A WebP preview; missing or changed originals reject even on cache hits.
     */
    async preview(batchId, pageId, sha256) {
        const page = this.batch(batchId).pages.find(p => p.id === pageId);
        if (!page)
            missing();
        if (page.sha256 !== sha256)
            throw new TextbookError('conflict', '来源照片已更新，请刷新后重试');
        const key = `${batchId}/${pageId}/${sha256}`;
        const cached = this.previews.get(key);
        const filePath = join(this.workspace, this.path(batchId, pageId));
        const info = await lstat(filePath, { bigint: true }).catch(() => undefined);
        if (cached && info && info.isFile() && !info.isSymbolicLink() && info.size === cached.size && info.mtimeNs === cached.mtimeNs && info.ctimeNs === cached.ctimeNs && info.ino === cached.ino) {
            this.previews.delete(key);
            this.previews.set(key, cached);
            return cached.promise;
        }
        const { bytes } = await this.imageAsync(batchId, pageId);
        const latestInfo = await lstat(filePath, { bigint: true });
        const promise = sharp(bytes, { limitInputPixels: 60_000_000 }).rotate().resize({ width: 720, height: 960, fit: 'inside', withoutEnlargement: true }).webp({ quality: 65 }).toBuffer().then(buffer => {
            if (buffer.length > 512 * 1024)
                throw new TextbookError('invalid', '预览图片过大，请打开原题查看');
            return buffer;
        }).catch(error => { this.previews.delete(key); throw error; });
        this.previews.set(key, { promise, size: latestInfo.size, mtimeNs: latestInfo.mtimeNs, ctimeNs: latestInfo.ctimeNs, ino: latestInfo.ino });
        while (this.previews.size > 96)
            this.previews.delete(this.previews.keys().next().value);
        return promise;
    }
    /** Replace untouched recognition candidates and mark every page ready in the same transaction. */
    completeRecognition(batchId, requestId, candidates, previous) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const batch = this.batch(batchId), current = this.questions(batchId);
            if (batch.closed || batch.pages.some(page => page.requestId !== requestId || page.state !== 'running'))
                throw new TextbookError('conflict', '试卷已变化，请刷新后重试');
            if (current.length !== previous.length || current.some(q => q.confirmed || !previous.some(row => row.key === 'question/' + q.id && row.revision === this.row(row.key)?.revision)))
                throw new TextbookError('conflict', '题目已被编辑，已保留核对内容；请刷新后手动补题');
            for (const row of previous)
                this.replace(row.key, null);
            for (const q of candidates) {
                this.db.exec('UPDATE mistake_clock SET value=value+1 WHERE id=1');
                const revision = Number(this.db.prepare('SELECT value FROM mistake_clock WHERE id=1').get().value);
                this.db.prepare('INSERT INTO mistake_current VALUES(?,?,?,?,?,?)').run('question/' + q.id, this.owner(), revision, requestId, hash(JSON.stringify(q)), 0);
                this.data.save('question/' + q.id, q);
            }
            this.replace('batch/' + batchId, { ...batch, pages: batch.pages.map(page => ({ ...page, state: 'ready', error: '' })) });
            this.db.exec('COMMIT');
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
    assertUploadAllowed(batch, pageId, fingerprint) {
        const prior = batch.pages.find(p => p.id === pageId);
        if (prior) {
            if (prior.sha256 !== fingerprint)
                throw new TextbookError('conflict', '这张照片已存在，请使用新的照片编号');
            return 'duplicate';
        }
        if (batch.pages.some(page => page.state === 'running'))
            throw new TextbookError('conflict', '整份试卷正在识别，请完成后再补拍并重新识别');
        if (batch.closed || batch.pages.length >= 40)
            throw new TextbookError('invalid', '录入已完成或超过 40 张照片，请新建录入');
        return 'ok';
    }
    /** Photo bytes are durable before their metadata becomes visible; repeated uploads reuse their page. */
    async upload(batchId, pageId, bytes) {
        const fingerprint = hash(bytes);
        if (this.assertUploadAllowed(this.batch(batchId), pageId, fingerprint) === 'duplicate')
            return this.row('batch/' + batchId);
        const page = await this.storePhoto(this.path(batchId, pageId), pageId, bytes);
        const currentRow = this.row('batch/' + batchId);
        if (!currentRow?.value)
            missing();
        if (this.assertUploadAllowed(captureSchema.parse(currentRow.value), pageId, fingerprint) === 'duplicate')
            return currentRow;
        return this.write('batch/' + batchId, currentRow.revision, 'upload-' + pageId, { pageId, fingerprint }, () => {
            const latest = this.batch(batchId);
            if (this.assertUploadAllowed(latest, pageId, fingerprint) === 'duplicate')
                return latest;
            return { ...latest, pages: [...latest.pages, page] };
        });
    }
    /** Retain an independent source for a workbook or a linked mistake before publishing metadata. */
    async retainPhoto(pageId, bytes, mistakeBatch) {
        const path = mistakeBatch ? this.path(mistakeBatch, pageId) : workbookPhotoPath(pageId);
        return this.storePhoto(path, pageId, bytes);
    }
    async storePhoto(path, pageId, bytes) {
        const fingerprint = hash(bytes);
        if (!bytes.length || bytes.length > 20 * 1024 * 1024)
            throw new TextbookError('invalid', '请选择 20 MB 以内的照片');
        const image = sharp(bytes, { limitInputPixels: 60_000_000 }), metadata = await image.metadata();
        if (!['jpeg', 'png', 'webp'].includes(metadata.format ?? ''))
            throw new TextbookError('invalid', '请选择 JPEG、PNG 或 WebP 照片');
        await image.clone().resize({ width: 1, height: 1 }).toBuffer();
        const parts = path.split('/');
        let directory = this.workspace;
        for (const part of parts.slice(0, -1)) {
            directory = join(directory, part);
            if ((await lstat(directory).catch(() => undefined))?.isSymbolicLink())
                throw new TextbookError('invalid', '资料目录不能是符号链接');
            await mkdir(directory, { recursive: true });
        }
        const target = join(this.workspace, path), temp = target + '.upload';
        for (const p of [target, temp])
            if ((await lstat(p).catch(() => undefined))?.isSymbolicLink())
                throw new TextbookError('invalid', '资料文件不能是符号链接');
        await writeFile(temp, bytes, { mode: 0o600, flush: true });
        await rename(temp, target);
        const rotated = [5, 6, 7, 8].includes(metadata.orientation ?? 1);
        return { id: pageId, sha256: fingerprint, mediaType: metadata.format === 'jpeg' ? 'image/jpeg' : metadata.format === 'png' ? 'image/png' : 'image/webp', width: (rotated ? metadata.height : metadata.width), height: (rotated ? metadata.width : metadata.height), state: 'received', error: '', requestId: '' };
    }
    /** Prune metadata first; an interrupted file removal is retried on the next read. */
    cleanup(batchId, preloadedQuestions) {
        const row = this.row('batch/' + textbookId.parse(batchId));
        if (!row)
            return;
        const batch = row.value ? captureSchema.parse(row.value) : null;
        if (batch && (!batch.closed || batch.schoolPaper))
            return;
        let currentBatch = batch;
        if (batch) {
            const initialQuestions = preloadedQuestions ?? this.questions(batchId);
            const hasDraft = initialQuestions.some(q => !q.confirmed);
            const confirmedQuestions = hasDraft ? initialQuestions.filter(q => q.confirmed) : initialQuestions;
            const hasStructuredSource = confirmedQuestions.length > 0;
            const usedPages = new Set(confirmedQuestions.flatMap(q => q.regions.map(r => r.pageId)));
            const nextPages = batch.pages.filter(page => usedPages.has(page.id)).map(page => ({ ...page, state: 'ready', error: '', requestId: '' }));
            const batchNeedsUpdate = JSON.stringify(nextPages) !== JSON.stringify(batch.pages) || (!nextPages.length && !hasStructuredSource);
            if (hasDraft || batchNeedsUpdate) {
                this.db.exec('BEGIN IMMEDIATE');
                try {
                    const fresh = this.row(row.key);
                    const latestBatch = fresh?.value ? captureSchema.parse(fresh.value) : null;
                    if (latestBatch?.closed) {
                        const latestQuestions = this.questions(batchId);
                        for (const q of latestQuestions.filter(q => !q.confirmed))
                            this.replace('question/' + q.id, null);
                        const retained = latestQuestions.filter(q => q.confirmed);
                        const hasStructured = retained.length > 0;
                        const used = new Set(retained.flatMap(q => q.regions.map(r => r.pageId)));
                        const pages = latestBatch.pages.filter(page => used.has(page.id)).map(page => ({ ...page, state: 'ready', error: '', requestId: '' }));
                        if (JSON.stringify(pages) !== JSON.stringify(latestBatch.pages) || (!pages.length && !hasStructured)) {
                            currentBatch = pages.length || hasStructured ? { ...latestBatch, pages } : null;
                            this.replace(row.key, currentBatch);
                        }
                        else {
                            currentBatch = latestBatch;
                        }
                    }
                    else {
                        currentBatch = latestBatch;
                    }
                    this.db.exec('COMMIT');
                }
                catch (error) {
                    this.db.exec('ROLLBACK');
                    throw error;
                }
            }
        }
        const used = new Set(currentBatch ? currentBatch.pages.map(page => page.id) : []);
        for (const key of this.previews.keys())
            if (key.startsWith(batchId + '/') && !used.has(key.split('/')[1]))
                this.previews.delete(key);
        const parts = ['.study', 'mistake-sources', batchId, 'pages'];
        let root = this.workspace;
        for (const part of parts) {
            root = join(root, part);
            const info = lstatSync(root, { throwIfNoEntry: false });
            if (!info)
                return;
            if (!info.isDirectory() || info.isSymbolicLink())
                throw new TextbookError('invalid', '资料目录不能是符号链接');
        }
        for (const item of readdirSync(root, { withFileTypes: true })) {
            if (!used.has(item.name) && textbookId.safeParse(item.name).success)
                rmSync(join(root, item.name), { recursive: true, force: true });
        }
    }
    /** Internal cleanup advances the cursor while preserving the client's last retry receipt. */
    replace(key, value) {
        this.db.exec('UPDATE mistake_clock SET value=value+1 WHERE id=1');
        this.db.prepare('UPDATE mistake_current SET revision=(SELECT value FROM mistake_clock WHERE id=1),deleted=? WHERE key=?').run(Number(value === null), key);
        this.data.save(key, value);
    }
    recover() {
        const byBatch = new Map();
        for (const q of this.questions()) {
            const list = byBatch.get(q.batchId);
            if (list)
                list.push(q);
            else
                byBatch.set(q.batchId, [q]);
        }
        for (const row of this.db.prepare("SELECT key FROM mistake_current WHERE key LIKE 'batch/%' AND owner=?").all(this.owner())) {
            const batchId = String(row.key).slice(6);
            this.cleanup(batchId, byBatch.get(batchId) ?? []);
        }
    }
}
//# sourceMappingURL=store.js.map