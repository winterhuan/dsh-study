import { openClassroom } from './classroom.ts'
import { lazy, Suspense, useEffect, type ReactNode } from 'react'
import { unwrapRemote } from './client-utils.tsx'
import type { MistakeActions } from './mistakes-view.tsx'
import { NS as mistakeNS, zh as mistakeZh, en as mistakeEn } from './mistakes-copy.ts'
import { registerModeTab } from './mode.ts'
import { registerOpenmaicSettings } from './openmaic-settings.tsx'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-api-workspace-controller/client'
import type {} from '@deepseek-ai/dsh-api-session-controller/client'
import type {} from '@deepseek-ai/dsh-client-ui-session/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-sidebar/client'
import type {} from '@deepseek-ai/dsh-client-ui-workspace/client'
import type {} from '@deepseek-ai/dsh-client-ui-conversation/client'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type { PropsLocale, PropsRuntime, PropsRenderSlots, InjectFace } from '@deepseek-ai/dsh-client-ui-slots'
import { IconChecklistOutlineRegular, IconPlayOutlineRegular, IconLayersOutlineRegular, Toast } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { brandString } from '@deepseek-ai/dsh-brand'
import { NS, zh, en } from './locales.ts'
import type { TextbookActions } from './textbooks-view.tsx'
import { LearningSidebar, KnowledgeHome } from './learning-content.tsx'
import type { AudioActions } from './knowledge/audio.tsx'
import { NS as knowledgeNS, zh as knowledgeZh, en as knowledgeEn } from './knowledge/copy.ts'
import { registerTeachingAids } from './teaching-aids.tsx'
import { registerTutoringAudio } from './tutoring-audio.tsx'
import { registerTutoringRecitation } from './tutoring-recitation.tsx'
import { mountStudentResource } from './resource.ts'
import { markAudioAutoOpen } from './auto-open.ts'
import { requestKnowledgeLesson, requestKnowledgeSection } from './knowledge-intent.ts'
import { requestWorkbenchPractice, requestWorkbenchRoute } from './workbench-intent.ts'
import { supportsLocalPractice } from '../practice/eligibility.ts'
import type { PracticeActions } from './practice-runner.tsx'
import { CompanionOverlay } from './companion/CompanionOverlay.tsx'
import type { VocabularyActions } from './vocabulary-actions.ts'
import type { ChineseWordbookActions } from './chinese-wordbook-actions.ts'
import type { MathNotebookActions } from './math-notebook-actions.ts'
import type { StudentSessionId } from '../types.ts'
import type { KnowledgeGeneration } from '../knowledge/schema.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'
import { knowledgeGenerationPrompt } from './prompts.ts'
import { isStudentTaskSession } from '../task-session.ts'
import type { ExamActions } from './exams-view.tsx'
import { examCommandResultSchema } from '../exams/schema.ts'
import { mistakeReplySchema } from '../mistakes/schema.ts'
import { EXAM_NS, examEn, examZh } from './exams-copy.ts'
import type { ReadingActions } from './reading-library.tsx'
import { READING_NS, readingEn, readingZh } from './reading-copy.ts'

function lazySlot<P extends object>(load: () => Promise<{ default: (props: P) => ReactNode }>) {
  const Target = lazy(load)
  return function LazySlot(props: P) { return <Suspense fallback={null}><Target {...props} /></Suspense> }
}

const ExamsPanel = lazySlot(async () => ({ default: (await import('./exams-view.tsx')).ExamsPage }))
const MistakePanel = lazySlot(async () => ({ default: (await import('./mistakes-view.tsx')).MistakePanel }))
const KnowledgeShelf = lazySlot(async () => ({ default: (await import('./knowledge/library.tsx')).KnowledgeShelf }))
const TextbookLibrary = lazySlot(async () => ({ default: (await import('./textbooks-view.tsx')).TextbookLibrary }))
const ReadingLibraryPanel = lazySlot(async () => ({ default: (await import('./reading-library.tsx')).ReadingLibrary }))

