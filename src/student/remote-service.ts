import { tutoringAnswerSchema, tutoringAnswerContent, type TutoringAnswer } from './tutoring/answer.ts'
import { tutoringSelectionSchema, type TutoringAudioSelection, type TutoringSelection } from './tutoring/schema.ts'
import { tutoringMaterial } from './tutoring/material.ts'
import { isStudentTaskSession } from './task-session.ts'
import { transcriptCommandSchema, type TranscriptCommand, type AudioTranscript } from './knowledge/transcript.ts'
import { lessonSchema, interactiveLessonsView } from './openmaic.ts'
import { admitCourse, courseOperation, type CourseCommand } from './records/courses.ts'
import { canonical } from './learning/shared.ts'
import { panelIntentSchema, panelDisplay, type PanelIntent } from './panel-intent.ts'
import type { StudentPanelRequest, StudentPanelReply } from './types.ts'
import type { MistakeCommand, MistakeReply } from './mistakes/schema.ts'
import type { TextbookCommand, TextbookReply } from './textbooks/schema.ts'
import type { TextbookDevice, TextbookPairing } from './textbooks/service.ts'
import { readKnowledge, selectedGenerationScope } from './knowledge/read.ts'
import type { KnowledgeRequest, KnowledgeReply } from './knowledge/schema.ts'
import { audioUploadSchema, type AudioUpload, type LessonAudio } from './knowledge/audio-schema.ts'
import { selectedKnowledgeLesson } from './knowledge/read.ts'
import type { StudyFiles } from './files/read.ts'
import type {} from '@deepseek-ai/dsh-session-persistence'
/** Student Remote methods retain native Session authorization and shared official-file ownership. */
import { createHash } from 'node:crypto'
import { setTimeout } from 'node:timers/promises'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import { z as jsonSchema } from 'zod'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type {} from '@deepseek-ai/dsh-attachment'
import { Remote, RemoteError, TypertRemoteService, principalOf, type Principal } from '@deepseek-ai/dsh-typert-protocol'
import type {} from '@deepseek-ai/dsh-typert-registry'
import type {} from '@deepseek-ai/dsh-api-gateway'
import type {} from '@deepseek-ai/dsh-api-remote-access'
import { termSettingsSchema } from './files/schema.ts'
import { type LearningContent } from './openmaic.ts'
import { applicationStudyFiles } from './files/application.ts'
import type { StudentTransportConfig, StudentQueryRequest, StudentQueryResult, StudentWatchFrame, StudentSessionId } from './types.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    /** Authenticated panel input; source metadata is intent, not verified learning evidence. */
    'student-panel': { kind: 'user'; rpcId: string; principal?: Principal; studentRequestHash: string; studentIntent?: PanelIntent; studentAudio?: TutoringAudioSelection }
  }
}

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Student queries and explicit manual saves scoped to registered main Session identities. */
    student: StudentRemote
  }
}
declare module '@deepseek-ai/dsh-typert-protocol' {
  interface RemoteErrorDetailsMap {
    /** Student queries and saves require an existing registered main Agent. */
    'student/main-session-required': Record<string, never>
  }
}
/** Host owner for the generated student Remote namespace. */
export class StudentRemote extends TypertRemoteService {
  private readonly panelIntents = new WeakMap<Agent, Map<string, { hash: string; pending: Promise<StudentPanelReply> }>>()
  static inject = ['typert', 'sessionQuery', 'agents', 'remoteAccess', 'studentTextbooks', 'studentMistakes', 'sessions', 'fs']
  static Config: z<StudentTransportConfig> = z.object({ refreshIntervalMs: z.number().step(1).min(1).max(2_147_483_647).default(3000), maxWireBytes: z.number().step(1).min(1024).default(1_048_576) })
  /**
   * @param ctx - Host services containing authorized native Agent lookups.
   * @param config - validated refresh interval and complete wire-response limit.
   */
  constructor(ctx: Context, private readonly config: StudentTransportConfig) { super(ctx, 'student') }

