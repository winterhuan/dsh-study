/** Authorized original classroom records feed the shared reader; only the native agent writes academic files. */
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { canonical } from "../learning/shared.js";
import { OpenmaicError, boundedOpenmaicOperation } from "./connection.js";
import { feedbackBindingSchema, feedbackCheckpointSchema, officialQuestionSchema, openmaicQuestionSchema, officialRuntimeRecordSchema, officialRuntimePayloadSchema } from "./feedback-schema.js";
const sourceId = z.string().min(1).max(500).refine(value => value !== '.' && value !== '..' && !/[\u0000-\u001f]/u.test(value));
const stamp = z.string().max(80).refine(value => Number.isFinite(Date.parse(value)));
const sessionSchema = z.object({ id: sourceId, runtimeDslVersion: z.literal('0.1.0'), kind: z.string(), stageId: sourceId, learnerKey: sourceId, status: z.enum(['active', 'completed', 'archived']), createdAt: stamp, updatedAt: stamp }).passthrough();
const recordSchema = officialRuntimeRecordSchema;
const payloadSchema = officialRuntimePayloadSchema;
const manifestSchema = z.object({ rev: z.number().int().nonnegative(), scenes: z.array(z.object({ id: sourceId, order: z.number().int(), rev: z.number().int().nonnegative() }).strict()).max(500) }).strict();
const documentSchema = z.object({ dslVersion: z.literal('0.3.0'), stage: z.object({ id: sourceId }).passthrough(), scenes: z.array(z.object({ id: sourceId, stageId: sourceId, type: z.string(), content: z.unknown() }).passthrough()).max(500) }).passthrough();
const captureSchema = z.object({ binding: feedbackBindingSchema, stageId: sourceId, base: z.string(), learnerKey: sourceId, questions: z.array(openmaicQuestionSchema).max(200), heads: feedbackCheckpointSchema.shape.attempts }).strict();
function parseSource(schema, value) {
    const parsed = schema.safeParse(value);
    if (parsed.success)
        return parsed.data;
    if (parsed.error.issues.some(issue => issue.path.some(part => ['runtimeDslVersion', 'payloadVersion', 'dslVersion'].includes(String(part)))))
        throw new OpenmaicError('unsupported-version');
    throw new OpenmaicError(parsed.error.issues.some(issue => issue.code === 'too_big') ? 'read-limit' : 'incomplete-read');
}
const digest = (value) => createHash('sha256').update(canonical(value)).digest('hex');
const part = (value) => encodeURIComponent(sourceId.parse(value));
/**
 * Return stable Student entity identity for one source question or response.
 * @param kind - Academic entity identity to derive.
 * @param tuple - Full opaque original binding, attempt, scene and question tuple.
 * @returns Filename-safe identity; records and grading do not change response identity.
 */
