import { createHash } from 'node:crypto';
import { ownerParts } from "../records/learning.js";
import { examVersionSchema } from "../exams/schema.js";
import { readVersion } from "../exams/paper-versions.js";
/** Reuse the current presentation and scoring rules, retaining the bank ID. Never turn a missing key into a wrong answer. */
export function bankPaper(db, exams, owner, session, input) {
    const key = createHash('sha256').update(JSON.stringify([owner, input.requestId])).digest('hex');
    const paperId = 'bank-' + key;
    const passages = new Map();
    const cache = new Map();
    const get = db.prepare(`SELECT q.id,q.subject_id,q.explanation,coalesce(c.stem,q.stem) stem,coalesce(c.reference_answer,q.reference_answer) reference_answer FROM questions q LEFT JOIN question_amendments c ON c.question_id=q.id WHERE q.owner=? AND q.id=?`);
    const material = db.prepare(`SELECT p.slot,b.* FROM paper_questions p JOIN papers b ON b.id=p.paper_id
    WHERE p.question_id=? AND b.owner=? AND b.source='generated' AND p.explicit_bank=0
    ORDER BY b.updated_at DESC LIMIT 1`);
    let subject, bookId = input.bookId ?? '';
    const questions = input.questionIds.map((id, i) => {
        const row = get.get(owner, id);
        if (!row || subject && row.subject_id !== subject)
            throw new Error('请为试卷选择同一学科的题目');
        subject = String(row.subject_id);
        const source = material.get(id, owner), slot = 'q' + (i + 1);
        if (source) {
            const versionId = String(source.id);
            if (!cache.has(versionId))
                cache.set(versionId, readVersion(db, source));
            const version = cache.get(versionId), item = version.questions.find(q => q.id === source.slot);
            if (item.prompt === row.stem && item.acceptedAnswers[0] === row.reference_answer) {
                if (item.audio || item.textbookAsset || item.chineseSheet || item.englishSheet || item.audioPrompt?.kind === 'recording') {
                    if (bookId && bookId !== version.bookId)
                        throw new Error('请将使用教材附件的题目按教材分别组卷');
                    bookId = version.bookId;
                }
                const passage = version.passages?.find(p => p.id === item.passageId);
                const range = versionId + '/' + item.passageId;
                if (passage && !passages.has(range))
                    passages.set(range, { ...passage, id: 'passage' + (passages.size + 1) });
                const copy = { ...item, id: slot, bankQuestionId: id, concepts: item.chineseSheet || item.englishSheet ? item.concepts : [] };
                delete copy.workbookRef;
                delete copy.mistakeRef;
                if (passage)
                    copy.passageId = passages.get(range).id;
                return copy;
            }
        }
        const reference = String(row.reference_answer ?? '').trim();
        return { id: slot, bankQuestionId: id, kind: reference ? 'fill' : 'short-answer', prompt: row.stem, maxPoints: 1,
            acceptedAnswers: reference ? [reference] : [], rubric: row.explanation || '请根据题意逐题核对' };
    });
    if (bookId && !db.prepare('SELECT 1 FROM textbooks WHERE book_id=? AND subject_id=?').get(bookId, subject))
        throw new Error('教材与题目学科不符');
    const version = examVersionSchema.parse({ paperId, title: input.title, subject, bookId, firstMode: input.mode, scopeTitle: input.title,
        rules: { kind: 'quiz', feedback: 'after-submit', timeLimitMinutes: null, hintsAllowed: false }, questions,
        ...(passages.size && { passages: [...passages.values()] }), totalPoints: questions.reduce((total, q) => total + q.maxPoints, 0) });
    const { learnerId, termId } = ownerParts(owner);
    const saved = exams.command(owner, learnerId, termId, session, session, { action: 'save-draft', requestId: paperId, version });
    if (!('version' in saved))
        throw new Error('未生成试卷草稿');
    return { kind: 'paper', paperId, versionId: saved.versionId };
}
//# sourceMappingURL=paper.js.map