  /** Read a library in an authorized main Session's workspace, including a cold Session.
   * @param sessionId - Native Session whose header owns the workspace.
   * @param request - Catalog or exact page/image identity.
   * @param signal - Cancels bounded filesystem reads.
   * @returns Navigation metadata or one source, without tutor activation.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async knowledge(sessionId: StudentSessionId, request: KnowledgeRequest, signal: AbortSignal): Promise<KnowledgeReply> {
    signal.throwIfAborted()
    const live = this.ctx.sessions.get(sessionId)?.header
    const header = live ?? (await this.ctx.get('sessionPersistence')?.stat(sessionId))?.header
    if (!header?.cwd || header.parentSession || header.origin === 'subagent') throw new RemoteError('student/main-session-required', '请选择一个学习工作区', {})
    const fs = this.ctx.fs, cwd = header.cwd
    const root = await fs.resolve(cwd, { signal })
    const target = async (path: string, signal: AbortSignal) => {
      const resolved = await fs.resolve(path, { cwd, signal })
      if (!fs.contains(root, resolved)) throw new RemoteError('gateway/bad-request', '课本文件必须位于所选工作区', {})
      return resolved
    }
    const files: StudyFiles = {
      async stat(path, signal) { const resolved = await target(path, signal); const info = await fs.stat(resolved, signal); return info ? { ...info, targetKey: resolved.targetKey } : undefined },
      async list(path, signal) { const resolved = await target(path, signal); return await fs.stat(resolved, signal) ? (await fs.listDir(resolved, signal)).map(({ name, type }) => ({ name, type })) : [] },
      async read(path, signal, limit) { return fs.readBytes(await target(path, signal), signal, limit) },
    }
    const records = this.ctx.get('studentRecords')?.current(cwd)
    if (request.kind === 'audio') {
      const recording = records?.audio.list(request.bookId).find(item => item.id === request.audioId && item.sha256 === request.sha256)
      if (!records || !recording) throw new RemoteError('gateway/bad-request', '音频已移除，请刷新知识库', {})
      return { kind: 'audio', data: records.audio.bytes(recording).toString('base64'), mediaType: recording.mediaType }
    }
    const value = await readKnowledge(cwd, records?.files(files) ?? files, request, signal)
    if (value.kind === 'catalog') for (const book of value.books) { book.courses = records?.chapterCourses(book.book.id) ?? []; book.audio = records?.audio.list(book.book.id) ?? [] }
    return value.kind === 'image' ? value : this.wire(value)
  }

  /** Apply a textbook command within the authorized main Session's workspace.
   * @param sessionId - Authorized main Session.
   * @param request - Validated library operation and observed revisions.
   * @param signal - Cancellation while resolving the Session.
   * @returns Persisted library state after the operation.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbooks(sessionId: StudentSessionId, request: TextbookCommand, signal: AbortSignal): Promise<TextbookReply> {
    return this.ctx.studentTextbooks.command(await this.textbookAgent(sessionId, signal), request)
  }

  /** Issue a one-time phone pairing grant; this never reveals the DSH management credential.
   * @param sessionId - Authorized main Session.
   * @param signal - Cancellation while resolving the Session.
   * @returns Expiring grant with the HTTPS address and certificate pin.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookPair(sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing> {
    return this.ctx.studentTextbooks.pair(await this.textbookAgent(sessionId, signal))
  }

  /** List or revoke only the devices paired with this workspace.
   * @param sessionId - Authorized main Session.
   * @param revoke - Optional device identity whose grant should be removed.
   * @param signal - Cancellation while resolving the Session.
   * @returns Remaining devices without secret credentials.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookDevices(sessionId: StudentSessionId, revoke: string | undefined, signal: AbortSignal): Promise<TextbookDevice[]> {
    return this.ctx.studentTextbooks.devices(await this.textbookAgent(sessionId, signal), revoke)
  }

  /** Admit a browser-selected textbook image through the same durable phone upload owner.
   * @param sessionId - Authorized main Session.
   * @param request - Stable page identity, position and bounded base64 photo.
   * @param signal - Cancellation while resolving the Session.
   * @returns Saved page referencing the retained original.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookUpload(sessionId: StudentSessionId, request: { bookId: string; pageId: string; position: number; printedPage: string; requestId?: string; data: string }, signal: AbortSignal): Promise<TextbookReply> {
    const { data, ...metadata } = jsonSchema.object({ bookId: jsonSchema.string(), pageId: jsonSchema.string(), position: jsonSchema.number(), printedPage: jsonSchema.string(), requestId: jsonSchema.string().optional(), data: jsonSchema.string().min(1).max(27962028).regex(/^[A-Za-z0-9+/]*={0,2}$/u) }).strict().parse(request)
    return { page: await this.ctx.studentTextbooks.upload(await this.textbookAgent(sessionId, signal), metadata, Buffer.from(data, 'base64')) }
  }

  /** Save a teacher recording against the reviewed lesson shown in the library.
   * @param sessionId - Authorized main Session owning the textbook.
   * @param request - Original audio and the observed lesson identity.
   * @param signal - Cancels before committing the recording.
   * @returns Retained source metadata; duplicate originals reuse their identity.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookAudioUpload(sessionId: StudentSessionId, request: AudioUpload, signal: AbortSignal): Promise<LessonAudio> {
    const input = audioUploadSchema.parse(request), agent = await this.textbookAgent(sessionId, signal)
    const records = this.ctx.get('studentRecords')!, workspace = agent.session.header.cwd!
    return records.run(workspace, async () => {
      const store = records.ensure({ agent, signal }), catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal)
      if (catalog.kind !== 'catalog') throw new Error('Read the textbook catalog before importing audio.')
      const { lesson } = selectedKnowledgeLesson(catalog.books, input)
      signal.throwIfAborted()
      return store.audio.upload(input, lesson, signal)
    })
  }

  /** Remove a demonstration from the library while retaining sources of existing courses.
   * @param sessionId - Authorized main Session owning the textbook.
   * @param bookId - Owning textbook.
   * @param audioId - Recording association to remove.
   * @param signal - Cancels before the mutation.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookAudioRemove(sessionId: StudentSessionId, bookId: string, audioId: string, signal: AbortSignal): Promise<void> {
    const agent = await this.textbookAgent(sessionId, signal), records = this.ctx.get('studentRecords')!
    await records.run(agent.session.header.cwd!, async () => { signal.throwIfAborted(); records.ensure({ agent, signal }).audio.remove(bookId, audioId) })
  }

  /** Read a page-owned image for desktop proofreading without exposing arbitrary workspace paths.
   * @param sessionId - Authorized main Session.
   * @param bookId - Owning book identity.
   * @param pageId - Owning page identity.
   * @param kind - Original photo or cropped illustration.
   * @param index - Illustration index, ignored for originals.
   * @param candidate - Select the candidate's illustrations when true.
   * @param revision - Observed page revision, checked for illustrations.
   * @param signal - Cancellation while resolving the Session.
   * @returns Bounded base64 image and media type.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async textbookImage(sessionId: StudentSessionId, bookId: string, pageId: string, kind: 'original' | 'asset', index: number, candidate: boolean, revision: number, signal: AbortSignal): Promise<{ data: string; mediaType: string }> {
    const result = await this.ctx.studentTextbooks.file(await this.textbookAgent(sessionId, signal), bookId, pageId, kind, index, candidate, revision)
    return { data: result.bytes.toString('base64'), mediaType: result.mediaType }
  }

  /** Current mistake operations share the phone validation and storage owner.
   * @param sessionId - Authorized main Session.
   * @param request - Validated operation, including observed revision for mutations.
   * @param signal - Cancellation while resolving the Session.
   * @returns Current records and pagination cursors; stale mutations reject.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async mistakes(sessionId: StudentSessionId, request: MistakeCommand, signal: AbortSignal): Promise<MistakeReply> {
    return this.wire(await this.ctx.studentMistakes.command(await this.textbookAgent(sessionId, signal), request))
  }
  /** Explicitly grants textbook and mistake access to a newly paired phone.
   * @param sessionId - Authorized main Session.
   * @param signal - Cancellation while resolving the Session.
   * @returns Expiring single-use pairing credentials for this workspace.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async mistakePair(sessionId: StudentSessionId, signal: AbortSignal): Promise<TextbookPairing> {
    return this.ctx.studentTextbooks.pair(await this.textbookAgent(sessionId, signal), true)
  }
  /** Read only original images referenced by the chosen intake.
   * @param sessionId - Authorized main Session.
   * @param batchId - Owning intake identity.
   * @param pageId - Retained source page identity.
   * @param signal - Cancellation while resolving the Session.
   * @returns Bounded base64 original and media type; missing sources reject.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async mistakeImage(sessionId: StudentSessionId, batchId: string, pageId: string, signal: AbortSignal): Promise<{ data: string; mediaType: string }> {
    const result = this.ctx.studentMistakes.image(await this.textbookAgent(sessionId, signal), batchId, pageId)
    return { data: result.bytes.toString('base64'), mediaType: result.mediaType }
  }

  /** Read a bounded preview without transferring the full original.
   * @param sessionId - Authorized main Session.
   * @param batchId - Owning intake identity.
   * @param pageId - Retained source identity.
   * @param sha256 - Observed source digest; changes require a fresh record read.
   * @param signal - Cancellation while resolving the Session.
   * @returns Base64 WebP preview with normalized image orientation.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async mistakePreview(sessionId: StudentSessionId, batchId: string, pageId: string, sha256: string, signal: AbortSignal): Promise<{ data: string; mediaType: string }> {
    const bytes = await this.ctx.studentMistakes.preview(await this.textbookAgent(sessionId, signal), batchId, pageId, sha256)
    signal.throwIfAborted()
    return { data: bytes.toString('base64'), mediaType: 'image/webp' }
  }

  /**
   * Admit a compact panel intent as an ordinary native user message.
   * @param sessionId - Authorized main Session.
   * @param request - Stable request identity and bounded panel intent.
   * @param signal - Cancellation before admission.
   * @returns Admission only; the skill generates the admitted course.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async submitIntent(sessionId: StudentSessionId, request: StudentPanelRequest, signal: AbortSignal): Promise<StudentPanelReply> {
    signal.throwIfAborted()
    const intent = panelIntentSchema.parse(request.intent)
    if (intent.nativeSessionId !== sessionId || !/^[a-zA-Z0-9_-]{1,160}$/u.test(request.requestId) || Buffer.byteLength(JSON.stringify(intent)) > 16_384) throw new Error('Invalid Student panel request.')
    if (!this.ctx.agents.get(sessionId)) await this.ctx.typert.lookups.get('agent')?.resolve(sessionId)
    const agent = await this.mainAgent(sessionId, signal)
    const hash = createHash('sha256').update(canonical(intent)).digest('hex')
    return this.submitPanel(agent, request.requestId, hash, signal, async () => {
      const catalog = await this.knowledge(sessionId, { kind: 'catalog' }, signal)
      if (catalog.kind !== 'catalog') throw new Error('Read the current textbook catalog before starting a lesson.')
      const { book, lessons } = selectedGenerationScope(catalog.books, intent.generation)
      const accepted = await admitCourse({ agent, signal }, request.requestId, hash, intent.generation, catalog.books)
      const { target } = intent.generation
      const display = `${'unit' in target ? target.unit : lessons[0]!.title} · ${panelDisplay(intent)} · ${book.book.title} · openmaic_generate blockId=${accepted.id}`
      return [{ type: 'text', text: `${display}\n${intent.request}${intent.generation.requirement ? `\n用户要求：${intent.generation.requirement}` : ''}` }]
    }, { studentIntent: intent })
  }

  /** Start tutoring in the authorized conversation using the selected, verified material.
   * @param sessionId - Main Student session that receives the message.
   * @param selection - Confirmed source and the revision seen by the learner.
   * @param requestId - Stable identity reused after an uncertain admission.
   * @param signal - Cancels preparation before the message enters the conversation.
   * @returns Admission to the conversation. Tutoring proceeds in the normal Agent turn.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async startTutoring(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string, signal: AbortSignal): Promise<StudentPanelReply> {
    if (isStudentTaskSession(sessionId)) throw new RemoteError('student/main-session-required', '请选择主学习会话', {})
    const material = tutoringSelectionSchema.parse(selection)
    if (!/^[a-zA-Z0-9_-]{1,160}$/u.test(requestId)) throw new Error('Invalid Student tutoring request.')
    const agent = await this.textbookAgent(sessionId, signal)
    const hash = createHash('sha256').update(canonical(['tutoring', material])).digest('hex')
    return this.submitPanel(agent, requestId, hash, signal, async () => {
      const store = agent.ctx.get('studentRecords')!.current(agent.session.header.cwd!)
      const catalog = material.kind === 'mistake' ? undefined : await this.knowledge(sessionId, { kind: 'catalog' }, signal)
      const parts = await tutoringMaterial({ agent, signal }, store, this.ctx.attachments, material, catalog?.kind === 'catalog' ? catalog.books : [])
      signal.throwIfAborted()
      return this.ctx.attachments.admitPromptContent(parts)
    }, material.kind === 'audio' ? { studentAudio: material } : {})
  }

  /** Admit an actual practice answer to the same authorized conversation.
   * @param sessionId - Main learning session containing the source.
   * @param answer - Learner text and optional recording.
   * @param requestId - Stable identity reused for retries of this input.
   * @param signal - Cancels preparation before admission.
   * @returns Native admission; repeated requests do not create another answer.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async answerTutoring(sessionId: StudentSessionId, answer: TutoringAnswer, requestId: string, signal: AbortSignal): Promise<StudentPanelReply> {
    const input = tutoringAnswerSchema.parse(answer)
    if (!/^[a-zA-Z0-9_-]{1,160}$/u.test(requestId)) throw new Error('Invalid Student tutoring request.')
    const agent = await this.textbookAgent(sessionId, signal)
    const hash = createHash('sha256').update(canonical(['answer', input])).digest('hex')
    return this.submitPanel(agent, requestId, hash, signal, async () => {
      const store = agent.ctx.get('studentRecords')!.current(agent.session.header.cwd!)
      const parts = await tutoringAnswerContent(agent, store, this.ctx.attachments, input)
      signal.throwIfAborted()
      return this.ctx.attachments.admitPromptContent(parts)
    }, {})
  }

  private async submitPanel(
    agent: Agent,
    requestId: string,
    hash: string,
    signal: AbortSignal,
    prepare: () => Promise<Parameters<typeof createUserMessage>[0]['content']>,
    details: { studentIntent?: PanelIntent; studentAudio?: TutoringAudioSelection },
  ): Promise<StudentPanelReply> {
    const admitted = () => {
      const prior = agent.session.snapshotEvents().flatMap(event => event.type === 'agent/inbox/spliced' ? event.data.inserted : []).find(message => message.source.kind === 'user' && 'rpcId' in message.source && message.source.rpcId === requestId)
      if (!prior) return false
      if (!('studentRequestHash' in prior.source) || prior.source.studentRequestHash !== hash) throw new Error('Student request identity already belongs to a different input.')
      return true
    }
    if (admitted()) return { accepted: true }
    let requests = this.panelIntents.get(agent)
    if (!requests) { requests = new Map(); this.panelIntents.set(agent, requests) }
    const existing = requests.get(requestId)
    if (existing) { if (existing.hash !== hash) throw new Error('Student request identity already belongs to a different input.'); return existing.pending }
    const principal = principalOf(this.ctx.invocation)
    const pending = (async (): Promise<StudentPanelReply> => {
      const content = await prepare()
      signal.throwIfAborted()
      if (this.ctx.agents.get(agent.session.id) !== agent) throw new Error('The original session was closed during admission.')
      if (!admitted()) agent.followup(createUserMessage({ source: { kind: 'user', rpcId: requestId, studentRequestHash: hash, ...details, ...(principal ? { principal } : {}) }, content }))
      return { accepted: true }
    })()
    requests.set(requestId, { hash, pending })
    try { return await pending } finally { requests.delete(requestId) }
  }

  /**
   * Read a shared validated Student projection without activating an absent Agent.
   * @param sessionId - native Session identity resolved through the registered main Agent lookup.
   * @param request - shared projection selector; it never names a learning block as a Session.
   * @param signal - complete source and filesystem read cancellation.
   * @returns current projection, actual file versions, cut and explicit partial or unavailable status.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async query(sessionId: StudentSessionId, request: StudentQueryRequest, signal: AbortSignal): Promise<StudentQueryResult> {
    const agent = await this.mainAgent(sessionId, signal)
    this.wire(request)
    const { kind } = jsonSchema.object({ kind: jsonSchema.enum(['settings', 'learning-content']) }).strict().parse(request)
    const now = Date.now()
    let status: StudentQueryResult['status'] = 'valid'
    let data: StudentQueryResult['data'] = null
    const versions: StudentQueryResult['versions'] = []
    const issues: NonNullable<StudentQueryResult['issues']> = []
    if (kind === 'learning-content') {
      const store = agent.ctx.get('studentRecords')?.current(agent.session.header.cwd!)
      const lessons = (store?.interactiveCards() ?? []).map(row => lessonSchema.parse(JSON.parse(String(row.lesson))))
      const content: LearningContent = { learnerId: store?.courseOwner().learnerId ?? null, termId: store?.courseOwner().termId ?? 'default', catalog: interactiveLessonsView(undefined, lessons) }
      data = jsonSchema.json().parse(content)
    } else {
      const files = applicationStudyFiles({ agent, signal }), path = '.study/settings.json'
      const before = await files.stat(path, signal)
      if (!before) status = 'missing'
      else {
        try {
          if (before.type !== 'file') throw new Error('Student profile must be a file.')
          const bytes = await files.read(path, signal, 1_048_576)
          const after = await files.stat(path, signal)
          if (after?.version !== before.version || after.targetKey !== before.targetKey) throw new Error('Student profile changed. Refresh and retry.')
          data = jsonSchema.json().parse(termSettingsSchema.parse(JSON.parse(Buffer.from(bytes).toString('utf8'))))
          versions.push({ path, targetKey: before.targetKey, version: before.version })
        } catch (error) {
          if (signal.aborted) throw error
          status = 'invalid'
          issues.push({ path, field: '', rule: 'profile-read', correction: error instanceof Error ? error.message : 'Student profile could not be read.' })
        }
      }
    }
    const value = { status, data, versions, issues }
    const result: StudentQueryResult = { ...value, readAt: now, refreshAfter: now + this.config.refreshIntervalMs, token: createHash('sha256').update(JSON.stringify(value)).digest('hex') }
    signal.throwIfAborted()
    return this.wire(result)
  }
  /**
   * Follow current files and time thresholds; unchanged version/cut/projection tokens produce no frame.
   * @param sessionId - native Session identity; every read requires a registered main Agent.
   * @param request - shared bounded projection selector.
   * @param signal - cancellation stops reads and the owned refresh timer.
   * @returns an initial snapshot and later changes or recoverable read-failure frames.
   */
  @Remote({ mode: 'stream', resources: { session: sessionId => sessionId } })
  async *watch(sessionId: StudentSessionId, request: StudentQueryRequest, signal: AbortSignal): AsyncIterable<StudentWatchFrame> {
    let token: string | undefined
    while (!signal.aborted) {
      let delay = this.config.refreshIntervalMs
      try {
        const value = await this.query(sessionId, request, signal)
        if (value.token !== token) { yield this.wire({ kind: 'snapshot', value } as const); token = value.token }
        delay = Math.max(1, Math.min(delay, value.refreshAfter - Date.now()))
      } catch (error) {
        if (signal.aborted) return
        token = undefined
        yield this.wire({ kind: 'failure', ...(error instanceof RemoteError && error.code === 'student/main-session-required' ? { reason: 'main-session-required' as const } : {}), message: (error instanceof Error ? error.message : 'Student data could not be read.').slice(0, 200) } as const)
      }
      try { await setTimeout(delay, undefined, { signal }) }
      catch (error) { if (signal.aborted) return; throw error }
    }
  }

