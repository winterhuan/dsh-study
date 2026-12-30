import { publishPracticeAnswer } from "../bank/remediation.js";
import { PracticeRows } from "./rows.js";
import { runImmediateTransaction } from "../shared-io.js";
import { createHash } from 'node:crypto';
import { SessionId } from '@deepseek-ai/dsh-session';
import { evaluatePracticeAnswer } from "./evaluate.js";
import { persistedPracticeAttemptSchema, practiceRecordInputSchema, verifiedPracticeRecordInputSchema } from "./schema.js";
/** Practice is one of the sources of the shared answer history. */
export class PracticeStore {
    db;
    mistakes;
    rows;
    constructor(db, mistakes) {
        this.db = db;
        this.mistakes = mistakes;
        this.rows = new PracticeRows(db);
    }
    /** Record one actual learner practice submission idempotently after deterministic verification.
     * @param owner - Serialized `{ learnerId, termId }` owner key.
     * @param sessionId - Authorized main learning session ID.
     * @param raw - Source-resolved input produced by the Host.
     * @param now - Current epoch milliseconds.
     * @returns Persisted attempt row and whether it matched an existing idempotent request.
     */
    record(owner, sessionId, raw, now = Date.now()) {
        const input = verifiedPracticeRecordInputSchema.parse(raw);
        const requestHash = this.requestHash(input);
        const evaluated = input.resolvedEvaluation ?? evaluatePracticeAnswer({
            answer: input.answer,
            recording: input.recording,
            checkKind: input.checkKind,
            ...(input.acceptedAnswers ? { acceptedAnswers: input.acceptedAnswers } : {}),
            ...(input.answerRules ? { answerRules: input.answerRules } : {}),
            ...(input.selfOutcome ? { selfOutcome: input.selfOutcome } : {}),
        });
        const outcome = input.recording && !input.answer.trim() ? 'unknown' : evaluated.outcome;
        const hint = outcome === 'unknown'
            ? 'unknown'
            : input.usedHint ? 'assisted' : 'independent';
        const attempt = persistedPracticeAttemptSchema.parse({
            id: input.requestId,
            requestHash,
            sessionId,
            at: now,
            title: input.title,
            question: input.question,
            answer: input.resolvedEvaluation ? `${input.resolvedEvaluation.summaryAnswer}；原提交：${input.answer}` : input.answer,
            recording: input.recording,
            outcome,
            hint,
            feedback: (input.feedback?.trim() || evaluated.feedback).slice(0, 2000),
            ...(input.targetId ? { targetId: input.targetId } : {}),
            ...(input.conceptId ? { conceptId: input.conceptId } : {}),
            selection: input.selection,
        });
        return runImmediateTransaction(this.db, () => {
            const prior = this.rows.find(owner, input.requestId);
            if (!prior) {
                const answerId = this.rows.insert(owner, attempt, input);
                publishPracticeAnswer(this.db, this.mistakes, owner, answerId);
                return { attempt, duplicated: false };
            }
            const same = prior.sessionId === attempt.sessionId
                && prior.title === attempt.title
                && prior.question === attempt.question
                && prior.answer === attempt.answer
                && prior.recording === attempt.recording
                && prior.outcome === attempt.outcome
                && prior.hint === attempt.hint
                && prior.feedback === attempt.feedback
                && prior.targetId === attempt.targetId
                && prior.conceptId === attempt.conceptId
                && (prior.requestHash === undefined || prior.requestHash === attempt.requestHash)
                && JSON.stringify(prior.selection) === JSON.stringify(attempt.selection);
            if (!same)
                throw new Error('该作答请求身份已用于不同的练习内容');
            return { attempt: prior, duplicated: true };
        });
    }
    /** Return an exact retry before its source is re-read, which may have expired or changed. */
    retry(owner, sessionId, raw) {
        const input = practiceRecordInputSchema.parse(raw);
        const prior = this.rows.find(owner, input.requestId);
        if (!prior)
            return undefined;
        if (prior.requestHash === undefined)
            return undefined;
        if (prior.sessionId !== sessionId || prior.requestHash !== this.requestHash(input)) {
            throw new Error('该作答请求身份已用于不同的练习内容');
        }
        return { attempt: prior, duplicated: true };
    }
    requestHash(input) {
        return createHash('sha256').update(JSON.stringify({
            source: input.source,
            answer: input.answer,
            recording: input.recording,
            usedHint: input.usedHint,
            ...(input.selfOutcome ? { selfOutcome: input.selfOutcome } : {}),
        })).digest('hex');
    }
    /** List all persisted attempts for one owner, newest first. */
    list(owner, limit = 2000) {
        return this.rows.list(owner, limit);
    }
    /** Project persisted local practice attempts into unified LearningEvidence rows. */
    evidence(owner) {
        return this.list(owner, -1).map((item) => ({
            id: 'practice/' + item.id,
            at: item.at,
            sessionId: SessionId(item.sessionId),
            title: item.title,
            question: item.question,
            answer: item.answer,
            feedback: item.feedback,
            recording: item.recording,
            source: 'practice',
            outcome: item.outcome,
            hint: item.hint,
            assessed: true,
            ...(item.targetId ? { targetId: item.targetId } : {}),
            ...(item.conceptId ? { conceptId: item.conceptId } : {}),
            selection: item.selection,
        }));
    }
    /** Project recent local practice sessions for cross-session workbench continuity. */
    recentActivities(owner) {
        return this.list(owner, 40).map((item) => ({
            id: 'practice/' + item.id,
            sessionId: SessionId(item.sessionId),
            at: item.at,
            title: item.title,
            hasAttempt: true,
            assessed: true,
            selection: item.selection,
        }));
    }
}
//# sourceMappingURL=store.js.map