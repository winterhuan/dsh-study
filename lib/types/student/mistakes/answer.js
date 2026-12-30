/** A notebook entry points to one actual answer. Recognition and manual intake have no paper. */
import { publishQuestionChange } from "./projections.js";
import { randomUUID } from 'node:crypto';
import { clearQuestionSuggestions, ownerParts, replaceQuestionPoints } from "../records/learning.js";
export function intakeQuestion(db, owner, value, questionId) {
    const batch = db.prepare('SELECT subject FROM mistake_batches WHERE id=?').get(value.batchId);
    if (!batch)
        throw new Error('找不到原始录入批次');
    db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,created_at)
    VALUES(?,?,?,'manual',?,?,?)`).run(questionId, owner, batch.subject, value.stem, value.reference, Date.now());
}
/** Exact source keys only. A missing paper or workbook answer aborts the entire write. */
function sourceAnswer(db, q) {
    const w = q.workbookSource, e = q.examSource, s = q.schoolSource;
    if (w)
        return db.prepare(`SELECT answer_id FROM workbook_answer_sources
    WHERE workbook_id=? AND page_id=? AND question_index=? AND round=?`).get(w.workbookId, w.pageId, w.index, w.round)?.answer_id;
    if (e)
        return db.prepare(`SELECT a.id FROM answers a JOIN attempts t ON t.id=a.attempt_id
    WHERE t.id=? AND t.paper_id=? AND (t.paper_id=? OR EXISTS(SELECT 1 FROM paper_version_aliases v WHERE v.paper_id=t.paper_id AND v.version_id=?)) AND a.slot=? AND t.attempt_code IS NOT NULL`).get(e.attemptId, e.paperId, e.versionId, e.versionId, e.questionId)?.id;
    if (s)
        return db.prepare(`SELECT a.id FROM answers a JOIN attempts t ON t.id=a.attempt_id
    WHERE t.paper_id=? AND a.slot=? AND t.source='school' AND t.attempt_code IS NULL`).get(s.paperId, s.questionId)?.id;
}
function intakeAnswer(db, owner, q, existing) {
    const questionId = existing?.question_id ?? (db.prepare("SELECT 1 FROM sqlite_temp_schema WHERE name='legacy_mistake_questions'").get()
        ? db.prepare('SELECT question_id FROM legacy_mistake_questions WHERE id=?').get(q.id)?.question_id : undefined);
    const id = String(questionId ?? randomUUID());
    const answerId = String(existing?.answer_id ?? randomUUID()), activityId = String(existing?.attempt_id ?? randomUUID());
    if (!questionId)
        intakeQuestion(db, owner, q, id);
    if (existing) {
        const updated = db.prepare(`UPDATE questions SET stem=?,reference_answer=?,revision=revision+1 WHERE id=? AND (stem<>? OR reference_answer IS NOT ?)`)
            .run(q.stem, q.reference, id, q.stem, q.reference);
        if (updated.changes) {
            clearQuestionSuggestions(db, id);
            publishQuestionChange(db, id, 'content', 'question/' + q.id);
        }
    }
    const batch = db.prepare('SELECT date FROM mistake_batches WHERE id=?').get(q.batchId);
    const date = /^\d{4}-\d\d-\d\d$/u.test(String(batch.date)) ? Date.parse(batch.date + 'T12:00:00') : NaN;
    const at = Number.isFinite(date) ? date : null;
    const { learnerId, termId } = ownerParts(owner);
    db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,started_at,submitted_at,status,actual_date)
    VALUES(?,?,?,?,'standalone',?,?,?,?) ON CONFLICT(id) DO UPDATE SET status=excluded.status,submitted_at=excluded.submitted_at`)
        .run(activityId, owner, learnerId, termId, at ?? Date.now(), q.confirmed ? at : null, q.confirmed ? 'confirmed' : 'pending', batch.date || null);
    const evidence = q.responseEvidence;
    const response = evidence ? evidence.firstResponse : q.answer || null;
    db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,response,display_response,judgment,grading,answered_at,first_status,first_response,
    corrected_response,marking,confirmed,number) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET response=excluded.response,display_response=excluded.display_response,judgment=excluded.judgment,
    grading=excluded.grading,first_status=excluded.first_status,first_response=excluded.first_response,corrected_response=excluded.corrected_response,
    marking=excluded.marking,confirmed=excluded.confirmed,number=excluded.number`)
        .run(answerId, activityId, id, id, response, q.answer !== response ? q.answer : null, q.judgment, q.grading, at, evidence?.firstResponseStatus ?? null, evidence?.firstResponse ?? null, evidence?.correctedResponse ?? null, evidence?.marking ?? null, Number(q.confirmed), q.number);
    return answerId;
}
/** Retain only human corrections that differ from the transcription, without mutating the original result. */
function amendments(db, value, answer, manual) {
    const stem = value.stem === answer.stem ? null : value.stem;
    const reference = value.reference === (answer.reference_answer ?? '') ? null : value.reference;
    const updated = stem !== null || reference !== null
        ? db.prepare(`INSERT INTO question_amendments VALUES(?,?,?) ON CONFLICT(question_id) DO UPDATE SET
        stem=excluded.stem,reference_answer=excluded.reference_answer
        WHERE stem IS NOT excluded.stem OR reference_answer IS NOT excluded.reference_answer`).run(answer.question_id, stem, reference)
        : db.prepare('DELETE FROM question_amendments WHERE question_id=?').run(answer.question_id);
    if (manual && updated.changes) {
        const questionId = String(answer.question_id);
        db.prepare('UPDATE questions SET revision=revision+1 WHERE id=?').run(questionId);
        clearQuestionSuggestions(db, questionId);
        publishQuestionChange(db, questionId, 'content', 'question/' + value.id);
    }
    const display = value.answer === (answer.display_response ?? answer.response ?? '') ? null : value.answer;
    const number = value.number === answer.number ? null : value.number;
    const e = value.responseEvidence;
    const evidenceChanged = (e?.firstResponseStatus ?? null) !== answer.first_status || (e?.firstResponse ?? null) !== answer.first_response
        || (e?.correctedResponse ?? null) !== answer.corrected_response || (e?.marking ?? null) !== answer.marking;
    if (display === null && number === null && !evidenceChanged) {
        db.prepare('DELETE FROM answer_amendments WHERE answer_id=?').run(answer.id);
        return;
    }
    db.prepare(`INSERT INTO answer_amendments VALUES(?,?,?,?,?,?,?) ON CONFLICT(answer_id) DO UPDATE SET number=excluded.number,
    display_response=excluded.display_response,first_status=excluded.first_status,first_response=excluded.first_response,
    corrected_response=excluded.corrected_response,marking=excluded.marking`)
        .run(answer.id, number, display, e?.firstResponseStatus ?? null, e?.firstResponse ?? null, e?.correctedResponse ?? null, e?.marking ?? null);
}
export function resolveAnswer(db, owner, q, mode, explicit) {
    const existing = db.prepare(`SELECT m.answer_id,a.question_id,a.attempt_id,t.source FROM mistakes m JOIN answers a ON a.id=m.answer_id
    JOIN attempts t ON t.id=a.attempt_id WHERE m.id=?`).get(q.id);
    const sourced = q.workbookSource || q.examSource || q.schoolSource;
    let id = explicit ?? (sourced ? sourceAnswer(db, q) : existing?.answer_id);
    if (!sourced && !explicit && (!existing || existing.source === 'standalone'))
        id = intakeAnswer(db, owner, q, existing);
    if (!id || existing && existing.answer_id !== id)
        throw new Error('错题必须保留原始作答');
    const answer = db.prepare(`SELECT a.*,q.stem,q.reference_answer,q.owner,q.subject_id,t.source FROM answers a JOIN questions q ON q.id=a.question_id
    JOIN attempts t ON t.id=a.attempt_id WHERE a.id=?`).get(id);
    if (!answer || owner !== answer.owner)
        throw new Error('找不到这份学习档案的作答');
    if (q.confirmed && !['partial', 'wrong', 'blank'].includes(String(answer.judgment)))
        throw new Error('请先核对错误作答');
    if (sourced && mode !== 'source')
        amendments(db, q, answer, mode === 'manual');
    return { id: String(id), questionId: String(answer.question_id), owner: String(answer.owner) };
}
export function readCitations(db, id) {
    return db.prepare('SELECT * FROM question_citations WHERE question_id=? ORDER BY pos').all(id).map(l => ({
        bookId: l.bookId, pageId: l.pageId, contentSha256: l.contentSha256, label: l.label,
        ...(l.lessonId !== null && { lessonId: l.lessonId }), ...(l.conceptId !== null && { conceptId: l.conceptId }), ...(l.indexSha256 !== null && { indexSha256: l.indexSha256 }),
    }));
}
/** Check the entire source, including the reviewed content. A legacy label alone grants no link. */
export function reviewedTargets(db, owner, id, links) {
    const result = new Map();
    if (!links.some(l => l.conceptId))
        return [];
    const match = db.prepare(`SELECT k.id FROM textbook_knowledge_points m JOIN textbook_concept_sources s USING(book_id,concept_id)
    JOIN knowledge_points k ON k.id=m.knowledge_point_id JOIN questions q ON q.owner=k.owner AND q.subject_id=k.subject_id
    JOIN textbooks b USING(book_id) JOIN textbook_review_pages p USING(book_id,page_id)
    WHERE q.id=? AND m.owner=? AND m.book_id=? AND s.chapter_id=? AND m.concept_id=? AND s.page_id=? AND p.content_hash=? AND b.directory_hash=?`);
    for (const l of links) {
        if (!l.conceptId || !l.lessonId || !l.indexSha256)
            continue;
        const row = match.get(id, owner, l.bookId, l.bookId + ':' + l.lessonId, l.conceptId, l.pageId, l.contentSha256, l.indexSha256);
        if (!row)
            continue;
        const knowledgePointId = String(row.id);
        result.set(knowledgePointId, { knowledgePointId, lessonId: l.lessonId, conceptId: l.conceptId });
    }
    return [...result.values()];
}
export function saveCitations(db, owner, questionId, value, mode) {
    const manual = mode === 'manual';
    const previous = readCitations(db, questionId);
    if (mode === 'source' && value.examSource) {
        // A sealed paper may refer to a question that has since been reviewed in the bank.
        if (previous.length || !value.links.length)
            return;
        const accepted = new Set(db.prepare('SELECT knowledge_point_id FROM question_knowledge_points WHERE question_id=?').all(questionId).map(r => r.knowledge_point_id));
        if (!accepted.size || reviewedTargets(db, owner, questionId, value.links).some(p => !accepted.has(p.knowledgePointId)))
            return;
    }
    const now = value.links;
    const changed = JSON.stringify(previous) !== JSON.stringify(now.map(l => ({ bookId: l.bookId, pageId: l.pageId, contentSha256: l.contentSha256, label: l.label,
        lessonId: l.lessonId, conceptId: l.conceptId, indexSha256: l.indexSha256 })));
    if (changed) {
        db.prepare('DELETE FROM question_citations WHERE question_id=?').run(questionId);
        const add = db.prepare('INSERT INTO question_citations VALUES(?,?,?,?,?,?,?,?,?)');
        now.forEach((l, i) => add.run(questionId, i, l.bookId, l.pageId, l.lessonId ?? null, l.conceptId ?? null, l.indexSha256 ?? null, l.contentSha256, l.label));
    }
    if (manual && changed)
        publishQuestionChange(db, questionId, 'links', 'question/' + value.id);
    if (!value.confirmed || !changed && !manual)
        return;
    const decided = db.prepare("SELECT 1 FROM questions WHERE id=? AND review_status<>'pending'").get(questionId);
    if (decided && (!manual || !changed))
        return;
    const points = reviewedTargets(db, owner, questionId, now);
    if (points.length)
        replaceQuestionPoints(db, questionId, points, Date.now());
    else if (manual && previous.some(l => l.conceptId) && !now.some(l => l.conceptId))
        replaceQuestionPoints(db, questionId, [], null);
}
//# sourceMappingURL=answer.js.map