  /** Run a course operation within the authorized main Session; reads do not mutate storage.
   * @param sessionId - Authorized original main Session.
   * @param command - Validated business intent and saved identity.
   * @param signal - Cancellation before publication.
   * @returns Persisted operation result or read projection.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async course(sessionId: StudentSessionId, command: CourseCommand, signal: AbortSignal): Promise<import('./types.ts').StudentJsonValue> {
    return this.wire(await courseOperation({ agent: await this.mainAgent(sessionId, signal), signal }, command))
  }

  /** Read or review a transcript for one demonstration recording.
   * @param sessionId - Authorized main Session.
   * @param command - Recording identity and observed transcript revision.
   * @param signal - Cancellation signal.
   * @returns The latest transcript, or null when no draft exists.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async learningTranscript(sessionId: StudentSessionId, command: TranscriptCommand, signal: AbortSignal): Promise<AudioTranscript | null> {
    const request = transcriptCommandSchema.parse(command)
    const agent = await this.textbookAgent(sessionId, signal)
    const records = agent.ctx.get('studentRecords')!
    return records.run(agent.session.header.cwd!, async () => {
      signal.throwIfAborted()
      const store = request.action === 'read' ? records.current(agent.session.header.cwd!) : records.ensure({ agent, signal })
      const audio = store.audio.list(request.bookId).find(item => item.id === request.audioId && item.sha256 === request.sha256)
      if (!audio) throw new Error('音频已变更，请重新打开音频详情')
      store.audio.bytes(audio)
      return this.wire(request.action === 'read'
        ? store.audio.transcript(audio.id, audio.sha256) ?? null
        : store.audio.saveTranscript(request, audio.duration))
    })
  }

  private wire<T>(value: T): T {
    if (Buffer.byteLength(JSON.stringify(value)) > this.config.maxWireBytes) throw new RemoteError('gateway/bad-request', 'Student JSON exceeds the configured limit; request fewer fields or a smaller projection.', {})
    return value
  }

  private async textbookAgent(sessionId: StudentSessionId, signal: AbortSignal): Promise<Agent> {
    signal.throwIfAborted()
    if (!this.ctx.agents.get(sessionId)) {
      const header = this.ctx.sessions.get(sessionId)?.header ?? (await this.ctx.get('sessionPersistence')?.stat(sessionId))?.header
      if (!header?.cwd || header.parentSession || header.origin === 'subagent') throw new RemoteError('student/main-session-required', '请选择一个学习工作区', {})
      await this.ctx.typert.lookups.get('agent')?.resolve(sessionId)
    }
    return this.mainAgent(sessionId, signal)
  }

  private async mainAgent(sessionId: StudentSessionId, signal: AbortSignal): Promise<Agent> {
    signal.throwIfAborted()
    const agent = this.ctx.agents.get(sessionId)
    if (!agent || agent.session.id !== sessionId || agent.session.header.parentSession || agent.session.header.origin === 'subagent') throw new RemoteError('student/main-session-required', 'Open the Student workspace in a registered main Session.', {})
    return agent
  }
}
export default StudentRemote
