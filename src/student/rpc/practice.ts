/** Panel intent admission, tutoring, local practice, course operations, recent learning, and live query/watch RPC handlers. */
import { setTimeout } from 'node:timers/promises'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { z as jsonSchema } from 'zod'
import { speechConfig, speechLanguage } from '../knowledge/speech-config.ts'
import { mistakeSchema } from '../mistakes/schema.ts'
import type { RecentEntry } from '../tutoring/recent.ts'
import { listeningSource, recitationSource, tutoringAnswerContent, tutoringAnswerSchema, type TutoringAnswer } from '../tutoring/answer.ts'
import type { RecitationSegment } from '../tutoring/recitation.ts'
import { tutoringSelectionSchema, type TutoringSelection } from '../tutoring/schema.ts'
import { loadRecitationLessonPayload, tutoringMaterial } from '../tutoring/material.ts'
import { learningSessions } from '../learning-sessions.ts'
import { isStudentTaskSession } from '../task-session.ts'
import { interactiveLessonsView, lessonSchema, type LearningContent } from '../openmaic.ts'
import { admitCourse, courseOperation, type CourseCommand } from '../records/courses.ts'
import { canonical } from '../learning/shared.ts'
import { panelDisplay, panelIntentSchema } from '../panel-intent.ts'
import { resolveFeedbackScope } from '../profile/tool.ts'
import { practiceCommandSchema, type PracticeCommand, type PracticeReply } from '../practice/schema.ts'
import { prepareLocalPractice } from '../practice/prepare.ts'
import { resolvePracticeRecord } from '../practice/resolve.ts'
import { selectedGenerationScope, selectedKnowledgeLesson } from '../knowledge/read.ts'
import type { KnowledgeReply } from '../knowledge/schema.ts'
import { workspaceStudyFiles } from '../files/application.ts'
import { TextbookStore } from '../textbooks/store.ts'
import type { StudentJsonValue, StudentPanelReply, StudentPanelRequest, StudentQueryRequest, StudentQueryResult, StudentSessionId, StudentWatchFrame } from '../types.ts'
import { badRequest, sha256, type StudentRpcContext } from './context.ts'

const TUTORING_TITLE_PREFIXES: Partial<Record<TutoringSelection['kind'], string>> = {
  roleplay: '角色对话 · ',
  recitation: '朗读与背诵 · ',
  'math-example': '例题步步推 · ',
  'math-variant': '变式一练 · ',
  'lesson-explainer': '动画微课 · ',
  vocabulary: '生词复习 · ',
  'chinese-wordbook': '语文字词复习 · ',
  'math-notebook': '数学方法本复习 · ',
}

export async function handleSubmitIntent(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: StudentPanelRequest,
  signal: AbortSignal,
): Promise<StudentPanelReply> {
  signal.throwIfAborted()
  const intent = panelIntentSchema.parse(request.intent)
  if (intent.nativeSessionId !== sessionId || !/^[a-zA-Z0-9_-]{1,160}$/u.test(request.requestId) || Buffer.byteLength(JSON.stringify(intent)) > 16_384) throw new Error('Invalid Student panel request.')
  if (!rpc.ctx.agents.get(sessionId)) await rpc.ctx.typert.lookups.get('agent')?.resolve(sessionId)
  const agent = await rpc.mainAgent(sessionId, signal), hash = sha256(canonical(intent))
  return rpc.submitPanel(agent, request.requestId, hash, signal, async () => {
    const catalog = await rpc.readCatalog(sessionId, signal, 'Read the current textbook catalog before starting a lesson.', false)
    const { book, lessons } = selectedGenerationScope(catalog.books, intent.generation)
    const accepted = await admitCourse({ agent, signal }, request.requestId, hash, intent.generation, catalog.books)
    const { target } = intent.generation
    const display = `${'unit' in target ? target.unit : lessons[0]!.title} · ${panelDisplay(intent)} · ${book.book.title} · openmaic_generate blockId=${accepted.id}`
    return [{ type: 'text', text: `${display}\n${intent.request}${intent.generation.requirement ? `\n用户要求：${intent.generation.requirement}` : ''}` }]
  }, { studentIntent: intent })
}