export const name = 'student'
export const inject = ['slots', 'sessions', 'workspaces', 'uiSession', 'uiWorkspace', 'locale', 'sidebarRightTabs', 'sidebarRight', 'remote', 'resources', 'conversation', 'layout']
const knowledgePanel = 'student-knowledge' as MainPanelId
const examPanel = 'student-exams' as MainPanelId
const sig = () => new AbortController().signal
declare module '@deepseek-ai/dsh-api-session-controller/client' {
  interface SessionReferenceSourceMap { studentAssessmentDraft: unknown }
}
type ExamNavigation = { sequence: number; sessionId?: StudentSessionId; attemptId?: string; versionId?: string }
function studentCallbacks(
  scope: Context,
  notifyMistake: MistakeActions['notify'] = () => {},
  openExamAttempt: (session: StudentSessionId, attemptId: string) => void = () => {},
  openExamVersion: (session: StudentSessionId, versionId: string) => void = () => {},
) {
  const remote = scope.remote.student
  const prepareSession = async (id: string) => {
    const target = brandString<StudentSessionId>(id)
    if (scope.workspaces.list.getSnapshot().archivedSessionIds.includes(target)) await scope.uiWorkspace.unarchiveSession(target)
    await scope.sessions.refresh()
    return target
  }
  const openSession = async (id: string) => { scope.uiWorkspace.openSession(await prepareSession(id)) }
  const startTutoring = async (sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => {
    await unwrapRemote(remote.startTutoring(sessionId, selection, requestId, sig()))
    if (selection.kind === 'audio') markAudioAutoOpen(requestId)
    await openSession(sessionId)
  }
  const startLearning = async (sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => {
    if (supportsLocalPractice(selection)) {
      await openSession(sessionId)
      scope.sidebarRight.openTab('student')
      requestWorkbenchPractice(selection)
      return
    }
    await startTutoring(sessionId, selection, requestId)
  }
  const practice: PracticeActions = {
    async prepare(sessionId, selection, signal) {
      const value = await unwrapRemote(remote.practice(sessionId, { action: 'prepare', selection }, signal))
      if (value.kind !== 'prepared') throw new Error('无法准备练习材料')
      return value.prepared
    },
    async record(sessionId, input, signal) {
      const value = await unwrapRemote(remote.practice(sessionId, { action: 'record', input }, signal))
      if (value.kind !== 'recorded') throw new Error('无法保存练习记录')
      return { attempt: value.attempt, duplicated: value.duplicated }
    },
    async prefetchVariant(sessionId, mistakeId, revision, signal) {
      const value = await unwrapRemote(remote.practice(sessionId, { action: 'prefetch-variant', mistakeId, revision }, signal))
      return value.kind === 'variant' ? { variant: value.variant, cached: value.cached } : { variant: null, cached: false }
    },
    async checkReading(sessionId, req, signal) {
      const value = await unwrapRemote(remote.practice(sessionId, { action: 'check-reading', ...req }, signal))
      if (value.kind !== 'reading') throw new Error('语音核对失败')
      return { reference: value.reference, text: value.text }
    },
    loadMistakeImage: (sessionId, batchId, pageId, signal) => unwrapRemote(remote.mistakeImage(sessionId, batchId, pageId, signal)),
  }
  return {
    openSession,
    prepareSession,
    startTutoring,
    startLearning,
    practice,
    openKnowledgeLesson: (sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string) => { requestKnowledgeLesson(sessionId, bookId, lessonId, audioId); scope.layout.selectPanel(knowledgePanel) },
    vocabulary: { command: (sessionId, request) => unwrapRemote(remote.vocabulary(sessionId, request, sig())) } as VocabularyActions,
    chineseWordbook: { command: (sessionId, request) => unwrapRemote(remote.chineseWordbook(sessionId, request, sig())) } as ChineseWordbookActions,
    mathNotebook: { command: (sessionId, request) => unwrapRemote(remote.mathNotebook(sessionId, request, sig())) } as MathNotebookActions,
    openKnowledge: () => scope.layout.selectPanel(knowledgePanel),
    openExams: () => scope.layout.selectPanel(examPanel),
    draftTutoring: (sessionId: StudentSessionId, prompt: string) => {
      const binding = scope.sessions.binding(sessionId)
      if (!binding) throw new Error(scope.locale.bind(NS)('menuUnavailable'))
      const result = scope.conversation.input.requestDraftInitialization(binding, { prompt, whenDraftExists: 'append' })
      const input = scope.conversation.input.for(binding.ctx)
      if (result === 'blocked') input.notify('info', scope.locale.bind(NS)('tutorDraftBlocked'))
      input.focus()
    },
    mistakeActions: (sessionId: StudentSessionId): MistakeActions => ({
      openSession, notify: notifyMistake, openExamAttempt: attemptId => openExamAttempt(sessionId, attemptId),
      async createMistakeExam(request) {
        const value = await unwrapRemote(remote.createMistakeExam(sessionId, request, sig()))
        openExamVersion(sessionId, value.versionId)
        return value
      },
      async addMathPitfall(question, link) {
        const title = (question.note.trim() || question.stem.trim()).replace(/\s+/gu, ' ').slice(0, 72) || `错题 ${question.number}`
        await unwrapRemote(remote.mathNotebook(sessionId, {
          action: 'add',
          requestId: crypto.randomUUID(),
          title,
          category: 'pitfall',
          expression: [question.note.trim(), question.reference.trim() ? `参考答案：${question.reference.trim()}` : ''].filter(Boolean).join('\n').slice(0, 1000) || question.stem.trim().slice(0, 1000),
          example: question.stem.trim().slice(0, 1000),
          note: question.errorTags.length ? `错因标签：${question.errorTags.join('、')}` : '',
          source: { bookId: link.bookId, pageId: link.pageId, lessonId: link.lessonId!, contentSha256: link.contentSha256, ...(link.indexSha256 ? { indexSha256: link.indexSha256 } : {}) },
        }, sig()))
      },
      practiceGroup: (selection, requestId) => startLearning(sessionId, selection, requestId),
      suggest: (question, revision, signal) => unwrapRemote(remote.suggestMistakeLinks(sessionId, question, revision, signal)),
      diagnoseBatch: async (mistakeIds, signal) => {
        const job = await unwrapRemote(remote.diagnoseMistakes(sessionId, { action: 'start', mistakeIds }, signal))
        if (!job) throw new Error('错题归因任务未能启动')
        return job
      },
      diagnosisStatus: signal => unwrapRemote(remote.diagnoseMistakes(sessionId, { action: 'status' }, signal)),
      stopDiagnosis: () => unwrapRemote(remote.diagnoseMistakes(sessionId, { action: 'stop' }, sig())),
      practice: (id, revision, requestId) => startLearning(sessionId, { kind: 'mistake', mistakeId: id, revision }, requestId),
      explainMistake: (id, revision, requestId) => startLearning(sessionId, { kind: 'mistake', mistakeId: id, revision, explainMode: 'explainer' }, requestId),
      command: async request => { const result = await remote.mistakes(sessionId, request as import('../types.ts').StudentJsonValue, sig()); if (!result.ok) throw result.error; return mistakeReplySchema.parse(result.value) },
    }),
    textbookActions: (sessionId: StudentSessionId): TextbookActions => ({
      openSession,
      taskSessions: () => unwrapRemote(remote.textbookTaskSessions(sessionId, sig())),
      command: request => unwrapRemote(remote.textbooks(sessionId, request as import('../types.ts').StudentJsonValue, sig())),
      devices: revoke => unwrapRemote(remote.textbookDevices(sessionId, revoke, sig())),
      upload: request => unwrapRemote(remote.textbookUpload(sessionId, request, sig())),
      image: (bookId, pageId, kind, index, candidate, revision) => unwrapRemote(remote.textbookImage(sessionId, bookId, pageId, kind, index, candidate, revision, sig())),
    }),
    openLesson: (sessionId: StudentSessionId, lessonId: string) => openClassroom(() => unwrapRemote(scope.remote.studentOpenmaicPlayback.open(sessionId, lessonId, sig())), scope.locale.bind(NS)),
  }
}
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'student.knowledge.mistakes': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; active: boolean; openMistakeId?:string; mistakeStates?: Record<string, import('../profile/schema.ts').LearningStatus> | undefined } }
    'student.knowledge.reading': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; active: boolean; learnerGrade?: string | undefined; chineseSummary?: import('../types.ts').ChineseReadingSummary | undefined } }
    'student.mistakes': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; bookId?: string; pageIds?: string[] } }
    'student.desk': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; workspace?: string | undefined; visible: boolean; running: boolean; pending: boolean } }
    'student.knowledge.tools': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; pairing?: ReactNode; hiddenBookIds?: readonly string[] | undefined } }
    'student.knowledge.textbooks': { kind: 'single'; scope: 'root'; props: { maintenance: boolean; workspaceSessionId?: StudentSessionId } }
  }
}