export function openmaicEntityId(kind, tuple) { return `maic-${kind}-${digest(tuple).slice(0, 32)}`; }
/** Source reader reauthorizes every read; protected captures authenticate content without persisting grades. */
export class OpenmaicFeedback {
    connection;
    captures;
    owns;
    constructor(connection, captures, owns) {
        this.connection = connection;
        this.captures = captures;
        this.owns = owns;
    }
    key(owner) { return digest([owner.base, owner.classroomId, owner.learnerKey]); }
    async authorize(owner, signal) {
        const identity = await this.connection.identity(signal);
        if (!owner.learnerId || !owner.termId || !owner.blockId || identity.baseUrl !== owner.base || identity.learnerKey !== owner.learnerKey || !await this.owns(owner, owner.classroomId, signal))
            throw new OpenmaicError('identity-changed');
        const actual = z.object({ learnerKey: sourceId }).parse(await this.connection.read('/api/persistence/learner-key', signal));
        if (actual.learnerKey !== owner.learnerKey)
            throw new OpenmaicError('identity-changed');
    }
    async manifest(stage, signal) {
        try {
            return manifestSchema.parse(await this.connection.request(`/api/stages/${part(stage)}/manifest`, {}, signal));
        }
        catch (error) {
            if (error instanceof OpenmaicError && ['not-found', 'permission-denied'].includes(error.code))
                return undefined;
            throw error;
        }
    }
    async runtime(owner, signal) {
        const sessions = parseSource(z.array(sessionSchema).max(100), await this.connection.read(`/api/persistence/runtime/stages/${part(owner.classroomId)}/learners/${part(owner.learnerKey)}/sessions`, signal));
        if (new Set(sessions.map(item => item.id)).size !== sessions.length || sessions.some(item => item.stageId !== owner.classroomId || item.learnerKey !== owner.learnerKey))
            throw new OpenmaicError('identity-changed');
        let bytes = Buffer.byteLength(JSON.stringify(sessions));
        const attempts = [];
        for (const listed of sessions.filter(item => item.kind === 'quizAttempt')) {
            const session = parseSource(sessionSchema, await this.connection.read(`/api/persistence/runtime/sessions/${part(listed.id)}`, signal));
            if (session.id !== listed.id || session.stageId !== owner.classroomId || session.learnerKey !== owner.learnerKey || session.kind !== 'quizAttempt')
                throw new OpenmaicError('identity-changed');
            const records = parseSource(z.array(recordSchema).max(2000), await this.connection.read(`/api/persistence/runtime/sessions/${part(session.id)}/records`, signal));
            bytes += Buffer.byteLength(JSON.stringify(records));
            if (bytes > 8_388_608)
                throw new OpenmaicError('read-limit');
            records.sort((a, b) => a.seq - b.seq);
            if (records.some((record, index) => record.seq !== index || record.sessionId !== session.id) || new Set(records.map(item => item.id)).size !== records.length || canonical(session) !== canonical(listed))
                throw new OpenmaicError('incomplete-read');
            attempts.push({ id: session.id, records });
        }
        const final = parseSource(z.array(sessionSchema).max(100), await this.connection.read(`/api/persistence/runtime/stages/${part(owner.classroomId)}/learners/${part(owner.learnerKey)}/sessions`, signal));
        if (canonical([...sessions].sort((a, b) => a.id.localeCompare(b.id))) !== canonical(final.sort((a, b) => a.id.localeCompare(b.id))))
            throw new OpenmaicError('incomplete-read');
        return attempts.sort((left, right) => left.id.localeCompare(right.id));
    }
    contentCache = new Map();
    /** Read a stable classroom document for content review without changing learning records.
     * @param owner - Original authorized classroom.
     * @param signal - Cancels both revision reads and the bounded document fetch.
     * @returns Original scenes and their complete content fingerprint.
     */
    async content(owner, signal) {
        return boundedOpenmaicOperation(signal, this.connection.operationTimeoutMs, async (signal) => {
            signal.throwIfAborted();
            await this.authorize(owner, signal);
            const cacheKey = `${owner.base}\0${owner.learnerKey}\0${owner.learnerId}\0${owner.termId}\0${owner.blockId}\0${owner.classroomId}`;
            const cached = this.contentCache.get(cacheKey);
            if (cached && Date.now() - cached.at < 30_000) {
                this.contentCache.delete(cacheKey);
                this.contentCache.set(cacheKey, cached);
                return cached.value;
            }
            const before = await this.manifest(owner.classroomId, signal);
            const document = parseSource(documentSchema, await this.connection.read(`/api/persistence/documents/${part(owner.classroomId)}`, signal));
            const after = await this.manifest(owner.classroomId, signal);
            if (canonical(before) !== canonical(after))
                throw new OpenmaicError('service-unavailable');
            if (document.stage.id !== owner.classroomId || document.scenes.some(scene => scene.stageId !== owner.classroomId) || new Set(document.scenes.map(scene => scene.id)).size !== document.scenes.length)
                throw new OpenmaicError('invalid-response');
            const value = { contentHash: digest(document), scenes: document.scenes };
            this.contentCache.delete(cacheKey);
            this.contentCache.set(cacheKey, { at: Date.now(), value });
            if (this.contentCache.size > 8) {
                const oldest = this.contentCache.keys().next().value;
                if (oldest !== undefined)
                    this.contentCache.delete(oldest);
            }
            return value;
        });
    }
    /**
     * Capture the original generated classroom before playback; an existing partition keeps its owner and capture.
     * @param owner - Independently validated original lesson and Student ownership.
     * @param target - Current capability/family/scope selected in formal learning files.
     * @param signal - Cancellation for source and protected capture admission.
     * @returns Exact source question snapshots and the binding for native agent authoring.
     */
    async prepare(owner, target, signal) {
        return boundedOpenmaicOperation(signal, this.connection.operationTimeoutMs, async (signal) => {
            await this.authorize(owner, signal);
            const key = this.key(owner);
            const existing = await this.captures.load(key);
            if (existing !== undefined)
                return this.preparation(this.capture(existing, owner), target);
            let questions = [];
            const binding = feedbackBindingSchema.parse({ ...target, learnerId: owner.learnerId, termId: owner.termId, blockId: owner.blockId, bindingId: `maic-binding-${key.slice(0, 32)}` });
            for (let retry = 0; retry < 3; retry++) {
                const before = await this.manifest(owner.classroomId, signal);
                const document = parseSource(documentSchema, await this.connection.read(`/api/persistence/documents/${part(owner.classroomId)}`, signal));
                const after = await this.manifest(owner.classroomId, signal);
                if (canonical(before) !== canonical(after)) {
                    if (retry === 2)
                        throw new OpenmaicError('service-unavailable');
                    continue;
                }
                if (document.stage.id !== owner.classroomId || document.scenes.some(scene => scene.stageId !== owner.classroomId) || new Set(document.scenes.map(scene => scene.id)).size !== document.scenes.length || before && canonical(before.scenes.map(scene => scene.id).sort()) !== canonical(document.scenes.map(scene => scene.id).sort()))
                    throw new OpenmaicError('invalid-response');
                questions = document.scenes.flatMap(scene => {
                    if (scene.type !== 'quiz')
                        return [];
                    const content = z.object({ type: z.literal('quiz'), questions: z.array(officialQuestionSchema).max(200) }).passthrough().parse(scene.content);
                    if (new Set(content.questions.map(question => question.id)).size !== content.questions.length)
                        throw new OpenmaicError('invalid-response');
                    const rev = before?.scenes.find(item => item.id === scene.id)?.rev;
                    return content.questions.map(question => openmaicQuestionSchema.parse({ bindingId: binding.bindingId, sceneId: scene.id, questionId: question.id, snapshot: question, snapshotHash: digest(question), revision: before && rev !== undefined ? { kind: 'manifest', stageRev: before.rev, sceneRev: rev } : { kind: 'unavailable' } }));
                });
                break;
            }
            if (questions.length > 200)
                throw new OpenmaicError('invalid-response');
            const attempts = await this.runtime(owner, signal);
            const capture = captureSchema.parse({ binding, stageId: owner.classroomId, base: owner.base, learnerKey: owner.learnerKey, questions, heads: attempts.map(attempt => ({ attemptId: attempt.id, seq: attempt.records.at(-1)?.seq ?? -1 })) });
            await this.authorize(owner, signal);
            return this.preparation(this.capture(await this.captures.claim(key, capture), owner), target);
        });
    }
    capture(raw, owner) {
        const capture = captureSchema.parse(raw);
        if (capture.base !== owner.base || capture.stageId !== owner.classroomId || capture.learnerKey !== owner.learnerKey || capture.binding.learnerId !== owner.learnerId || capture.binding.termId !== owner.termId || capture.binding.blockId !== owner.blockId)
            throw new OpenmaicError('identity-changed');
        return capture;
    }
    preparation(capture, target) {
        if (canonical({ goalId: capture.binding.goalId, familyId: capture.binding.familyId, scope: capture.binding.scope }) !== canonical(target))
            throw new OpenmaicError('identity-changed');
        return { binding: capture.binding, questions: capture.questions };
    }
    /**
     * Recheck original source authorization after downstream file reads.
     * @param owner - Original source partition and Student owner.
     * @param binding - Saved binding checked against protected capture metadata.
     * @param signal - Caller cancellation.
     * @param revision - Original read fingerprint; a changed source requires another complete file/source read.
     * @returns Whether source content still matches the independently observed cut.
     */
    async verify(owner, binding, signal, revision) {
        return boundedOpenmaicOperation(signal, this.connection.operationTimeoutMs, async (signal) => {
            await this.authorize(owner, signal);
            if (canonical(this.capture(await this.captures.load(this.key(owner)), owner).binding) !== canonical(binding))
                throw new OpenmaicError('identity-changed');
            return revision === undefined || digest([await this.manifest(owner.classroomId, signal), await this.runtime(owner, signal)]) === revision;
        });
    }
    /**
     * Reread exact original partition/attempts and compare current revisions with its protected capture.
     * @param owner - Original authorized classroom ownership.
     * @param binding - Agent-authored declaration checked against the protected original binding.
     * @param signal - Cancellation for complete independent source reads.
     * @returns Source responses and grades with explicit historical/revision uncertainty; performs no academic writes.
     */
    async read(owner, binding, signal) {
        return boundedOpenmaicOperation(signal, this.connection.operationTimeoutMs, async (signal) => {
            await this.authorize(owner, signal);
            const capture = this.capture(await this.captures.load(this.key(owner)), owner);
            if (canonical(capture.binding) !== canonical(binding))
                throw new OpenmaicError('identity-changed');
            const before = await this.manifest(owner.classroomId, signal);
            const attempts = await this.runtime(owner, signal);
            const after = await this.manifest(owner.classroomId, signal);
            if (canonical(before) !== canonical(after))
                throw new OpenmaicError('incomplete-read');
            const observations = [];
            const pending = new Map();
            let drafts = 0;
            for (const attempt of attempts) {
                const grouped = new Map();
                const latest = new Map();
                for (const record of attempt.records) {
                    const payload = payloadSchema.parse(record.payload);
                    if (payload.phase === 'draft') {
                        drafts++;
                        continue;
                    }
                    if (!record.sceneId)
                        throw new OpenmaicError('invalid-response');
                    if (payload.results && (new Set(payload.results.map(item => item.questionId)).size !== payload.results.length || payload.results.some(item => !Object.hasOwn(payload.answers, item.questionId))))
                        throw new OpenmaicError('invalid-response');
                    for (const [questionId, answer] of Object.entries(payload.answers)) {
                        const tuple = canonical([record.sceneId, questionId]);
                        let key = payload.phase === 'submitted' ? canonical([record.sceneId, questionId, record.id]) : latest.get(tuple) ?? canonical([record.sceneId, questionId, record.id]);
                        if (payload.phase === 'reviewed') {
                            const matches = [...grouped].filter(([, row]) => row.submission && row.submission.sceneId === record.sceneId && row.questionId === questionId && canonical(row.answer) === canonical(answer));
                            if (matches.length === 1)
                                key = matches[0][0];
                            else if (matches.length > 1) {
                                pending.set(canonical([record.sessionId, record.id]), { binding, record, reason: 'ambiguous-session' });
                                continue;
                            }
                        }
                        const row = grouped.get(key) ?? { questionId, conflict: false, history: [], records: [] };
                        row.records.push(record);
                        if (payload.phase === 'submitted') {
                            row.submission = record;
                            row.answer = answer;
                            latest.set(tuple, key);
                        }
                        if (payload.phase === 'reviewed') {
                            if (row.answer !== undefined && canonical(row.answer) !== canonical(answer))
                                row.conflict = true;
                            row.review = record;
                            row.result = payload.results?.find(item => item.questionId === questionId) ?? null;
                            row.history.push({ recordId: record.id, seq: record.seq, createdAt: record.createdAt, result: row.result });
                            if (row.answer === undefined)
                                row.answer = answer;
                        }
                        grouped.set(key, row);
                    }
                }
                for (const [tuple, row] of grouped) {
                    const [sceneId, questionId] = z.tuple([z.string(), z.string(), z.string()]).parse(JSON.parse(tuple));
                    const snapshot = capture.questions.find(item => item.sceneId === sceneId && item.questionId === questionId);
                    const association = row.conflict ? 'conflicting-submissions' : !row.submission || row.history.some(review => review.seq <= row.submission.seq) ? 'missing-submission' : undefined;
                    if (association) {
                        for (const record of row.records)
                            pending.set(canonical([record.sessionId, record.id]), { binding, record, reason: association });
                        continue;
                    }
                    const original = row.submission;
                    const question = snapshot ?? openmaicQuestionSchema.parse({ bindingId: binding.bindingId, sceneId, questionId, snapshot: null, snapshotHash: digest(null), revision: { kind: 'unavailable' } });
                    const revision = question.revision;
                    const known = !!row.submission && !!snapshot && !row.conflict && original.seq > (capture.heads.find(head => head.attemptId === attempt.id)?.seq ?? -1) && revision.kind === 'manifest' && before?.rev === revision.stageRev && before.scenes.find(scene => scene.id === sceneId)?.rev === revision.sceneRev && canonical(before) === canonical(after);
                    if (!known)
                        for (const record of row.records)
                            pending.set(canonical([record.sessionId, record.id]), { binding, record, reason: 'unresolved-question' });
                    const official = row.review ? { recordId: row.review.id, seq: row.review.seq, createdAt: row.review.createdAt, result: row.result ?? null } : undefined;
                    const grade = official?.result ? { result: official.result.status, grading: 'aligned' } : { result: 'unassessed', grading: 'pending' };
                    observations.push({ binding, questionId: openmaicEntityId('q', [binding.bindingId, sceneId, questionId]), responseId: openmaicEntityId('r', [binding.bindingId, attempt.id, sceneId, questionId, original.id]), question,
                        source: { kind: 'openmaic', bindingId: binding.bindingId, attemptId: attempt.id, sceneId, questionId, submission: { id: original.id, seq: original.seq, createdAt: original.createdAt }, submittedAnswer: row.answer }, ...(official ? { official, officialHistory: row.history } : {}),
                        sourceStatus: known ? 'known' : 'unknown', ...(!known ? { reason: row.conflict ? 'Attempt contains conflicting submitted answers.' : !row.submission ? 'Original submitted record is unavailable.' : 'Original question capture or content revision is unresolved.' } : {}), result: known ? grade.result : 'unassessed', grading: known ? grade.grading : 'pending' });
                }
            }
            for (const observation of observations)
                if (observations.some(other => other.source.attemptId !== observation.source.attemptId && other.source.sceneId === observation.source.sceneId && other.source.questionId === observation.source.questionId && other.official))
                    observation.answerExposure = 'possible';
            await this.authorize(owner, signal);
            if (observations.length > 500 || pending.size > 2000)
                throw new OpenmaicError('read-limit');
            return { sessions: attempts, revision: digest([after, attempts]), observations, pending: [...pending.values()], drafts, omitted: 0, checkpoint: { bindingId: binding.bindingId, attempts: attempts.map(attempt => ({ attemptId: attempt.id, seq: attempt.records.at(-1)?.seq ?? -1 })).sort((a, b) => a.attemptId.localeCompare(b.attemptId)) } };
        });
    }
}
//# sourceMappingURL=feedback.js.map