export async function handleStartTutoring(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  selection: TutoringSelection,
  requestId: string,
  signal: AbortSignal,
): Promise<StudentPanelReply> {
  if (isStudentTaskSession(sessionId)) throw new RemoteError('student/main-session-required', '请选择主学习会话', {})
  const material = tutoringSelectionSchema.parse(selection)
  if (!/^[a-zA-Z0-9_-]{1,160}$/u.test(requestId)) throw new Error('Invalid Student tutoring request.')
  const agent = await rpc.textbookAgent(sessionId, signal)
  const hash = sha256(canonical(['tutoring', material]))
  const store = agent.ctx.get('studentRecords')!.current(agent.session.header.cwd!)
  let preloadedCatalog: Extract<KnowledgeReply, { kind: 'catalog' }> | undefined
  let recitationPayload: { bookId: string; lessonId: string; indexSha256: string; contentSha256: string; title: string; subject: 'chinese' | 'english'; segments: RecitationSegment[] } | undefined
  const title = material.kind === 'mistake' ? mistakeSchema.parse(store.mistakes.row('question/' + material.mistakeId)?.value).stem.slice(0, 160)
    : material.kind === 'mistakes' ? '错题专项 · ' + material.questions.length
    : await rpc.knowledge(sessionId, { kind: 'catalog' }, signal).then(async catalog => {
      if (catalog.kind !== 'catalog') return ''
      preloadedCatalog = catalog
      if (material.kind === 'recitation') {
        const { lessonTitle, ...payload } = await loadRecitationLessonPayload({ agent, signal }, store, material, catalog.books, badRequest)
        recitationPayload = payload
        return '朗读与背诵 · ' + lessonTitle
      }
      const allowSupplemental = ['audio', 'vocabulary', 'chinese-wordbook', 'math-notebook'].includes(material.kind)
      const { book, lesson } = selectedKnowledgeLesson(catalog.books, material, { allowSupplemental })
      if (material.kind === 'writing') return (book.subject === 'english' ? '英语写句仿写 · ' : '写话伴学 · ') + lesson.title
      return (TUTORING_TITLE_PREFIXES[material.kind] ?? '') + lesson.title
    })
  return rpc.submitPanel(agent, requestId, hash, signal, async () => {
    const catalog = material.kind === 'mistake' ? undefined : preloadedCatalog ?? await rpc.knowledge(sessionId, { kind: 'catalog' }, signal)
    const parts = await tutoringMaterial({ agent, signal }, store, rpc.ctx.attachments, material, catalog?.kind === 'catalog' ? catalog.books : [])
    if (material.kind === 'mistake' || material.kind === 'mistakes' || material.kind === 'passage' && material.practice) {
      const profile = rpc.ctx.get('studentProfile')
      if (!profile) throw new Error('学习档案尚未就绪，请稍后重试')
      parts.push({ type: 'text', text: await profile.practiceContext(sessionId, material, signal) })
    }
    signal.throwIfAborted()
    return rpc.ctx.attachments.admitPromptContent(parts)
  }, { studentLearning: { title, selection: material, material: { title: title.slice(0, 160), owner: store.courseOwner(), selection: material } }, ...(material.kind === 'audio' ? { studentAudio: material } : {}), ...(recitationPayload ? { studentRecitation: recitationPayload } : {}) })
}

export async function handleCheckReading(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  answer: TutoringAnswer,
  signal: AbortSignal,
): Promise<{ reference: string; text: string }> {
  const input = tutoringAnswerSchema.parse(answer), agent = await rpc.textbookAgent(sessionId, signal)
  if ((input.source.kind !== 'listening' && input.source.kind !== 'recitation') || !input.recording) throw new Error('请先选择已核对的句子并录制跟读')
  const source = input.source, store = rpc.ctx.studentRecords.current(agent.session.header.cwd!)
  const speech = rpc.config.speech ?? speechConfig({})
  let reference: string, language: string, verifyUnchanged: () => void
  if (source.kind === 'recitation') {
    const { recitation, segment } = recitationSource(agent, source)
    reference = segment.text; language = recitation.subject === 'english' ? 'en' : 'zh'
    verifyUnchanged = () => { if (recitationSource(agent, source).segment.text !== reference) throw new Error('朗读分句已更新，请重新开始') }
  } else {
    const { audio, segment } = listeningSource(agent, store, source)
    if (!segment) throw new Error('请先核对逐句文本并选择一句')
    const book = await new TextbookStore(agent.session.header.cwd!, store.files(workspaceStudyFiles({ agent, signal }))).book(audio.bookId).catch(() => undefined)
    reference = segment.text; language = speechLanguage(speech, book?.subject)
    verifyUnchanged = () => { if (listeningSource(agent, store, source).segment?.text !== reference) throw new Error('分句已更新，请重新加载听读材料') }
  }
  const text = await rpc.runReadingCheck(agent, input.recording, language, signal)
  verifyUnchanged()
  return { reference, text }
}

