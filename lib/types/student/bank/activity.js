import { createHash, randomUUID } from 'node:crypto';
import { ownerParts } from "../records/learning.js";
import { materialReader } from "../workbooks/materials.js";
import { ownedActivity } from "./read.js";
import { bankActivitySchema } from "./schema.js";
import { publishPracticeAnswer } from "./remediation.js";
export function viewActivity(db, owner, id) {
    const attempt = db.prepare(`SELECT t.id,t.source,t.status,t.total_score score,t.started_at startedAt,t.row_revision revision ${ownedActivity}`).get(owner, id);
    if (!attempt)
        throw new Error('找不到这次练习');
    const visible = Number(['review', 'graded'].includes(String(attempt.status)));
    const items = db.prepare(`SELECT a.id answerId,a.question_id questionId,coalesce(c.stem,q.stem) stem,a.response,a.judgment,a.score,
    CASE WHEN ? THEN coalesce(c.reference_answer,q.reference_answer) END reference,
    CASE WHEN ? THEN q.explanation END explanation,a.feedback,m.id mistakeId
    FROM answers a JOIN questions q ON q.id=a.question_id LEFT JOIN mistakes m ON m.answer_id=a.id AND m.status<>'revoked'
    LEFT JOIN question_amendments c ON c.question_id=q.id
    WHERE a.attempt_id=? ORDER BY a.position`).all(visible, visible, id);
    const materials = materialReader(db, owner);
    return bankActivitySchema.parse({ ...attempt, items: items.map(q => ({ ...q, materials: materials(String(q.questionId)) })) });
}
/** A request ID identifies a retry of this particular launch, never the next practice round. */
export function startActivity(db, owner, session, input) {
    const fingerprint = createHash('sha256').update(JSON.stringify(input)).digest('hex');
    const request = 'practice-' + input.requestId;
    const existing = db.prepare(`SELECT id,owner,confirm_hash FROM attempts WHERE request_id=?`).get(request);
    if (existing) {
        if (existing.owner !== owner || existing.confirm_hash !== fingerprint)
            throw new Error('练习请求已变化，请重新开始');
        return viewActivity(db, owner, String(existing.id));
    }
    if (input.mistakeIds && input.mistakeIds.length !== input.questionIds.length)
        throw new Error('请核对每道题的错题来源');
    if (input.source === 'correction' && !input.mistakeIds)
        throw new Error('订正需要关联原始错误作答');
    const id = randomUUID(), { learnerId, termId } = ownerParts(owner);
    db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,started_at,status,source_session_id,request_id,mode,confirm_hash)
    VALUES(?,?,?,?,?,?,'active',?,?,'bank',?)`).run(id, owner, learnerId, termId, input.source, Date.now(), session, request, fingerprint);
    const insert = db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,number,judgment) VALUES(?,?,?,?,?,?,'pending')`);
    const original = db.prepare(`SELECT a.id FROM mistakes m JOIN answers a ON a.id=m.answer_id JOIN attempts t ON t.id=a.attempt_id
    WHERE t.owner=? AND a.question_id=? AND m.confirmed=1 AND m.status<>'revoked' AND (? IS NULL OR m.id=?) ORDER BY m.created_at DESC,m.rowid DESC LIMIT 1`);
    let subject;
    for (const [i, question] of input.questionIds.entries()) {
        const q = db.prepare('SELECT subject_id,variant_of FROM questions WHERE id=? AND owner=?').get(question, owner);
        if (!q || subject && q.subject_id !== subject)
            throw new Error('请使用本学期同一学科的题目');
        subject = String(q.subject_id);
        const answer = randomUUID(), mistakeId = input.mistakeIds?.[i] ?? null;
        insert.run(answer, id, question, question, i, String(i + 1));
        if (input.source === 'targeted')
            continue;
        const origin = original.get(owner, input.source === 'variant' ? q.variant_of : question, mistakeId, mistakeId);
        if (!origin && (mistakeId || input.source !== 'variant'))
            throw new Error('找不到这道题的原始错误作答');
        if (origin)
            db.prepare('INSERT INTO review_activities VALUES(?,?)').run(answer, origin.id);
    }
    return viewActivity(db, owner, id);
}
/** A regrade only changes assessment columns. The original response remains immutable. */
export function changeActivity(db, mistakes, owner, input) {
    const id = input.attemptId, current = viewActivity(db, owner, id);
    if (current.revision !== input.revision)
        throw new Error('作答已更新，请重新打开练习');
    const items = new Map(current.items.map(item => [item.answerId, item]));
    const now = Date.now();
    if (input.action === 'grade') {
        if (!['review', 'graded'].includes(current.status))
            throw new Error('请先提交本次练习');
        for (const grade of input.grades) {
            const item = items.get(grade.answerId);
            if (!item || !items.delete(grade.answerId))
                throw new Error('请核对评分题号');
            const answered = !!item.response?.trim();
            if (answered === (grade.judgment === 'blank'))
                throw new Error('请保留未作答的题目为空白');
            const score = grade.judgment === 'correct' ? 1 : grade.judgment === 'wrong' || grade.judgment === 'blank' ? 0 : grade.judgment === 'partial' ? grade.score ?? 0.5 : null;
            if (grade.score !== undefined && grade.score !== score || grade.judgment === 'partial' && (score === 1 || score === 0))
                throw new Error('请核对分数与批改结果');
            db.prepare(`UPDATE answers SET judgment=?,score=?,grading='parent',confirmed=?,feedback=? WHERE id=?`)
                .run(grade.judgment, score, Number(score !== null), grade.feedback ?? null, item.answerId);
            publishPracticeAnswer(db, mistakes, owner, item.answerId);
        }
    }
    else {
        if (!['paused', 'active'].includes(current.status))
            throw new Error('已提交的作答不能再编辑');
        for (const response of input.responses) {
            if (!items.delete(response.answerId))
                throw new Error('请核对作答题号');
            db.prepare('UPDATE answers SET response=?,answered_at=? WHERE id=?').run(response.response || null, response.response.trim() ? now : null, response.answerId);
        }
        if (input.action === 'save') {
            db.prepare('UPDATE attempts SET row_revision=row_revision+1,status=? WHERE id=?').run(input.pause ? 'paused' : 'active', id);
            return viewActivity(db, owner, id);
        }
        for (const item of db.prepare(`SELECT a.id,a.response,coalesce(c.reference_answer,q.reference_answer) reference FROM answers a JOIN questions q ON q.id=a.question_id
      LEFT JOIN question_amendments c ON c.question_id=q.id WHERE attempt_id=?`).all(id)) {
            const response = String(item.response ?? '').trim(), expected = String(item.reference ?? '').trim();
            const match = response !== '' && expected !== '' && response.normalize('NFKC') === expected.normalize('NFKC');
            db.prepare(`UPDATE answers SET first_response=response,first_status=?,judgment=?,score=?,grading=?,confirmed=? WHERE id=?`)
                .run(response ? 'visible' : 'not-recorded', match ? 'correct' : response ? 'pending' : 'blank', match ? 1 : response ? null : 0, match ? 'exact' : response ? null : 'blank', Number(match || !response), item.id);
            publishPracticeAnswer(db, mistakes, owner, String(item.id));
        }
    }
    const total = db.prepare('SELECT min(confirmed) done,sum(score) score FROM answers WHERE attempt_id=?').get(id);
    db.prepare(`UPDATE attempts SET row_revision=row_revision+1,submitted_at=coalesce(submitted_at,?),duration_minutes=coalesce(duration_minutes,max(0,CAST((?-started_at)/60000 AS INTEGER))),
    status=?,total_score=? WHERE id=?`).run(now, now, total.done ? 'graded' : 'review', total.done ? total.score : null, id);
    return viewActivity(db, owner, id);
}
//# sourceMappingURL=activity.js.map