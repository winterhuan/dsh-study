/** A selection is a resume handle. The activity and answer carry the learner's submission. */
import { refreshProgress } from "../bank/remediation.js";
import { randomUUID } from 'node:crypto';
import { ownerParts, replaceQuestionPoints } from "../records/learning.js";
import { migrateTables } from "../shared-io.js";
import { persistedPracticeAttemptSchema } from "./schema.js";
const schema = `CREATE TABLE practice_context(
  attempt_id TEXT PRIMARY KEY REFERENCES attempts ON DELETE CASCADE, request_id TEXT NOT NULL UNIQUE, request_hash TEXT,
  title TEXT NOT NULL, recording INTEGER NOT NULL, target_id TEXT, concept_id TEXT, item_id TEXT, kind TEXT NOT NULL,
  book_id TEXT, lesson_id TEXT, directory_digest TEXT, mode TEXT, selected_concept TEXT, has_practice INTEGER NOT NULL,
  audio_id TEXT, audio_hash TEXT, resume_revision INTEGER, resume_digest TEXT, explain_mode TEXT, prompt_at_submission TEXT
) STRICT;
CREATE INDEX practice_item ON practice_context(item_id,kind);
CREATE TRIGGER preserve_practice_prompt BEFORE UPDATE OF stem ON questions WHEN NEW.stem IS NOT OLD.stem
BEGIN
  UPDATE practice_context SET prompt_at_submission=OLD.stem WHERE prompt_at_submission IS NULL
    AND attempt_id IN (SELECT attempt_id FROM answers WHERE question_id=OLD.id);
END;
CREATE TABLE practice_entry_targets(
  attempt_id TEXT REFERENCES practice_context ON DELETE CASCADE, position INTEGER NOT NULL, entry_id TEXT NOT NULL,
  PRIMARY KEY(attempt_id,position)
) STRICT;
CREATE TABLE practice_mistake_targets(
  attempt_id TEXT REFERENCES practice_context ON DELETE CASCADE, position INTEGER NOT NULL, mistake_id TEXT NOT NULL, revision INTEGER NOT NULL,
  prior_response TEXT, prior_hint INTEGER, prior_note TEXT, PRIMARY KEY(attempt_id,position)
) STRICT;
CREATE INDEX reviewed_mistake ON practice_mistake_targets(mistake_id);`;
function selection(db, row) {
    const { kind, attempt_id } = row;
    const lesson = { bookId: row.book_id, lessonId: row.lesson_id };
    if (kind === 'mistake' || kind === 'mistakes') {
        const questions = db.prepare('SELECT * FROM practice_mistake_targets WHERE attempt_id=? ORDER BY position').all(attempt_id).map(r => ({
            mistakeId: r.mistake_id, revision: r.revision, ...(r.prior_response !== null && { priorAttempt: { answer: r.prior_response,
                    ...(r.prior_hint !== null && { usedHint: !!r.prior_hint }), ...(r.prior_note !== null && { note: r.prior_note }) } }),
        }));
        return kind === 'mistake' ? { kind, ...questions[0], ...(row.explain_mode && { explainMode: row.explain_mode }) }
            : { kind, questions, group: { ...lesson, ...(row.selected_concept && { conceptId: row.selected_concept }) } };
    }
    return { kind, ...lesson, indexSha256: row.directory_digest,
        ...(row.mode && { mode: row.mode }), ...(row.has_practice && { practice: row.selected_concept ? { conceptId: row.selected_concept } : {} }),
        ...(row.audio_id && { audioId: row.audio_id, sha256: row.audio_hash }), ...(row.resume_revision !== null && { resumeRevision: row.resume_revision }),
        ...(row.resume_digest && { resumeContentSha256: row.resume_digest }),
        ...(['vocabulary', 'chinese-wordbook', 'math-notebook'].includes(String(kind)) && { entryIds: db.prepare('SELECT entry_id FROM practice_entry_targets WHERE attempt_id=? ORDER BY position').all(attempt_id).map(v => v.entry_id) }),
    };
}
function writeSelection(db, id, item, sourceId, changedPrompt) {
    const sel = item.selection;
    const lesson = sel.kind === 'mistakes' ? sel.group : 'bookId' in sel ? sel : undefined;
    db.prepare('INSERT INTO practice_context VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(id, item.id, item.requestHash ?? null, item.title, Number(item.recording), item.targetId ?? null, item.conceptId ?? null, sourceId, sel.kind, lesson?.bookId ?? null, lesson?.lessonId ?? null, 'indexSha256' in sel ? sel.indexSha256 : null, 'mode' in sel ? sel.mode : null, (sel.kind === 'mistakes' ? sel.group.conceptId : sel.kind === 'passage' ? sel.practice?.conceptId : null) ?? null, Number(sel.kind === 'passage' && !!sel.practice), sel.kind === 'audio' ? sel.audioId : null, sel.kind === 'audio' ? sel.sha256 : null, sel.kind === 'audio' ? sel.resumeRevision ?? null : null, sel.kind === 'recitation' ? sel.resumeContentSha256 ?? null : null, sel.kind === 'mistake' ? sel.explainMode ?? null : null, changedPrompt);
    if ('entryIds' in sel)
        sel.entryIds.forEach((entry, i) => db.prepare('INSERT INTO practice_entry_targets VALUES(?,?,?)').run(id, i, entry));
    const targets = sel.kind === 'mistake' ? [sel] : sel.kind === 'mistakes' ? sel.questions : [];
    targets.forEach((target, i) => {
        const prev = target.priorAttempt;
        db.prepare('INSERT INTO practice_mistake_targets VALUES(?,?,?,?,?,?,?)').run(id, i, target.mistakeId, target.revision, prev?.answer ?? null, prev?.usedHint === undefined ? null : Number(prev.usedHint), prev?.note ?? null);
    });
}
function materialId(input) {
    if (!input)
        return null;
    const source = input.source;
    switch (source.kind) {
        case 'variant': return 'variant/' + source.variantId;
        case 'pack': return 'pack/' + source.callId + '/' + source.itemId;
        case 'lab3d': return 'lab3d/' + source.callId;
        case 'prepared-item': return 'item/' + source.itemId;
        case 'reading': return 'reading/' + source.segmentId;
    }
}
function subjectOf(db, sel, original) {
    if (original)
        return String(original.subject_id);
    const bookId = 'bookId' in sel ? sel.bookId : sel.kind === 'mistakes' ? sel.group.bookId : null;
    const subject = bookId && db.prepare('SELECT subject_id FROM textbooks WHERE book_id=?').get(bookId)?.subject_id;
    if (subject)
        return String(subject);
    return sel.kind === 'vocabulary' ? 'english' : sel.kind === 'chinese-wordbook' ? 'chinese' : sel.kind.startsWith('math-') ? 'math' : 'other';
}
function practiceQuestion(db, owner, item, itemId, input) {
    const sel = item.selection;
    const mistakeId = sel.kind === 'mistake' ? sel.mistakeId : sel.kind === 'mistakes' ? item.targetId : undefined;
    const original = mistakeId ? db.prepare(`SELECT q.id,q.subject_id,q.stem,coalesce(c.stem,q.stem) reviewed FROM mistakes m
    JOIN answers a ON m.answer_id=a.id JOIN questions q ON q.id=a.question_id LEFT JOIN question_amendments c ON c.question_id=q.id
    WHERE m.id=? AND q.owner=?`).get(mistakeId, owner) : undefined;
    if (original && input?.source.kind !== 'variant' && (item.question === original.stem || item.question === original.reviewed)) {
        return { id: String(original.id), source: 'redo', changed: original.stem !== item.question ? item.question : null };
    }
    const source = original || input?.source.kind === 'variant' ? 'variant' : 'practice';
    const subject = subjectOf(db, sel, original);
    if (itemId) {
        const existing = db.prepare(`SELECT q.id FROM practice_context p JOIN answers a USING(attempt_id) JOIN questions q ON q.id=a.question_id
      WHERE p.kind=? AND p.item_id=? AND p.target_id IS ? AND p.book_id IS ? AND p.lesson_id IS ? AND p.directory_digest IS ?
      AND q.owner=? AND q.subject_id=? AND q.stem=? AND q.reference_answer IS ? LIMIT 1`).get(sel.kind, itemId, item.targetId ?? null, 'bookId' in sel ? sel.bookId : null, 'lessonId' in sel ? sel.lessonId : null, 'indexSha256' in sel ? sel.indexSha256 : null, owner, subject, item.question, input?.acceptedAnswers?.[0] ?? null);
        if (existing)
            return { id: String(existing.id), source, changed: null };
    }
    const id = randomUUID();
    db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,created_at) VALUES(?,?,?,?,?,?,?)`)
        .run(id, owner, subject, input?.checkKind ?? source, item.question, input?.acceptedAnswers?.[0] ?? null, item.at);
    if (item.conceptId && 'bookId' in sel) {
        const ref = db.prepare(`SELECT m.knowledge_point_id FROM textbook_knowledge_points m JOIN textbook_concept_sources s USING(book_id,concept_id)
      JOIN textbooks b USING(book_id) WHERE m.owner=? AND m.book_id=? AND m.concept_id=? AND s.chapter_id=? AND b.directory_hash=?`)
            .get(owner, sel.bookId, item.conceptId, sel.bookId + ':' + sel.lessonId, sel.indexSha256);
        if (ref)
            replaceQuestionPoints(db, id, [{ knowledgePointId: String(ref.knowledge_point_id), lessonId: sel.lessonId, conceptId: item.conceptId }], item.at);
    }
    else if (original) {
        db.prepare(`INSERT INTO question_proposals(question_id,knowledge_point_id,reason,created_at) SELECT ?,knowledge_point_id,'关联错题的知识点，需核对变式题',? FROM question_knowledge_points WHERE question_id=?`)
            .run(id, item.at, original.id);
    }
    return { id, source, changed: null };
}
export class PracticeRows {
    db;
    constructor(db) {
        this.db = db;
        if (db.prepare("SELECT 1 FROM sqlite_schema WHERE name='practice_context'").get())
            return;
        migrateTables(db, () => {
            db.exec(schema);
            if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='practice_attempts'").get())
                return;
            for (const row of db.prepare('SELECT * FROM practice_attempts ORDER BY rowid').all()) {
                const item = persistedPracticeAttemptSchema.parse(JSON.parse(String(row.body)));
                if (row.id !== item.id || row.session_id !== item.sessionId || row.at !== item.at)
                    throw new Error('历史复习记录与身份不一致');
                this.insert(String(row.owner), item);
            }
            db.exec('DROP TABLE practice_attempts');
        });
    }
    insert(owner, item, input) {
        const db = this.db, id = randomUUID(), answerId = randomUUID(), source = materialId(input);
        const question = practiceQuestion(db, owner, item, source, input);
        const { learnerId, termId } = ownerParts(owner);
        db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,source_session_id,started_at,submitted_at,status)
      VALUES(?,?,?,?,?,?,?,?,'confirmed')`).run(id, owner, learnerId, termId, question.source, item.sessionId, item.at, item.at);
        const judgment = item.outcome === 'incorrect' ? 'wrong' : item.outcome;
        db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,response,display_response,judgment,grading,answered_at,feedback,hint,confirmed)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?)`).run(answerId, id, question.id, question.id, input?.answer ?? item.answer, input?.resolvedEvaluation ? item.answer : null, judgment, input?.selfOutcome ? 'self' : input?.checkKind ?? 'historical', item.at, item.feedback, item.hint, Number(judgment !== 'unknown'));
        writeSelection(db, id, item, source, question.changed);
        const target = item.selection.kind === 'mistake' ? item.selection.mistakeId : item.selection.kind === 'mistakes' ? item.targetId : undefined;
        if (target) {
            const parent = db.prepare(`SELECT a.id,a.question_id FROM mistakes m JOIN answers a ON a.id=m.answer_id JOIN attempts t ON t.id=a.attempt_id
        WHERE m.id=? AND t.owner=?`).get(target, owner);
            if (parent) {
                db.prepare('INSERT INTO review_activities VALUES(?,?)').run(answerId, parent.id);
                if (question.source === 'variant')
                    db.prepare('UPDATE questions SET variant_of=? WHERE id=?').run(parent.question_id, question.id);
                refreshProgress(db, String(parent.id));
            }
        }
        return answerId;
    }
    read(row) {
        return persistedPracticeAttemptSchema.parse({ id: row.request_id, ...(row.request_hash && { requestHash: row.request_hash }), sessionId: row.source_session_id,
            at: row.started_at, title: row.title, question: row.prompt_at_submission ?? row.stem, answer: row.display_response ?? row.response ?? '', recording: !!row.recording,
            outcome: row.judgment === 'wrong' ? 'incorrect' : row.judgment, hint: row.hint, feedback: row.feedback,
            ...(row.target_id && { targetId: row.target_id }), ...(row.concept_id && { conceptId: row.concept_id }), selection: selection(this.db, row) });
    }
    query = `SELECT p.*,t.owner,t.source_session_id,t.started_at,q.stem,a.display_response,a.response,a.judgment,a.hint,a.feedback
    FROM practice_context p JOIN attempts t ON t.id=p.attempt_id JOIN answers a ON a.attempt_id=t.id JOIN questions q ON q.id=a.question_id`;
    find(owner, requestId) {
        const row = this.db.prepare(this.query + ' WHERE p.request_id=?').get(requestId);
        if (!row)
            return;
        if (row.owner !== owner)
            throw new Error('练习记录的身份已用于其他学习档案');
        return this.read(row);
    }
    list(owner, limit) {
        return this.db.prepare(this.query + ' WHERE t.owner=? ORDER BY t.started_at DESC,p.request_id LIMIT ?').all(owner, limit).map(row => this.read(row));
    }
}
//# sourceMappingURL=rows.js.map