export async function handleAnswerTutoring(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  answer: TutoringAnswer,
  requestId: string,
  signal: AbortSignal,
): Promise<StudentPanelReply> {
  const input = tutoringAnswerSchema.parse(answer)
  if (!/^[a-zA-Z0-9_-]{1,160}$/u.test(requestId)) throw new Error('Invalid Student tutoring request.')
  const agent = await rpc.textbookAgent(sessionId, signal), hash = sha256(canonical(['answer', input]))
  let material = rpc.ctx.studentRecent.materialFor(agent.session, input.source)
  if (!material && (input.source.kind === 'listening' || input.source.kind === 'recitation')) {
    const store = agent.ctx.get('studentRecords')!.current(agent.session.header.cwd!)
    const origin = rpc.findInboxMessage(agent, input.source.requestId)
    const learning = origin && 'studentLearning' in origin.source ? origin.source.studentLearning : undefined
    if (learning?.material) material = learning.material
    else if (input.source.kind === 'listening') {
      const audioSel = tutoringSelectionSchema.safeParse(origin && 'studentAudio' in origin.source ? origin.source.studentAudio : undefined).data
      if (audioSel?.kind === 'audio') {
        const title = learning?.title || store.audio.list(audioSel.bookId).find(item => item.id === audioSel.audioId)?.title
        material = { owner: store.courseOwner(), ...(title ? { title: title.slice(0, 160) } : {}), selection: audioSel }
      }
    } else {
      const rec = origin && 'studentRecitation' in origin.source ? origin.source.studentRecitation : undefined
      if (rec) material = { owner: store.courseOwner(), title: (learning?.title ?? rec.title).slice(0, 160), selection: { kind: 'recitation', bookId: rec.bookId, lessonId: rec.lessonId, indexSha256: rec.indexSha256 } }
    }
  }
  const studentAttempt = { question: '', answer: input.answer || (input.workImage ? '[演算过程图]' : ''), recording: !!input.recording, ...(input.targetId ? { targetId: input.targetId } : {}), ...(material ? { material } : {}) }
  return rpc.submitPanel(agent, requestId, hash, signal, async () => {
    if (input.source.kind === 'turn' && !material) throw new Error('找不到该轮提问的学习材料，请重新打开练习')
    if (input.targetId) {
      const selection = material?.selection
      const allowed = selection?.kind === 'mistakes' ? selection.questions.some(item => item.mistakeId === input.targetId)
        : selection && 'entryIds' in selection && selection.entryIds.includes(input.targetId)
      if (!allowed) throw new Error('作答目标不在本次练习中，请核对题目后重试')
    }
    const store = agent.ctx.get('studentRecords')!.current(agent.session.header.cwd!)
    const { question, parts } = await tutoringAnswerContent(agent, store, rpc.ctx.attachments, input)
    studentAttempt.question = question
    if (material) {
      const catalog = await rpc.knowledge(sessionId, { kind: 'catalog' }, signal).catch(() => undefined)
      const scope = resolveFeedbackScope(store, JSON.stringify(store.courseOwner()), material.selection, catalog?.kind === 'catalog' ? catalog.books : [], input.targetId)
      const scopeHint = JSON.stringify({
        attemptId: requestId, audioOnly: Boolean(input.recording && !input.answer.trim()),
        ...(scope.submittedTargetId ? { submittedTargetId: scope.submittedTargetId } : {}),
        ...(scope.concepts.length ? { concepts: scope.concepts } : {}),
        ...(scope.targets.length ? { targets: scope.targets } : {}),
      })
      parts.push({ type: 'text', text: '\n\n本次作答身份：' + requestId + '。反馈后直接单次调用 study_learning_feedback 写入判断（无需先检查）；不能把提示后的作答记为独立完成。允许记录范围：' + scopeHint })
    }
    signal.throwIfAborted()
    return rpc.ctx.attachments.admitPromptContent(parts)
  }, { studentAttempt })
}

