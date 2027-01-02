/** Shared host RPC runtime context, session authorization, wire bounds, and panel admission helpers. */
import { createHash } from 'node:crypto'
import type { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type { z as Zod } from 'zod'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-attachment'
import type {} from '@deepseek-ai/dsh-session-persistence'
import { credentialRef } from '@deepseek-ai/dsh-credentials'
import { RemoteError, principalOf } from '@deepseek-ai/dsh-typert-protocol'
import type {} from '@deepseek-ai/dsh-typert-registry'
import type {} from '@deepseek-ai/dsh-api-gateway'
import type {} from '@deepseek-ai/dsh-api-remote-access'
import type { attemptMaterialSchema } from '../profile/schema.ts'
import { speechConfig } from '../knowledge/speech-config.ts'
import type { TtsReply, TtsRequest } from '../tts/config.ts'
import { synthesizeCompanionSpeech } from '../tts/service.ts'
import { readingText } from '../tutoring/reading.ts'
import type { StoredMistakeDiagnosisJob } from '../mistakes/diagnosis.ts'
import type { TutoringAnswer } from '../tutoring/answer.ts'
import type { RecitationSegment } from '../tutoring/recitation.ts'
import type { TutoringAudioSelection, TutoringSelection } from '../tutoring/schema.ts'
import { resolveCredentialString } from '../shared-io.ts'
import type { AudioTranscript } from '../knowledge/transcript.ts'
import type { PanelIntent } from '../panel-intent.ts'
import { PracticeVariantPrefetcher } from '../practice/prefetch.ts'
import type { KnowledgeBook, KnowledgeReply, KnowledgeRequest } from '../knowledge/schema.ts'
import type { StudentJsonValue, StudentPanelReply, StudentSessionId, StudentTransportConfig } from '../types.ts'

export const sha256 = (value: string | Uint8Array): string => createHash('sha256').update(value).digest('hex')

export const badRequest = (message: string): RemoteError => new RemoteError('gateway/bad-request', message, {})

export const isCurrentBook = (
  book: KnowledgeBook | undefined,
  subject?: string,
): book is KnowledgeBook & { index: NonNullable<KnowledgeBook['index']> } =>
  !!book?.index && book.indexState === 'current' && book.book.enabled !== false && (!subject || book.book.subject === subject)

export type ActiveDiagnosis = StoredMistakeDiagnosisJob & {
  workspace: string
  owner: string
  stopRequested: boolean
}

export type StudentRecordsEnv = {
  agent: Agent
  records: NonNullable<Context['studentRecords']>
  workspace: string
  store: ReturnType<NonNullable<Context['studentRecords']>['ensure']>
  owner: { learnerId: string; termId: string }
  ownerKey: string
}

export type PanelSubmitDetails = {
  studentIntent?: PanelIntent
  studentAudio?: TutoringAudioSelection
  studentRecitation?: { bookId: string; lessonId: string; indexSha256: string; contentSha256: string; title: string; subject?: 'chinese' | 'english'; segments: RecitationSegment[] }
  studentLearning?: { title: string; selection: TutoringSelection; material?: Zod.infer<typeof attemptMaterialSchema> }
  studentAttempt?: { question: string; answer: string; recording: boolean; targetId?: string; material?: Zod.infer<typeof attemptMaterialSchema> }
}

export type KnowledgeReader = (
  sessionId: StudentSessionId,
  request: KnowledgeRequest,
  signal: AbortSignal,
) => Promise<KnowledgeReply>

export function storedDiagnosisJob(job: ActiveDiagnosis): StoredMistakeDiagnosisJob {
  return { snapshot: job.snapshot, mistakeIds: job.mistakeIds, chunks: job.chunks, nextChunk: job.nextChunk }
}

/** Long-lived per-service state shared across all invocation-scoped RPC calls. */
export class StudentRpcState {
  readonly panelIntents = new WeakMap<Agent, Map<string, { hash: string; pending: Promise<StudentPanelReply> }>>()
  readonly assistance = new Map<string, { hash: string; task: Promise<AudioTranscript> }>()
  readonly shutdown = new AbortController()
  readonly jobs = new Set<Promise<unknown>>()
  readonly diagnosisJobs = new Map<string, ActiveDiagnosis>()
  readonly variantPrefetcher = new PracticeVariantPrefetcher()

  constructor(readonly config: StudentTransportConfig) {}

  async dispose(ctx: Context): Promise<void> {
    this.shutdown.abort()
    await Promise.allSettled([...this.jobs])
    await this.variantPrefetcher.dispose()
    for (const job of this.diagnosisJobs.values()) {
      if (job.snapshot.status === 'running' || job.snapshot.status === 'stopping') {
        job.snapshot = { ...job.snapshot, status: 'interrupted', error: 'Student 已停止，可从未完成批次继续归因。' }
        ctx.studentRecords?.current(job.workspace).saveDiagnosis(job.owner, storedDiagnosisJob(job))
      }
    }
  }
}

/** Per-invocation RPC context preserving Cordis invocation scoping (`this.ctx`) and virtual `knowledge` dispatch. */
export class StudentRpcContext {
  constructor(
    readonly ctx: Context,
    readonly state: StudentRpcState,
    readonly knowledge: KnowledgeReader,
  ) {}

  get config(): StudentTransportConfig { return this.state.config }
  get shutdown(): AbortController { return this.state.shutdown }
  get panelIntents() { return this.state.panelIntents }
  get assistance() { return this.state.assistance }
  get diagnosisJobs() { return this.state.diagnosisJobs }
  get variantPrefetcher() { return this.state.variantPrefetcher }
  get assistanceTimeoutMs(): number { return this.state.config.assistanceTimeoutMs ?? 1_800_000 }

  async readCatalog(
    sessionId: StudentSessionId,
    signal: AbortSignal,
    message = '请先读取教材目录',
    asRemoteError = true,
  ): Promise<Extract<KnowledgeReply, { kind: 'catalog' }>> {
    const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal)
    if (catalog.kind !== 'catalog') throw asRemoteError ? badRequest(message) : new Error(message)
    return catalog
  }

  async trackJob<T>(work: Promise<T>): Promise<T> {
    this.state.jobs.add(work)
    try { return await work } finally { this.state.jobs.delete(work) }
  }

  async resolveMainSessionHeader(sessionId: StudentSessionId, message: string, requireCwd = true) {
    const header = this.ctx.sessions.get(sessionId)?.header ?? (await this.ctx.get('sessionPersistence')?.stat(sessionId))?.header
    if (!header || (requireCwd && !header.cwd) || header.parentSession || header.origin === 'subagent') {
      throw new RemoteError('student/main-session-required', message, {})
    }
    return header
  }

  async mainAgent(sessionId: StudentSessionId, signal: AbortSignal): Promise<Agent> {
    signal.throwIfAborted()
    const agent = this.ctx.agents.get(sessionId)
    if (!agent || agent.session.id !== sessionId || agent.session.header.parentSession || agent.session.header.origin === 'subagent') {
      throw new RemoteError('student/main-session-required', 'Open the Student workspace in a registered main Session.', {})
    }
    return agent
  }

  async textbookAgent(sessionId: StudentSessionId, signal: AbortSignal): Promise<Agent> {
    signal.throwIfAborted()
    if (!this.ctx.agents.get(sessionId)) {
      await this.resolveMainSessionHeader(sessionId, '请选择一个学习工作区')
      await this.ctx.typert.lookups.get('agent')?.resolve(sessionId)
    }
    return this.mainAgent(sessionId, signal)
  }

  async withRecords<T>(
    sessionId: StudentSessionId,
    signal: AbortSignal,
    fn: (env: StudentRecordsEnv) => Promise<T> | T,
  ): Promise<T> {
    const agent = await this.textbookAgent(sessionId, signal)
    const records = this.ctx.studentRecords!, workspace = agent.session.header.cwd!
    return records.run(workspace, async () => {
      signal.throwIfAborted()
      const store = records.ensure({ agent, signal }), owner = store.courseOwner()
      return fn({ agent, records, workspace, store, owner, ownerKey: JSON.stringify(owner) })
    })
  }

  async runReadingCheck(
    agent: Agent,
    recording: NonNullable<TutoringAnswer['recording']>,
    language: string,
    signal: AbortSignal,
  ): Promise<string> {
    const speech = this.config.speech ?? speechConfig({})
    const lifetime = AbortSignal.any([signal, this.shutdown.signal, AbortSignal.timeout(this.assistanceTimeoutMs)])
    const text = await this.trackJob(readingText(this.ctx, agent, recording, { ...speech, language }, lifetime))
    lifetime.throwIfAborted()
    return text
  }

  synthesizeSpeechInternal(request: TtsRequest, signal: AbortSignal): Promise<TtsReply> {
    const liveConfig = this.ctx.get('studentTts')?.config
    return synthesizeCompanionSpeech({
      ...(liveConfig ? { config: liveConfig } : {}),
      request,
      signal,
      ffmpegPath: this.config.speech?.ffmpegPath ?? 'ffmpeg',
      resolveApiKey: async ref => resolveCredentialString(await this.ctx.credentials.resolve(credentialRef(ref))) ?? '',
    })
  }

  findInboxMessage(agent: Agent, rpcId: string) {
    return agent.session.snapshotEvents()
      .flatMap(event => event.type === 'agent/inbox/spliced' ? event.data.inserted : [])
      .find(item => item.source.kind === 'user' && 'rpcId' in item.source && item.source.rpcId === rpcId)
  }

  async submitPanel(
    agent: Agent,
    requestId: string,
    hash: string,
    signal: AbortSignal,
    prepare: () => Promise<Parameters<typeof createUserMessage>[0]['content']>,
    details: PanelSubmitDetails,
  ): Promise<StudentPanelReply> {
    const admitted = () => {
      const prior = this.findInboxMessage(agent, requestId)
      if (!prior) return false
      if (!('studentRequestHash' in prior.source) || prior.source.studentRequestHash !== hash) {
        throw new Error('Student request identity already belongs to a different input.')
      }
      return true
    }
    if (admitted()) return { accepted: true }
    let requests = this.panelIntents.get(agent)
    if (!requests) { requests = new Map(); this.panelIntents.set(agent, requests) }
    const existing = requests.get(requestId)
    if (existing) {
      if (existing.hash !== hash) throw new Error('Student request identity already belongs to a different input.')
      return existing.pending
    }
    const principal = principalOf(this.ctx.invocation)
    const pending = (async (): Promise<StudentPanelReply> => {
      const content = await prepare()
      signal.throwIfAborted()
      if (this.ctx.agents.get(agent.session.id) !== agent) throw new Error('The original session was closed during admission.')
      if (!admitted()) {
        agent.followup(createUserMessage({
          source: { kind: 'user', rpcId: requestId, studentRequestHash: hash, ...details, ...(principal ? { principal } : {}) },
          content,
        }))
      }
      return { accepted: true }
    })()
    requests.set(requestId, { hash, pending })
    try { return await pending } finally { requests.delete(requestId) }
  }

  wire<T>(value: T): T {
    if (Buffer.byteLength(JSON.stringify(value)) > this.config.maxWireBytes) {
      throw badRequest('Student JSON exceeds the configured limit; request fewer fields or a smaller projection.')
    }
    return value
  }

  wireJson(value: object): StudentJsonValue {
    return JSON.parse(JSON.stringify(this.wire(value)))
  }
}