function KnowledgeIcon({ size }: PropsRuntime<'sidebar.panellist'>) { return <IconLayersOutlineRegular size={size} /> }
function ExamIcon({ size }: PropsRuntime<'sidebar.panellist'>) { return <IconChecklistOutlineRegular size={size} /> }
function KnowledgeTools({ sessionId, t, textbookActions, pairing, hiddenBookIds }: PropsRuntime<'student.knowledge.tools'> & PropsLocale<typeof NS> & Pick<ReturnType<typeof studentCallbacks>, 'textbookActions'>) {
  return <div className="student-desk student-knowledge-tools"><TextbookLibrary api={textbookActions(sessionId)} t={t} scope={sessionId} pairing={pairing} hiddenBookIds={hiddenBookIds} /></div>
}

function Sidebar({ sessionId, useTabInfo, useSession, useSessions, renderSlot }: PropsRuntime<'sidebar.right.pane.tab'> & PropsRenderSlots<'student.desk'>) {
  const preset = useSessions(state => state.byId[sessionId]?.projectionValues?.agentPreset)
  const { tab } = useTabInfo()
  useEffect(() => { if (typeof preset === 'string' && preset !== 'student') tab.actions.close() }, [preset, tab.actions])
  const session = useSession(snapshot => snapshot)
  const workspace = useSessions(state => state.byId[sessionId]?.cwd)
  return preset === 'student' ? renderSlot('student.desk', { sessionId, workspace, visible: tab.visible, running: !!session.running, pending: session.pendingSubmissions.length > 0 || session.awaitingFirstTurn }) : null
}