export async function handlePractice(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: PracticeCommand,
  signal: AbortSignal,
): Promise<PracticeReply> {
  if (isStudentTaskSession(sessionId)) throw new RemoteError('student/main-session-required', '请选择主学习会话', {})
  const command = practiceCommandSchema.parse(request)
  const agent = await rpc.textbookAgent(sessionId, signal)
  const records = rpc.ctx.studentRecords!, workspace = agent.session.header.cwd!, store = records.current(workspace)
  if (command.action === 'prepare') {
    const catalog = command.selection.kind === 'mistake' ? undefined : await rpc.knowledge(sessionId, { kind: 'catalog' }, signal)
    const prepared = await prepareLocalPractice({ agent, signal }, store, command.selection, catalog?.kind === 'catalog' ? catalog.books : [])
    return prepared.kind === 'audio' ? { kind: 'prepared', prepared } : rpc.wire({ kind: 'prepared', prepared } as const)
  }
  if (command.action === 'record') {
    const prior = await records.run(workspace, async () => {
      signal.throwIfAborted()
      const ensured = records.ensure({ agent, signal })
      return ensured.practice.retry(JSON.stringify(ensured.courseOwner()), sessionId, command.input)
    })
    if (prior) return rpc.wire({ kind: 'recorded', ...prior })
    const source = command.input.source
    const packMaterial = source.kind === 'pack' || source.kind === 'lab3d' ? rpc.ctx.studentRecent.materialFor(agent.session, { kind: 'aid', callId: source.callId }) : undefined
    const selection = source.kind === 'pack' || source.kind === 'lab3d' ? packMaterial?.selection : source.selection
    const catalog = !selection || selection.kind === 'mistake' ? undefined : await rpc.knowledge(sessionId, { kind: 'catalog' }, signal)
    const books = catalog?.kind === 'catalog' ? catalog.books : []
    return rpc.wire(await records.run(workspace, async () => {
      signal.throwIfAborted()
      const ensured = records.ensure({ agent, signal }), ownerKey = JSON.stringify(ensured.courseOwner())
      const retry = ensured.practice.retry(ownerKey, sessionId, command.input)
      if (retry) return { kind: 'recorded' as const, ...retry }
      const resolved = await resolvePracticeRecord(agent, ensured, workspace, books, rpc.variantPrefetcher, command.input, signal, packMaterial)
      signal.throwIfAborted()
      return { kind: 'recorded' as const, ...ensured.practice.record(ownerKey, sessionId, resolved, Date.now()) }
    }))
  }
  if (command.action === 'check-reading') {
    const catalog = await rpc.knowledge(sessionId, { kind: 'catalog' }, signal)
    const prepared = await prepareLocalPractice({ agent, signal }, store, command.selection, catalog.kind === 'catalog' ? catalog.books : [])
    let reference = '', lang = 'zh'
    if (prepared.kind === 'recitation' && prepared.recitation) {
      if (command.contentSha256 && command.contentSha256 !== prepared.recitation.contentSha256) throw new Error('朗读背诵材料已更新，请重新打开')
      lang = prepared.recitation.subject === 'english' ? 'en' : 'zh'
      const seg = command.segmentId === '__whole__' ? { text: prepared.recitation.segments.map(item => item.text).join('\n') } : prepared.recitation.segments.find(item => item.id === command.segmentId)
      if (!seg) throw new Error('找不到对应的朗读分句，请重新选择')
      reference = seg.text
    } else if (prepared.kind === 'audio' && prepared.audio) {
      const transcript = prepared.audio.transcript
      const seg = transcript?.state === 'reviewed' ? transcript.segments.find(item => item.id === command.segmentId) : undefined
      if (!seg || (command.transcriptRevision !== undefined && transcript?.revision !== command.transcriptRevision)) throw new Error('分句已更新，请重新加载听读材料')
      reference = seg.text
      lang = speechLanguage(rpc.config.speech ?? speechConfig({}), prepared.subject)
    } else throw new Error('请先选择已核对的听读或背诵句子')
    return { kind: 'reading', reference, text: await rpc.runReadingCheck(agent, command.recording, lang, signal) }
  }
  // prefetch-variant
  const row = store.mistakes.row('question/' + command.mistakeId)
  if (!row || row.revision !== command.revision) throw badRequest('错题已更新，请刷新后重试')
  const mistake = mistakeSchema.parse(row.value)
  if (!mistake.confirmed) throw badRequest('请先核对原题再生成变式题')
  const rawSubject = store.mistakes.batch(mistake.batchId).subject
  const subject: 'chinese' | 'math' | 'english' | 'other' = rawSubject === 'chinese' || rawSubject === 'math' || rawSubject === 'english' ? rawSubject : 'other'
  const learnerGrade = store.learningProfile.read(JSON.stringify(store.courseOwner())).fields.grade || undefined
  const result = await rpc.trackJob(rpc.variantPrefetcher.getOrGenerate(rpc.ctx, agent, {
    workspace, mistake, revision: row.revision, subject,
    ...(learnerGrade ? { learnerGrade } : {}), timeoutMs: rpc.assistanceTimeoutMs,
  }, AbortSignal.any([signal, rpc.shutdown.signal])))
  return rpc.wire({ kind: 'variant', ...result } as const)
}

