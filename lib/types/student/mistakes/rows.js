import { randomUUID } from 'node:crypto';
import { captureSchema, mistakeSchema } from "./schema.js";
import { intakeQuestion, readCitations, resolveAnswer, saveCitations } from "./answer.js";
import { mistakeTables } from "./tables.js";
function response(row) {
    if (!row.first_status)
        return {};
    return { responseEvidence: { firstResponseStatus: row.first_status, firstResponse: row.first_response,
            correctedResponse: row.corrected_response, ...(row.marking && { marking: row.marking }) } };
}
/** Project synchronized notebook entries from canonical questions and answers. */
export class MistakeRows {
    db;
    owner;
    constructor(db, owner) {
        this.db = db;
        this.owner = owner;
        if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='mistakes'").get())
            db.exec(mistakeTables);
    }
    seedStandalone(value, questionId = randomUUID()) {
        intakeQuestion(this.db, this.owner(), value, questionId);
    }
    remove(key, revoke) {
        const db = this.db;
        if (key.startsWith('batch/')) {
            if (db.prepare('SELECT 1 FROM mistakes m JOIN mistake_batches b ON b.id=m.batch_id WHERE b.key=?').get(key))
                return;
            db.prepare('DELETE FROM mistake_batches WHERE key=?').run(key);
            return;
        }
        const row = db.prepare(`SELECT m.confirmed,a.attempt_id,a.question_id,t.source FROM mistakes m JOIN answers a ON a.id=m.answer_id
      JOIN attempts t ON t.id=a.attempt_id WHERE m.key=?`).get(key);
        if (!row)
            return;
        if (revoke && row.confirmed) {
            db.prepare("UPDATE mistakes SET status='revoked' WHERE key=?").run(key);
            return;
        }
        db.prepare('DELETE FROM mistakes WHERE key=?').run(key);
        if (!row.confirmed && row.source === 'standalone') {
            db.prepare('DELETE FROM attempts WHERE id=?').run(row.attempt_id);
            db.prepare('DELETE FROM questions WHERE id=? AND NOT EXISTS (SELECT 1 FROM answers WHERE question_id=questions.id)').run(row.question_id);
        }
    }
    save(key, value, mode = 'migration', answerId) {
        const db = this.db;
        if (!value)
            return this.remove(key, mode === 'source');
        if (key !== ('pages' in value ? 'batch/' : 'question/') + value.id)
            throw new Error('题目编号与内容不一致');
        const { id } = value;
        if ('pages' in value) {
            db.prepare(`INSERT INTO mistake_batches VALUES(?,?,?,?,?,?,?) ON CONFLICT(key) DO UPDATE SET
        title=excluded.title, subject=excluded.subject, date=excluded.date, closed=excluded.closed, school_paper=excluded.school_paper`)
                .run(key, id, value.title, value.subject, value.date, Number(value.closed), value.schoolPaper ? 1 : null);
            db.prepare('DELETE FROM mistake_photos WHERE batch=?').run(id);
            const insert = db.prepare('INSERT INTO mistake_photos VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)');
            value.pages.forEach((p, i) => insert.run(id, i, p.id, p.sha256, p.mediaType, p.width, p.height, p.state, p.error, p.requestId, p.sessionId ?? null, p.startedAt ?? null, p.model?.provider ?? null, p.model?.model ?? null));
            return;
        }
        const q = value;
        const answer = resolveAnswer(db, this.owner(), q, mode, answerId);
        // The old workbook only had a binary grade. Preserve it in history before applying the reviewed result.
        if (q.workbookSource && q.confirmed && (mode === 'migration' || mode === 'manual')) {
            db.prepare(`UPDATE answers SET judgment=?,grading=? WHERE id=? AND confirmed=1
        AND judgment IN ('partial','wrong') AND judgment<>?`).run(q.judgment, q.grading, answer.id, q.judgment);
        }
        db.prepare(`INSERT INTO mistakes(id,answer_id,key,batch_id,error_reason,note,confirmed,confirmed_by,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?)
      ON CONFLICT(id) DO UPDATE SET error_reason=excluded.error_reason,note=excluded.note,confirmed=excluded.confirmed,confirmed_by=excluded.confirmed_by,
      status=CASE WHEN status IN ('pending','revoked') THEN excluded.status ELSE status END`)
            .run(id, answer.id, key, q.batchId, q.errorReason ?? '', q.note, Number(q.confirmed), q.grading, q.confirmed ? 'active' : 'pending', Date.now());
        for (const table of ['mistake_tags', 'mistake_regions'])
            db.prepare(`DELETE FROM ${table} WHERE id=?`).run(id);
        q.errorTags?.forEach((tag, i) => db.prepare('INSERT INTO mistake_tags VALUES(?,?,?)').run(id, i, tag));
        q.regions.forEach((r, i) => db.prepare('INSERT INTO mistake_regions VALUES(?,?,?,?,?,?,?)').run(id, i, r.pageId, r.x, r.y, r.width, r.height));
        db.prepare('DELETE FROM answer_photo_regions WHERE answer_id=?').run(answer.id);
        q.examSource?.photos.forEach((photo, i) => db.prepare('INSERT INTO answer_photo_regions VALUES(?,?,?)').run(answer.id, i, photo));
        if (q.parts || db.prepare('SELECT 1 FROM answer_parts WHERE answer_id=?').get(answer.id)) {
            db.prepare('DELETE FROM answer_parts WHERE answer_id=?').run(answer.id);
            db.prepare('DELETE FROM question_parts WHERE question_id=? AND NOT EXISTS (SELECT 1 FROM answers a JOIN answer_parts p ON p.answer_id=a.id WHERE a.question_id=?)').run(answer.questionId, answer.questionId);
            q.parts?.forEach((p, i) => {
                const r = p.responseEvidence;
                db.prepare('INSERT INTO question_parts VALUES(?,?,?,?) ON CONFLICT DO NOTHING').run(answer.questionId, i, p.prompt, p.reference);
                db.prepare('INSERT INTO answer_parts VALUES(?,?,?,?,?,?,?,?)').run(answer.id, i, p.answer, p.judgment, r?.firstResponseStatus ?? null, r?.firstResponse ?? null, r?.correctedResponse ?? null, r?.marking ?? null);
            });
        }
        saveCitations(db, answer.owner, answer.questionId, q, mode);
    }
    read(key) {
        const db = this.db;
        if (key.startsWith('batch/')) {
            const row = db.prepare('SELECT * FROM mistake_batches WHERE key=?').get(key);
            const pages = db.prepare('SELECT * FROM mistake_photos WHERE batch=? ORDER BY pos').all(row.id).map(p => ({
                id: p.id, sha256: p.sha256, mediaType: p.mediaType, width: p.width, height: p.height, state: p.state, error: p.error, requestId: p.requestId,
                ...(p.sessionId !== null && { sessionId: p.sessionId }), ...(p.startedAt !== null && { startedAt: p.startedAt }),
                ...(p.provider !== null && { model: { provider: p.provider, model: p.model } }),
            }));
            return captureSchema.parse({ id: row.id, title: row.title, subject: row.subject, date: row.date, closed: !!row.closed, ...(row.school_paper && { schoolPaper: true }), pages });
        }
        const row = db.prepare(`SELECT m.id,m.answer_id,m.batch_id,m.note,m.error_reason,m.confirmed,m.confirmed_by,
      a.question_id,a.slot,a.judgment,a.first_status,a.first_response,a.corrected_response,a.marking,
      coalesce(e.number,a.number) number,coalesce(e.display_response,a.display_response,a.response,'') answer,
      coalesce(c.stem,q.stem) stem,coalesce(c.reference_answer,q.reference_answer,'') reference,q.review_status,
      t.source,t.id attempt_id,t.paper_id,t.attempt_code
      FROM mistakes m JOIN answers a ON a.id=m.answer_id JOIN questions q ON q.id=a.question_id JOIN attempts t ON t.id=a.attempt_id
      LEFT JOIN question_amendments c ON c.question_id=q.id LEFT JOIN answer_amendments e ON e.answer_id=a.id WHERE m.key=?`).get(key);
        if (!row)
            throw new Error('错题缺少关联作答');
        const id = String(row.id), answerId = String(row.answer_id), questionId = String(row.question_id);
        const parts = db.prepare(`SELECT p.*,q.prompt,q.reference FROM answer_parts p JOIN question_parts q ON q.question_id=? AND q.pos=p.pos
      WHERE p.answer_id=? ORDER BY p.pos`).all(questionId, answerId).map(p => ({ prompt: p.prompt, answer: p.answer, reference: p.reference, judgment: p.judgment, ...response(p) }));
        const regions = db.prepare('SELECT pageId,x,y,width,height FROM mistake_regions WHERE id=? ORDER BY pos').all(id);
        const evidence = db.prepare('SELECT * FROM answer_amendments WHERE answer_id=?').get(answerId) ?? row;
        const tags = db.prepare('SELECT tag FROM mistake_tags WHERE id=? ORDER BY pos').all(id).map(r => r.tag);
        return mistakeSchema.parse({
            id, batchId: row.batch_id, number: row.number, stem: row.stem, answer: row.answer, reference: row.reference, note: row.note,
            ...(row.error_reason && { errorReason: row.error_reason }), judgment: row.judgment === 'partial' ? 'partial' : row.judgment === 'unknown' ? 'unknown' : 'wrong',
            grading: row.confirmed_by, confirmed: !!row.confirmed, links: readCitations(db, questionId), regions, errorTags: tags,
            ...(parts.length && { parts }), ...response(evidence),
            ...(row.source === 'school' && !row.attempt_code && { schoolSource: { paperId: row.paper_id, questionId: row.slot, pageId: regions[0]?.pageId } }),
            ...(row.source === 'workbook' && { workbookSource: this.workbook(answerId, questionId, row.review_status === 'no-match') }),
            ...(row.attempt_code && { examSource: { paperId: row.paper_id, versionId: row.paper_id, attemptId: row.attempt_id, questionId: row.slot,
                    photos: db.prepare('SELECT photo FROM answer_photo_regions WHERE answer_id=? ORDER BY pos').all(answerId).map(r => r.photo) } }),
        });
    }
    workbook(answerId, questionId, noMatch) {
        const ref = this.db.prepare(`SELECT workbook_id AS workbookId,page_id AS pageId,coalesce(source_id,page_id) AS sourceId,
      round,question_index AS 'index' FROM workbook_answer_sources WHERE answer_id=?`).get(answerId);
        if (!ref)
            throw new Error('练习作答缺少出处');
        const points = this.db.prepare(`SELECT k.id,k.name,k.subject_id AS subject FROM question_knowledge_points q
      JOIN knowledge_points k ON k.id=q.knowledge_point_id WHERE q.question_id=? ORDER BY q.position`).all(questionId);
        return { ...ref, ...(points.length ? { points } : noMatch ? { noMatch: true } : {}) };
    }
}
//# sourceMappingURL=rows.js.map