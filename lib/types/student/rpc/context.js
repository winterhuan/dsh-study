/** Shared host RPC runtime context, session authorization, wire bounds, and panel admission helpers. */
import { createHash } from 'node:crypto';
import { createUserMessage } from '@deepseek-ai/dsh-llm';
import { credentialRef } from '@deepseek-ai/dsh-credentials';
import { RemoteError, principalOf } from '@deepseek-ai/dsh-typert-protocol';
import { speechConfig } from "../knowledge/speech-config.js";
import { synthesizeCompanionSpeech } from "../tts/service.js";
import { readingText } from "../tutoring/reading.js";
import { resolveCredentialString } from "../shared-io.js";
import { PracticeVariantPrefetcher } from "../practice/prefetch.js";
export const sha256 = (value) => createHash('sha256').update(value).digest('hex');
export const badRequest = (message) => new RemoteError('gateway/bad-request', message, {});
export const isCurrentBook = (book, subject) => !!book?.index && book.indexState === 'current' && book.book.enabled !== false && (!subject || book.book.subject === subject);
export function storedDiagnosisJob(job) {
    return { snapshot: job.snapshot, mistakeIds: job.mistakeIds, chunks: job.chunks, nextChunk: job.nextChunk };
}
/** Long-lived per-service state shared across all invocation-scoped RPC calls. */
export class StudentRpcState {
    config;
    panelIntents = new WeakMap();
    assistance = new Map();
    shutdown = new AbortController();
    jobs = new Set();
    diagnosisJobs = new Map();
    variantPrefetcher = new PracticeVariantPrefetcher();
    constructor(config) {
        this.config = config;
    }
    async dispose(ctx) {
        this.shutdown.abort();
        await Promise.allSettled([...this.jobs]);
        await this.variantPrefetcher.dispose();
        for (const job of this.diagnosisJobs.values()) {
            if (job.snapshot.status === 'running' || job.snapshot.status === 'stopping') {
                job.snapshot = { ...job.snapshot, status: 'interrupted', error: 'Student 已停止，可从未完成批次继续归因。' };
                ctx.studentRecords?.current(job.workspace).saveDiagnosis(job.owner, storedDiagnosisJob(job));
            }
        }
    }
}
/** Per-invocation RPC context preserving Cordis invocation scoping (`this.ctx`) and virtual `knowledge` dispatch. */
export class StudentRpcContext {
    ctx;
    state;
    knowledge;
    constructor(ctx, state, knowledge) {
        this.ctx = ctx;
        this.state = state;
        this.knowledge = knowledge;
    }
    get config() { return this.state.config; }
    get shutdown() { return this.state.shutdown; }
    get panelIntents() { return this.state.panelIntents; }
    get assistance() { return this.state.assistance; }
    get diagnosisJobs() { return this.state.diagnosisJobs; }
    get variantPrefetcher() { return this.state.variantPrefetcher; }
    get assistanceTimeoutMs() { return this.state.config.assistanceTimeoutMs ?? 1_800_000; }
    async readCatalog(sessionId, signal, message = '请先读取教材目录', asRemoteError = true) {
        const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal);
        if (catalog.kind !== 'catalog')
            throw asRemoteError ? badRequest(message) : new Error(message);
        return catalog;
    }
    async trackJob(work) {
        this.state.jobs.add(work);
        try {
            return await work;
        }
        finally {
            this.state.jobs.delete(work);
        }
    }
    async resolveMainSessionHeader(sessionId, message, requireCwd = true) {
        const header = this.ctx.sessions.get(sessionId)?.header ?? (await this.ctx.get('sessionPersistence')?.stat(sessionId))?.header;
        if (!header || (requireCwd && !header.cwd) || header.parentSession || header.origin === 'subagent') {
            throw new RemoteError('student/main-session-required', message, {});
        }
        return header;
    }
    async mainAgent(sessionId, signal) {
        signal.throwIfAborted();
        const agent = this.ctx.agents.get(sessionId);
        if (!agent || agent.session.id !== sessionId || agent.session.header.parentSession || agent.session.header.origin === 'subagent') {
            throw new RemoteError('student/main-session-required', 'Open the Student workspace in a registered main Session.', {});
        }
        return agent;
    }
    async textbookAgent(sessionId, signal) {
        signal.throwIfAborted();
        if (!this.ctx.agents.get(sessionId)) {
            await this.resolveMainSessionHeader(sessionId, '请选择一个学习工作区');
            await this.ctx.typert.lookups.get('agent')?.resolve(sessionId);
        }
        return this.mainAgent(sessionId, signal);
    }
    async withRecords(sessionId, signal, fn) {
        const agent = await this.textbookAgent(sessionId, signal);
        const records = this.ctx.studentRecords, workspace = agent.session.header.cwd;
        return records.run(workspace, async () => {
            signal.throwIfAborted();
            const store = records.ensure({ agent, signal }), owner = store.courseOwner();
            return fn({ agent, records, workspace, store, owner, ownerKey: JSON.stringify(owner) });
        });
    }
    async runReadingCheck(agent, recording, language, signal) {
        const speech = this.config.speech ?? speechConfig({});
        const lifetime = AbortSignal.any([signal, this.shutdown.signal, AbortSignal.timeout(this.assistanceTimeoutMs)]);
        const text = await this.trackJob(readingText(this.ctx, agent, recording, { ...speech, language }, lifetime));
        lifetime.throwIfAborted();
        return text;
    }
    synthesizeSpeechInternal(request, signal) {
        const liveConfig = this.ctx.get('studentTts')?.config;
        return synthesizeCompanionSpeech({
            ...(liveConfig ? { config: liveConfig } : {}),
            request,
            signal,
            ffmpegPath: this.config.speech?.ffmpegPath ?? 'ffmpeg',
            resolveApiKey: async (ref) => resolveCredentialString(await this.ctx.credentials.resolve(credentialRef(ref))) ?? '',
        });
    }
    findInboxMessage(agent, rpcId) {
        return agent.session.snapshotEvents()
            .flatMap(event => event.type === 'agent/inbox/spliced' ? event.data.inserted : [])
            .find(item => item.source.kind === 'user' && 'rpcId' in item.source && item.source.rpcId === rpcId);
    }
    async submitPanel(agent, requestId, hash, signal, prepare, details) {
        const admitted = () => {
            const prior = this.findInboxMessage(agent, requestId);
            if (!prior)
                return false;
            if (!('studentRequestHash' in prior.source) || prior.source.studentRequestHash !== hash) {
                throw new Error('Student request identity already belongs to a different input.');
            }
            return true;
        };
        if (admitted())
            return { accepted: true };
        let requests = this.panelIntents.get(agent);
        if (!requests) {
            requests = new Map();
            this.panelIntents.set(agent, requests);
        }
        const existing = requests.get(requestId);
        if (existing) {
            if (existing.hash !== hash)
                throw new Error('Student request identity already belongs to a different input.');
            return existing.pending;
        }
        const principal = principalOf(this.ctx.invocation);
        const pending = (async () => {
            const content = await prepare();
            signal.throwIfAborted();
            if (this.ctx.agents.get(agent.session.id) !== agent)
                throw new Error('The original session was closed during admission.');
            if (!admitted()) {
                agent.followup(createUserMessage({
                    source: { kind: 'user', rpcId: requestId, studentRequestHash: hash, ...details, ...(principal ? { principal } : {}) },
                    content,
                }));
            }
            return { accepted: true };
        })();
        requests.set(requestId, { hash, pending });
        try {
            return await pending;
        }
        finally {
            requests.delete(requestId);
        }
    }
    wire(value) {
        if (Buffer.byteLength(JSON.stringify(value)) > this.config.maxWireBytes) {
            throw badRequest('Student JSON exceeds the configured limit; request fewer fields or a smaller projection.');
        }
        return value;
    }
    wireJson(value) {
        return JSON.parse(JSON.stringify(this.wire(value)));
    }
}
//# sourceMappingURL=context.js.map