/** Register the learning desk inside DSH's existing session sidebar. */
export async function apply(context: Context): Promise<void> {
  await mountStudentResource(context)
  // Completed workers remain discoverable in their background project.
  context.remote.$on('api-session/removed', id => {
    if (isStudentTaskSession(id)) void context.sessions.refresh().catch(error => context.logger.warn(`Student session list refresh failed: ${String(error)}`))
  })
  registerOpenmaicSettings(context)
  context.effect(() => {
    const offs = [
      context.locale.register(mistakeNS, { zh: mistakeZh, en: mistakeEn }),
      context.locale.register(NS, { zh, en }),
      context.locale.register(knowledgeNS, { zh: knowledgeZh, en: knowledgeEn }),
      context.locale.register(EXAM_NS, { zh: examZh, en: examEn }),
      context.locale.register(READING_NS, { zh: readingZh, en: readingEn }),
    ]
    return () => { for (const off of offs) off() }
  }, 'student: dictionaries')
  const t = context.locale.bind(NS)
  context.effect(() => registerModeTab(context, {
    id: '@winterhuan/dsh-study', kind: 'student', keepMounted: true, title: () => t('title'),
    guide: [{ id: 'student', order: 24, title: () => t('title'), description: () => t('description'), icon: IconPlayOutlineRegular }],
  }), 'student: sidebar')
  context.inject(['remote.student', 'remote.studentOpenmaicPlayback', 'remote.studentProfile'], scope => {
    const remote = scope.remote.student
    const synthesizeSpeech = (sessionId: StudentSessionId, request: import('../tts/config.ts').TtsRequest, signal: AbortSignal) => unwrapRemote(remote.synthesizeSpeech(sessionId, request, signal))
    const exportExplainerMp4 = (sessionId: StudentSessionId, request: import('../video/schema.ts').RenderExplainerMp4Request, signal: AbortSignal) => unwrapRemote(remote.renderExplainerMp4(sessionId, request, signal))
    registerTutoringAudio(scope, synthesizeSpeech)
    registerTutoringRecitation(scope, synthesizeSpeech)
    const mistakeNotice = createSnapshotStore<{ id: number; message: string; success: boolean } | undefined>(undefined)
    const examNavigation = createSnapshotStore<ExamNavigation>({ sequence: 0 })
    let noticeId = 0
    const notifyMistake: MistakeActions['notify'] = (message, success) => mistakeNotice.set({ id: ++noticeId, message, success })
    scope.slots.inject('shell.overlay', () => scope.slots.register({ name: 'shell.overlay', id: 'student-mistakes-toast', inject: () => ({ hooks: { notice: mistakeNotice }, dismiss: () => mistakeNotice.set(undefined) }) }, MistakeToast))
    scope.slots.inject('shell.overlay', () => scope.slots.register({ name: 'shell.overlay', id: 'student-companion-overlay', locale: NS }, CompanionOverlay))
    const openExam = (next: Omit<ExamNavigation, 'sequence'>) => {
      examNavigation.set({ sequence: examNavigation.getSnapshot().sequence + 1, ...next })
      scope.layout.selectPanel(examPanel)
    }
    const openExamAttempt = (sessionId: StudentSessionId, attemptId: string) => openExam({ sessionId, attemptId })
    const openExamVersion = (sessionId: StudentSessionId, versionId: string) => openExam({ sessionId, versionId })
    const { openLesson, openKnowledge, draftTutoring, startTutoring, startLearning, practice, mistakeActions, textbookActions, openSession, prepareSession, vocabulary, chineseWordbook, mathNotebook, openKnowledgeLesson } = studentCallbacks(scope, notifyMistake, openExamAttempt, openExamVersion)
    registerTeachingAids(scope, draftTutoring, synthesizeSpeech, exportExplainerMp4)
    const transcript = (sessionId: StudentSessionId, command: Parameters<NonNullable<ExamActions['transcript']>>[1], signal = sig()) => unwrapRemote(remote.learningTranscript(sessionId, command, signal))
    const workbookImage = async (sessionId:StudentSessionId,pageId:string,photoId:string,signal=sig()) => {
      const reply = await unwrapRemote(remote.workbooks(sessionId, { action: 'image', pageId, photoId }, signal))
      if (!reply.image) throw new Error('Workbook page image unavailable')
      return reply.image
    }
    const examActions: ExamActions = {
      synthesizeSpeech,
      transcript,
      command: async (sessionId, command) => { const result = await remote.exams(sessionId, command as import('../types.ts').StudentJsonValue, sig()); if (!result.ok) throw result.error; return examCommandResultSchema.parse(result.value) },
      generate: (sessionId, request) => unwrapRemote(remote.generateExam(sessionId, request, sig())),
      createChineseSheet: (sessionId, request) => unwrapRemote(remote.createChineseDictationPaper(sessionId, request, sig())),
      listChineseWordbook: async (sessionId, bookId) => (await unwrapRemote(remote.chineseWordbook(sessionId, { action: 'list', bookId }, sig()))).entries ?? [],
      listChinesePassages: (sessionId, bookId, lessonId) => unwrapRemote(remote.chineseLessonPassages(sessionId, bookId, lessonId, sig())),
      listChineseMistakes: sessionId => unwrapRemote(remote.listChineseMistakes(sessionId, sig())),
      createEnglishSheet: (sessionId, request) => unwrapRemote(remote.createEnglishDictationPaper(sessionId, request, sig())),
      listEnglishWordbook: async (sessionId, bookId) => (await unwrapRemote(remote.vocabulary(sessionId, { action: 'list', bookId }, sig()))).entries ?? [],
      listEnglishMistakes: sessionId => unwrapRemote(remote.listEnglishMistakes(sessionId, sig())),
      pair: sessionId => unwrapRemote(remote.examPair(sessionId, sig())),
      image: (sessionId, attemptId, photoId) => unwrapRemote(remote.examImage(sessionId, attemptId, photoId, sig())),
      workbookImage,
      recognize: (sessionId, attemptId, requestId, revision, allowRetry) => unwrapRemote(remote.recognizeExam(sessionId, attemptId, requestId, revision, allowRetry, sig())),
      schoolPapers: async (sessionId, request) => {
        const { schoolReplySchema } = await import('../exams/school-schema.ts')
        return schoolReplySchema.parse(await unwrapRemote(remote.schoolPapers(sessionId, request as import('../types.ts').StudentJsonValue, sig())))
      },
    }
    const openKnowledgeSection = (section: import('./knowledge-intent.ts').KnowledgeSection) => {
      requestKnowledgeSection(section)
      scope.layout.selectPanel(knowledgePanel)
    }
    scope.slots.inject('main', () => scope.slots.register({ name: 'main', key: examPanel, locale: EXAM_NS, inject: () => ({ examActions, notify: notifyMistake, hooks: { navigation: examNavigation }, onProfile: async (sessionId: StudentSessionId) => {
        await openSession(sessionId)
        requestWorkbenchRoute('profile')
        scope.sidebarRight.openTab('student')
      }, onMistakes: () => openKnowledgeSection('mistakes'), onManageBooks: () => openKnowledgeSection('manage') }) }, ExamsPanel))
    const generation = {
      async openCourse(sessionId: StudentSessionId, id: string) {
        const result = await openLesson(sessionId, id)
        if (result.status !== 'opened') throw new Error(scope.locale.bind(knowledgeNS)('startFailed'))
      },
      async create(source: StudentSessionId) {
        const workspace = scope.workspaces.list.getSnapshot().items.find(item => item.sessionIds.includes(source))
        if (!workspace) throw new Error(scope.locale.bind(knowledgeNS)('noWorkspace'))
        return scope.sessions.create({ workspaceId: workspace.workspaceId, agentPreset: 'student' })
      },
      async submit(sessionId: StudentSessionId, selection: KnowledgeGeneration, requestId: string) {
        await unwrapRemote(remote.submitIntent(sessionId, { requestId, intent: { version: 2, nativeSessionId: sessionId, generation: selection, request: knowledgeGenerationPrompt() } }, sig()))
        scope.uiWorkspace.openSession(sessionId)
      },
    }
    const readingActions: ReadingActions = {
      command: (sessionId, request) => unwrapRemote(remote.reading(sessionId, request, sig())),
      async logWorkbookPassage(sessionId, passage, date) {
        await unwrapRemote(remote.cadence(sessionId, { action: 'log-reading', date, title: passage.title, category: 'workbook', chars: passage.chars, pages: 1, sourceKey: passage.sourceKey }, sig()))
      },
    }
    scope.slots.inject('main', () => scope.slots.register({ name: 'main', key: knowledgePanel, locale: NS, inject:()=>({study:{
      graph:(id:StudentSessionId,c:import('../types.ts').GraphCommand)=>unwrapRemote(remote.knowledgeGraph(id,c as import('../types.ts').StudentJsonValue,sig())),
      bank:(id:StudentSessionId,c:import('../types.ts').BankCommand)=>unwrapRemote(remote.questionBank(id,c as import('../types.ts').StudentJsonValue,sig())),
      notify:notifyMistake,openExamVersion,workbookImage,
    }}), children: { 'student.knowledge.textbooks': { kind: 'single', scope: 'root' }, 'student.knowledge.mistakes': { kind: 'single', scope: 'root' }, 'student.knowledge.reading': { kind: 'single', scope: 'root' } } }, KnowledgeHome))
    const audioActions: AudioActions = {
      start: startLearning,
      transcript,
      upload: async (sessionId, input) => { await unwrapRemote(remote.textbookAudioUpload(sessionId, input, sig())) },
      remove: async (sessionId, bookId, audioId) => { await unwrapRemote(remote.textbookAudioRemove(sessionId, bookId, audioId, sig())) },
      notify: notifyMistake,
    }
    scope.slots.inject('student.knowledge.textbooks', () => scope.slots.register({ name: 'student.knowledge.textbooks', locale: knowledgeNS, inject: () => ({
      embedded: true,
      workbook: (id: StudentSessionId, command: import('../types.ts').WorkbookCommand, signal: AbortSignal) => unwrapRemote(remote.workbooks(id, command as import('../types.ts').StudentJsonValue, signal)),
      startTutoring: startLearning, generation, vocabulary, chineseWordbook, mathNotebook, synthesizeSpeech,
      startLesson: (sessionId: StudentSessionId, selection: import('../knowledge/schema.ts').KnowledgeLessonSelection, requestId: string) => startTutoring(sessionId, { kind: 'passage', ...selection }, requestId),
      audioActions,
      setBookEnabled: async (id: StudentSessionId, book: import('../types.ts').Textbook) => { await textbookActions(id).command({ action: 'set-enabled', bookId: book.id, revision: book.revision, enabled: book.enabled === false }) },
      pairPhone: (id: StudentSessionId) => unwrapRemote(remote.mistakePair(id, sig())),
      openWorkbookPaper: async (sessionId: StudentSessionId, request: import('../types.ts').WorkbookPaperRequest) => {
        const reply = await unwrapRemote(remote.createWorkbookPaper(sessionId, request, sig()))
        if (reply.attemptId) openExamAttempt(sessionId, reply.attemptId)
        else openExamVersion(sessionId, reply.versionId)
        return reply
      },
    }), children: { 'student.knowledge.tools': { kind: 'single', scope: 'root' }, 'student.mistakes': { kind: 'single', scope: 'root' } } }, KnowledgeShelf))
    scope.slots.inject('student.knowledge.mistakes', () => scope.slots.register({ name: 'student.knowledge.mistakes', locale: mistakeNS, inject: () => ({ mistakeActions }) }, MistakePanel))
    scope.slots.inject('student.knowledge.reading', () => scope.slots.register({ name: 'student.knowledge.reading', locale: READING_NS, inject: () => ({ readingActions, synthesizeSpeech, draftTutoring, notify: notifyMistake }) }, ReadingLibraryPanel))
    scope.slots.inject('student.mistakes', () => scope.slots.register({ name: 'student.mistakes', locale: mistakeNS, inject: () => ({ mistakeActions }) }, MistakePanel))
    const createAndOpenExam = async <T extends { versionId: string }>(sessionId: StudentSessionId, call: Promise<import('./client-utils.tsx').RemoteResult<T>>) => {
      const value = await unwrapRemote(call)
      openExamVersion(sessionId, value.versionId)
      return value
    }
    scope.slots.inject('student.desk', () => scope.slots.register({ name: 'student.desk', locale: NS, inject: () => ({
      submitCourse: generation.submit, notify: notifyMistake, openExams: () => scope.layout.selectPanel(examPanel),
      openReadingLibrary: () => openKnowledgeSection('reading'), openExamAttempt,
      cadenceActions: {
        command: (sessionId: StudentSessionId, command: import('../types.ts').CadenceCommand) => unwrapRemote(remote.cadence(sessionId, command, sig())),
        createPaper: (sessionId: StudentSessionId, request: import('../types.ts').CadencePaperRequest) => createAndOpenExam(sessionId, remote.createCadencePaper(sessionId, request, sig())),
        createMathVariantPaper: (sessionId: StudentSessionId, request: import('../types.ts').MistakeExamRequest) => createAndOpenExam(sessionId, remote.createMistakeExam(sessionId, request, sig())),
        openExamVersion,
      },
      synthesizeSpeech, exportExplainerMp4,
      rewardCommand: (sessionId: StudentSessionId, command: import('../rewards/schema.ts').RewardCommand) => unwrapRemote(scope.remote.studentProfile.reward(sessionId, command, sig())),
      profileActions: {
        openSession,
        async recoverAssessment(sessionId: StudentSessionId, prompt: string) {
          await prepareSession(sessionId)
          try {
            await scope.sessions.using(sessionId, { source: 'studentAssessmentDraft' }, async reference => {
              await reference.ready
              scope.uiWorkspace.openSession(sessionId)
              draftTutoring(sessionId, prompt)
            })
          } catch (error) { notifyMistake(error instanceof Error ? error.message : scope.locale.bind(NS)('menuUnavailable'), false) }
        },
        update: (sessionId: StudentSessionId, command: import('../profile/schema.ts').ProfileCommand) => unwrapRemote(scope.remote.studentProfile.update(sessionId, command, sig())),
      },
      openDesk: () => scope.sidebarRight.openTab('student'), startTutoring, practice, openLesson, openKnowledge, openKnowledgeLesson, vocabulary, chineseWordbook, mathNotebook, draftTutoring,
      readResult: (sessionId: StudentSessionId, id: string) => unwrapRemote(remote.course(sessionId, { action: 'results', id }, sig())),
      prepareLesson: async (sessionId: StudentSessionId, id: string, retry?: boolean) => { await unwrapRemote(remote.course(sessionId, { action: retry ? 'retry' : 'continue', id }, sig())) },
    }) }, LearningSidebar))
    scope.slots.inject('sidebar.panellist', () => scope.slots.register({ name: 'sidebar.panellist', id: knowledgePanel, order: 24, label: () => t('menuLibrary'), locale: knowledgeNS }, KnowledgeIcon))
    scope.slots.inject('sidebar.panellist', () => scope.slots.register({ name: 'sidebar.panellist', id: examPanel, order: 25, label: () => t('wbExams'), locale: EXAM_NS }, ExamIcon))
    scope.slots.inject('student.knowledge.tools', () => scope.slots.register({ name: 'student.knowledge.tools', locale: NS, inject: () => ({ textbookActions }) }, KnowledgeTools))
    scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({ name: 'sidebar.right.pane.tab', key: '@winterhuan/dsh-study', children: { 'student.desk': { kind: 'single', scope: 'root' } } }, Sidebar))
  })
}

type MistakeNoticeFace = { hooks: { notice: ReturnType<typeof createSnapshotStore<{ id: number; message: string; success: boolean } | undefined>> }; dismiss: () => void }
function MistakeToast({ useNotice, dismiss }: PropsRuntime<'shell.overlay'> & InjectFace<MistakeNoticeFace>) {
  const notice = useNotice(value => value)
  return notice && <Toast key={notice.id} text={notice.message} {...notice.success ? { tone: 'success' as const } : {}} onDone={dismiss} />
}
