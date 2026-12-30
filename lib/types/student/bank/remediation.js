import { publishQuestionChange } from "../mistakes/projections.js";
import { randomUUID } from 'node:crypto';
import { captureSchema, mistakeSchema } from "../mistakes/schema.js";
import { readCitations } from "../mistakes/answer.js";
/** Rebuild the status from real follow-up attempts. A regrade can undo that progress. */
export function refreshProgress(db, originalAnswerId) {
    const latest = db.prepare(`SELECT t.source,a.judgment FROM review_activities r JOIN answers a ON a.id=r.answer_id
    JOIN attempts t ON t.id=a.attempt_id WHERE r.original_answer_id=? AND a.confirmed=1 AND a.judgment IN ('wrong','partial','correct')
    ORDER BY coalesce(a.answered_at,t.submitted_at,t.started_at) DESC,a.rowid DESC LIMIT 1`).get(originalAnswerId);
    const status = latest?.judgment === 'correct' ? latest.source === 'correction' ? 'corrected' : 'consolidated' : 'active';
    const result = db.prepare(`UPDATE mistakes SET status=? WHERE answer_id=? AND status NOT IN ('pending','revoked',?)`)
        .run(status, originalAnswerId, status);
    if (result.changes)
        publishQuestionChange(db, originalAnswerId, 'progress');
}
/** Notebook entries and their activity's grades commit together. Repeating a mistake creates a new fact. */
export function publishPracticeAnswer(db, store, owner, answerId) {
    const row = db.prepare(`SELECT a.*,q.subject_id,q.stem,q.reference_answer,t.source,t.started_at,m.id mistake,m.status,
    r.original_answer_id FROM answers a JOIN questions q ON q.id=a.question_id JOIN attempts t ON t.id=a.attempt_id
    LEFT JOIN mistakes m ON m.answer_id=a.id LEFT JOIN review_activities r ON r.answer_id=a.id WHERE a.id=? AND t.owner=?`).get(answerId, owner);
    if (!row)
        throw new Error('找不到本次作答');
    if (row.original_answer_id)
        refreshProgress(db, String(row.original_answer_id));
    if (!row.confirmed || !['wrong', 'partial'].includes(String(row.judgment))) {
        if (row.mistake && row.status !== 'revoked')
            store.writeSourceInTransaction('question/' + row.mistake, randomUUID(), { answerId }, null);
        return;
    }
    const batchId = String(row.attempt_id), id = String(row.mistake ?? randomUUID());
    if (!store.row('batch/' + batchId)) {
        const date = new Date(Number(row.answered_at ?? row.started_at));
        const batch = captureSchema.parse({ id: batchId, subject: row.subject_id, title: row.source === 'redo' ? '错题重做' : row.source === 'variant' ? '变式练习' : row.source === 'correction' ? '订正' : '专项练习',
            date: [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-'), closed: true, pages: [] });
        store.writeSourceInTransaction('batch/' + batchId, randomUUID(), batch, batch);
    }
    const previous = store.retained(id);
    const mistake = mistakeSchema.parse({ id, batchId, number: row.number, stem: row.stem, reference: row.reference_answer ?? '', answer: row.display_response ?? row.response ?? '',
        note: previous?.note ?? '', errorTags: previous?.errorTags ?? [], errorReason: previous?.errorReason, judgment: row.judgment,
        grading: row.grading === 'self' ? 'self' : 'parent', confirmed: true, regions: [], links: readCitations(db, String(row.question_id)) });
    store.writeSourceInTransaction('question/' + id, randomUUID(), mistake, mistake, answerId);
    refreshProgress(db, answerId);
}
//# sourceMappingURL=remediation.js.map