export async function handleQuery(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: StudentQueryRequest,
  signal: AbortSignal,
): Promise<StudentQueryResult> {
  const agent = await rpc.mainAgent(sessionId, signal)
  rpc.wire(request)
  jsonSchema.object({ kind: jsonSchema.literal('learning-content') }).strict().parse(request)
  const now = Date.now()
  const store = agent.ctx.get('studentRecords')?.current(agent.session.header.cwd!)
  const lessons = (store?.interactiveCards() ?? []).map(row => lessonSchema.parse(JSON.parse(String(row.lesson))))
  const owner = store?.courseOwner()
  const configured = store && owner ? store.learningProfile.hasProfile(JSON.stringify(owner)) : false
  const content: LearningContent = { learnerId: owner?.learnerId ?? null, termId: owner?.termId ?? 'default', catalog: interactiveLessonsView(undefined, lessons) }
  const value: { status: 'valid'; data: StudentJsonValue } | { status: 'missing'; data: null } = configured || lessons.length > 0
    ? { status: 'valid', data: jsonSchema.json().parse(content) }
    : { status: 'missing', data: null }
  const result: StudentQueryResult = { ...value, readAt: now, refreshAfter: now + rpc.config.refreshIntervalMs, token: sha256(JSON.stringify(value)) }
  signal.throwIfAborted()
  return rpc.wire(result)
}

export async function* handleWatch(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  request: StudentQueryRequest,
  signal: AbortSignal,
): AsyncIterable<StudentWatchFrame> {
  let token: string | undefined
  let lastDbToken: string | undefined
  while (!signal.aborted) {
    let delay = rpc.config.refreshIntervalMs
    try {
      const agent = await rpc.mainAgent(sessionId, signal)
      const store = agent.ctx.get('studentRecords')?.current(agent.session.header.cwd!)
      const dbToken = store?.changeToken()
      if (token && dbToken && dbToken === lastDbToken) {
        // Skip full query + schema parse when SQLite has had zero commits since the last snapshot.
      } else {
        const value = await handleQuery(rpc, sessionId, request, signal)
        lastDbToken = dbToken
        if (value.token !== token) { yield rpc.wire({ kind: 'snapshot', value } as const); token = value.token }
        delay = Math.max(1, Math.min(delay, value.refreshAfter - Date.now()))
      }
    } catch (error) {
      if (signal.aborted) return
      token = undefined
      lastDbToken = undefined
      yield rpc.wire({ kind: 'failure', ...(error instanceof RemoteError && error.code === 'student/main-session-required' ? { reason: 'main-session-required' as const } : {}), message: (error instanceof Error ? error.message : 'Student data could not be read.').slice(0, 200) } as const)
    }
    try { await setTimeout(delay, undefined, { signal }) }
    catch (error) { if (signal.aborted) return; throw error }
  }
}

export async function handleCourse(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  command: CourseCommand,
  signal: AbortSignal,
): Promise<StudentJsonValue> {
  return rpc.wire(await courseOperation({ agent: await rpc.mainAgent(sessionId, signal), signal }, command))
}

export async function handleTutoringReceipt(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  requestId: string,
  signal: AbortSignal,
): Promise<boolean> {
  const agent = await rpc.textbookAgent(sessionId, signal)
  return rpc.ctx.studentRecent.accepted(agent.session, jsonSchema.string().min(1).max(160).parse(requestId))
}

export async function handleRecentLearning(
  rpc: StudentRpcContext,
  sessionId: StudentSessionId,
  signal: AbortSignal,
): Promise<{ rows: (RecentEntry & { sessionId: StudentSessionId })[]; partial: boolean }> {
  const agent = await rpc.textbookAgent(sessionId, signal), rows: (RecentEntry & { sessionId: StudentSessionId })[] = []
  let partial = false
  const sessions = await learningSessions(rpc.ctx, agent.session.header.cwd!, signal)
  for (const { header } of sessions.slice(0, 40)) {
    signal.throwIfAborted()
    let observation
    try {
      observation = await rpc.ctx.sessionQuery.observeSession(header.id, { signal })
      const entries = rpc.ctx.studentRecent.entriesFromEvents(observation.events)
      if (entries.length) rows.push(...entries.map(row => ({ ...row, sessionId: header.id })))
    } catch (error) { signal.throwIfAborted(); partial = true; rpc.ctx.logger.warn('Student recent session could not be read: %s', error) }
    finally { observation?.[Symbol.dispose]() }
  }
  return rpc.wire({ rows: rows.filter(row => rpc.ctx.remoteAccess.allows({ kind: 'session', id: row.sessionId })).sort((a, b) => b.at - a.at).slice(0, 20), partial: partial || sessions.length > 40 })
}
