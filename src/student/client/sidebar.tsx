import { openClassroom } from './classroom.ts'
import { lazy, Suspense, type ComponentProps, type ReactNode } from 'react'
import type { MistakeActions, MistakePanel as MistakePanelType } from './mistakes-view.tsx'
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
import { useEffect } from 'react'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { brandString } from '@deepseek-ai/dsh-brand'
import { NS, zh, en } from './locales.ts'
import type { TextbookActions, TextbookLibrary as TextbookLibraryType } from './textbooks-view.tsx'
import { LearningSidebar, KnowledgeHome } from './learning-content.tsx'
import type { KnowledgeShelf as KnowledgeShelfType } from './knowledge/library.tsx'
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
import type { ExamActions, ExamsPage as ExamsPageType } from './exams-view.tsx'
import { EXAM_NS, examEn, examZh } from './exams-copy.ts'
import type { ReadingActions, ReadingLibrary as ReadingLibraryType } from './reading-library.tsx'
import { READING_NS, readingEn, readingZh } from './reading-copy.ts'

const LazyExamsPage = lazy(() => import('./exams-view.tsx').then(mod => ({ default: mod.ExamsPage })))
const LazyMistakePanel = lazy(() => import('./mistakes-view.tsx').then(mod => ({ default: mod.MistakePanel })))
const LazyKnowledgeShelf = lazy(() => import('./knowledge/library.tsx').then(mod => ({ default: mod.KnowledgeShelf })))
const LazyTextbookLibrary = lazy(() => import('./textbooks-view.tsx').then(mod => ({ default: mod.TextbookLibrary })))
const LazyReadingLibrary = lazy(() => import('./reading-library.tsx').then(mod => ({ default: mod.ReadingLibrary })))
function ExamsPanel(props: ComponentProps<typeof ExamsPageType>) {
  return <Suspense fallback={null}><LazyExamsPage {...props} /></Suspense>
}
function MistakePanel(props: ComponentProps<typeof MistakePanelType>) {
  return <Suspense fallback={null}><LazyMistakePanel {...props} /></Suspense>
}
function KnowledgeShelf(props: ComponentProps<typeof KnowledgeShelfType>) {
  return <Suspense fallback={null}><LazyKnowledgeShelf {...props} /></Suspense>
}
function TextbookLibrary(props: ComponentProps<typeof TextbookLibraryType>) {
  return <Suspense fallback={null}><LazyTextbookLibrary {...props} /></Suspense>
}
function ReadingLibraryPanel(props: ComponentProps<typeof ReadingLibraryType>) {
  return <Suspense fallback={null}><LazyReadingLibrary {...props} /></Suspense>
}

export const name = 'student'
export const inject = ['slots', 'sessions', 'workspaces', 'uiSession', 'uiWorkspace', 'locale', 'sidebarRightTabs', 'sidebarRight', 'remote', 'resources', 'conversation', 'layout']
const knowledgePanel = 'student-knowledge' as MainPanelId
const examPanel = 'student-exams' as MainPanelId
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
  const prepareSession = async (id: string) => {
    const target = brandString<StudentSessionId>(id)
    if (scope.workspaces.list.getSnapshot().archivedSessionIds.includes(target)) await scope.uiWorkspace.unarchiveSession(target)
    await scope.sessions.refresh()
    return target
  }
  const openSession = async (id: string) => { scope.uiWorkspace.openSession(await prepareSession(id)) }
  const startTutoring = async (sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => {
    const result = await scope.remote.student.startTutoring(sessionId, selection, requestId, new AbortController().signal)
    if (!result.ok) throw new Error(result.error.message)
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
      const result = await scope.remote.student.practice(sessionId, { action: 'prepare', selection }, signal)
      if (!result.ok) throw new Error(result.error.message)
      if (result.value.kind !== 'prepared') throw new Error('无法准备练习材料')
      return result.value.prepared
    },
    async record(sessionId, input, signal) {
      const result = await scope.remote.student.practice(sessionId, { action: 'record', input }, signal)
      if (!result.ok) throw new Error(result.error.message)
      if (result.value.kind !== 'recorded') throw new Error('无法保存练习记录')
      return { attempt: result.value.attempt, duplicated: result.value.duplicated }
    },
    async prefetchVariant(sessionId, mistakeId, revision, signal) {
      const result = await scope.remote.student.practice(sessionId, { action: 'prefetch-variant', mistakeId, revision }, signal)
      if (!result.ok) throw new Error(result.error.message)
      if (result.value.kind !== 'variant') return { variant: null, cached: false }
      return { variant: result.value.variant, cached: result.value.cached }
    },
    async checkReading(sessionId, req, signal) {
      const result = await scope.remote.student.practice(sessionId, { action: 'check-reading', ...req }, signal)
      if (!result.ok) throw new Error(result.error.message)
      if (result.value.kind !== 'reading') throw new Error('语音核对失败')
      return { reference: result.value.reference, text: result.value.text }
    },
    async loadMistakeImage(sessionId, batchId, pageId, signal) {
      const result = await scope.remote.student.mistakeImage(sessionId, batchId, pageId, signal)
      if (!result.ok) throw new Error(result.error.message)
      return result.value
    },
  }
  return {
    openSession,
    prepareSession,
    startTutoring,
    startLearning,
    practice,
    openKnowledgeLesson: (sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string) => { requestKnowledgeLesson(sessionId, bookId, lessonId, audioId); scope.layout.selectPanel(knowledgePanel) },
    vocabulary: { async command(sessionId, request) { const result = await scope.remote.student.vocabulary(sessionId, request, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value } } as VocabularyActions,
    chineseWordbook: { async command(sessionId, request) { const result = await scope.remote.student.chineseWordbook(sessionId, request, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value } } as ChineseWordbookActions,
    mathNotebook: { async command(sessionId, request) { const result = await scope.remote.student.mathNotebook(sessionId, request, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value } } as MathNotebookActions,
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
        const result = await scope.remote.student.createMistakeExam(sessionId, request, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        openExamVersion(sessionId, result.value.versionId)
        return result.value
      },
      async addMathPitfall(question, link) {
        const title = (question.note.trim() || question.stem.trim()).replace(/\s+/gu, ' ').slice(0, 72) || `错题 ${question.number}`
        const result = await scope.remote.student.mathNotebook(sessionId, {
          action: 'add',
          requestId: crypto.randomUUID(),
          title,
          category: 'pitfall',
          expression: [question.note.trim(), question.reference.trim() ? `参考答案：${question.reference.trim()}` : ''].filter(Boolean).join('\n').slice(0, 1000) || question.stem.trim().slice(0, 1000),
          example: question.stem.trim().slice(0, 1000),
          note: question.errorTags.length ? `错因标签：${question.errorTags.join('、')}` : '',
          source: { bookId: link.bookId, pageId: link.pageId, lessonId: link.lessonId!, contentSha256: link.contentSha256, ...(link.indexSha256 ? { indexSha256: link.indexSha256 } : {}) },
        }, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
      },
      practiceGroup: (selection, requestId) => startLearning(sessionId, selection, requestId),
      async suggest(question, revision, signal) { const result = await scope.remote.student.suggestMistakeLinks(sessionId, question, revision, signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async diagnoseBatch(mistakeIds, signal) { const result = await scope.remote.student.diagnoseMistakes(sessionId, { mistakeIds }, signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      practice: (id, revision, requestId) => startLearning(sessionId, { kind: 'mistake', mistakeId: id, revision }, requestId),
      explainMistake: (id, revision, requestId) => startLearning(sessionId, { kind: 'mistake', mistakeId: id, revision, explainMode: 'explainer' }, requestId),
      async command(request) { const result = await scope.remote.student.mistakes(sessionId, request, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
    }),
    textbookActions: (sessionId: StudentSessionId): TextbookActions => ({
      openSession,
      async command(request) { const result = await scope.remote.student.textbooks(sessionId, request, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async devices(revoke) { const result = await scope.remote.student.textbookDevices(sessionId, revoke, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async upload(request) { const result = await scope.remote.student.textbookUpload(sessionId, request, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async image(bookId, pageId, kind, index, candidate, revision) { const result = await scope.remote.student.textbookImage(sessionId, bookId, pageId, kind, index, candidate, revision, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
    }),
    openLesson: (sessionId: StudentSessionId, lessonId: string) => openClassroom(async () => { const result = await scope.remote.studentOpenmaicPlayback.open(sessionId, lessonId, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value }, scope.locale.bind(NS)),
  }
}
declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'student.knowledge.mistakes': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; active: boolean; mistakeStates?: Record<string, import('../profile/schema.ts').LearningStatus> | undefined } }
    'student.knowledge.reading': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; active: boolean; learnerGrade?: string | undefined; chineseSummary?: import('../types.ts').ChineseReadingSummary | undefined } }
    'student.mistakes': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; bookId?: string; pageIds?: string[] } }
    'student.desk': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; workspace?: string | undefined; visible: boolean; running: boolean; pending: boolean } }
    'student.knowledge.tools': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; pairing?: ReactNode; hiddenBookIds?: readonly string[] | undefined } }
    'student.knowledge.textbooks': { kind: 'single'; scope: 'root'; props: { maintenance: boolean; workspaceSessionId?: StudentSessionId } }
  }
}

function KnowledgeIcon({ size }: PropsRuntime<'sidebar.panellist'>) { return <IconLayersOutlineRegular size={size} /> }
function ExamIcon({ size }: PropsRuntime<'sidebar.panellist'>) { return <IconChecklistOutlineRegular size={size} /> }
function TaskReadOnly({ t }: PropsLocale<typeof NS>) { return <div className="student-task-readonly" role="status"><p>{t('taskReadOnly')}</p></div> }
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
  context.slots.inject('conversation.composer', () => context.slots.register({
    name: 'conversation.composer', priority: -20, locale: NS,
    select: owner => isStudentTaskSession(owner.sessionId) ? {} : null,
  }, TaskReadOnly))
  registerOpenmaicSettings(context)
  context.effect(() => context.locale.register(mistakeNS, { zh: mistakeZh, en: mistakeEn }), 'student: mistakes dictionaries')
  context.effect(() => context.locale.register(NS, { zh, en }), 'student: dictionaries')
  context.effect(() => context.locale.register(knowledgeNS, { zh: knowledgeZh, en: knowledgeEn }), 'student: knowledge dictionaries')
  context.effect(() => context.locale.register(EXAM_NS, { zh: examZh, en: examEn }), 'student: exam dictionaries')
  context.effect(() => context.locale.register(READING_NS, { zh: readingZh, en: readingEn }), 'student: reading dictionaries')
  const t = context.locale.bind(NS)
  context.effect(() => registerModeTab(context, {
    id: '@winterhuan/dsh-study', kind: 'student', keepMounted: true, title: () => t('title'),
    guide: [{ id: 'student', order: 24, title: () => t('title'), description: () => t('description'), icon: IconPlayOutlineRegular }],
  }), 'student: sidebar')
  context.inject(['remote.student', 'remote.studentOpenmaicPlayback', 'remote.studentProfile'], scope => {
    const synthesizeSpeech = async (sessionId: StudentSessionId, request: import('../tts/config.ts').TtsRequest, signal: AbortSignal) => {
      const result = await scope.remote.student.synthesizeSpeech(sessionId, request, signal)
      if (!result.ok) throw new Error(result.error.message)
      return result.value
    }
    const exportExplainerMp4 = async (sessionId: StudentSessionId, request: import('../video/schema.ts').RenderExplainerMp4Request, signal: AbortSignal) => {
      const result = await scope.remote.student.renderExplainerMp4(sessionId, request, signal)
      if (!result.ok) throw new Error(result.error.message)
      return result.value
    }
    registerTutoringAudio(scope, synthesizeSpeech)
    registerTutoringRecitation(scope, synthesizeSpeech)
    const mistakeNotice = createSnapshotStore<{ id: number; message: string; success: boolean } | undefined>(undefined)
    const examNavigation = createSnapshotStore<ExamNavigation>({ sequence: 0 })
    let noticeId = 0
    const notifyMistake: MistakeActions['notify'] = (message, success) => mistakeNotice.set({ id: ++noticeId, message, success })
    scope.slots.inject('shell.overlay', () => scope.slots.register({ name: 'shell.overlay', id: 'student-mistakes-toast', inject: () => ({ hooks: { notice: mistakeNotice }, dismiss: () => mistakeNotice.set(undefined) }) }, MistakeToast))
    scope.slots.inject('shell.overlay', () => scope.slots.register({ name: 'shell.overlay', id: 'student-companion-overlay', locale: NS }, CompanionOverlay))
    const openExamAttempt = (sessionId: StudentSessionId, attemptId: string) => {
      const current = examNavigation.getSnapshot()
      examNavigation.set({ sequence: current.sequence + 1, sessionId, attemptId })
      scope.layout.selectPanel(examPanel)
    }
    const openExamVersion = (sessionId: StudentSessionId, versionId: string) => {
      const current = examNavigation.getSnapshot()
      examNavigation.set({ sequence: current.sequence + 1, sessionId, versionId })
      scope.layout.selectPanel(examPanel)
    }
    const { openLesson, openKnowledge, draftTutoring, startTutoring, startLearning, practice, mistakeActions, textbookActions, openSession, prepareSession, vocabulary, chineseWordbook, mathNotebook, openKnowledgeLesson } = studentCallbacks(scope, notifyMistake, openExamAttempt, openExamVersion)
    registerTeachingAids(scope, draftTutoring, synthesizeSpeech, exportExplainerMp4)
    const examActions: ExamActions = {
      synthesizeSpeech,
      async transcript(sessionId, command, signal = new AbortController().signal) {
        const result = await scope.remote.student.learningTranscript(sessionId, command, signal)
        if (!result.ok) throw new Error(result.error.message)
        return result.value
      },
      async command(sessionId, command) { const result = await scope.remote.student.exams(sessionId, command, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async generate(sessionId, request) { const result = await scope.remote.student.generateExam(sessionId, request, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async createChineseSheet(sessionId, request) { const result = await scope.remote.student.createChineseDictationPaper(sessionId, request, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async listChineseWordbook(sessionId, bookId) { const result = await scope.remote.student.chineseWordbook(sessionId, { action: 'list', bookId }, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value.entries ?? [] },
      async listChinesePassages(sessionId, bookId, lessonId) { const result = await scope.remote.student.chineseLessonPassages(sessionId, bookId, lessonId, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async listChineseMistakes(sessionId) { const result = await scope.remote.student.listChineseMistakes(sessionId, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async createEnglishSheet(sessionId, request) { const result = await scope.remote.student.createEnglishDictationPaper(sessionId, request, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async listEnglishWordbook(sessionId, bookId) { const result = await scope.remote.student.vocabulary(sessionId, { action: 'list', bookId }, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value.entries ?? [] },
      async listEnglishMistakes(sessionId) { const result = await scope.remote.student.listEnglishMistakes(sessionId, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async pair(sessionId) { const result = await scope.remote.student.examPair(sessionId, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async image(sessionId, attemptId, photoId) { const result = await scope.remote.student.examImage(sessionId, attemptId, photoId, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
      async recognize(sessionId, attemptId, requestId, revision, allowRetry) { const result = await scope.remote.student.recognizeExam(sessionId, attemptId, requestId, revision, allowRetry, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value },
    }
    scope.slots.inject('main', () => scope.slots.register({ name: 'main', key: examPanel, locale: EXAM_NS, inject: () => ({ examActions, notify: notifyMistake, hooks: { navigation: examNavigation }, onProfile: () => { requestWorkbenchRoute('profile'); scope.sidebarRight.openTab('student') }, onMistakes: () => { requestKnowledgeSection('mistakes'); scope.layout.selectPanel(knowledgePanel) }, onManageBooks: () => { requestKnowledgeSection('manage'); scope.layout.selectPanel(knowledgePanel) } }) }, ExamsPanel))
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
        const result = await scope.remote.student.submitIntent(sessionId, { requestId, intent: { version: 2, nativeSessionId: sessionId, generation: selection, request: knowledgeGenerationPrompt() } }, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        scope.uiWorkspace.openSession(sessionId)
      },
    }
    const readingActions: ReadingActions = {
      async command(sessionId, request) {
        const result = await scope.remote.student.reading(sessionId, request, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        return result.value
      },
      async logWorkbookPassage(sessionId, passage, date) {
        const result = await scope.remote.student.cadence(sessionId, {
          action: 'log-reading',
          date,
          title: passage.title,
          category: 'workbook',
          chars: passage.chars,
          pages: 1,
          sourceKey: passage.sourceKey,
        }, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
      },
    }
    const openReadingLibrary = () => {
      requestKnowledgeSection('reading')
      scope.layout.selectPanel(knowledgePanel)
    }
    scope.slots.inject('main', () => scope.slots.register({ name: 'main', key: knowledgePanel, locale: NS, children: { 'student.knowledge.textbooks': { kind: 'single', scope: 'root' }, 'student.knowledge.mistakes': { kind: 'single', scope: 'root' }, 'student.knowledge.reading': { kind: 'single', scope: 'root' } } }, KnowledgeHome))
    const audioActions: AudioActions = {
      start: startLearning,
      async transcript(sessionId, command, signal = new AbortController().signal) {
        const result = await scope.remote.student.learningTranscript(sessionId, command, signal)
        if (!result.ok) throw new Error(result.error.message)
        return result.value
      },
      async upload(sessionId, input) { const result = await scope.remote.student.textbookAudioUpload(sessionId, input, new AbortController().signal); if (!result.ok) throw new Error(result.error.message) },
      async remove(sessionId, bookId, audioId) { const result = await scope.remote.student.textbookAudioRemove(sessionId, bookId, audioId, new AbortController().signal); if (!result.ok) throw new Error(result.error.message) },
      notify: notifyMistake,
    }
    scope.slots.inject('student.knowledge.textbooks', () => scope.slots.register({ name: 'student.knowledge.textbooks', locale: knowledgeNS, inject: () => ({ embedded: true, workbook: async (id: StudentSessionId, command: import('../types.ts').WorkbookCommand, signal: AbortSignal) => {
      const result = await scope.remote.student.workbooks(id, command, signal)
      if (!result.ok) throw new Error(result.error.message)
      return result.value
    }, startTutoring: startLearning, generation, vocabulary, chineseWordbook, mathNotebook, synthesizeSpeech, startLesson: (sessionId: StudentSessionId, selection: import('../knowledge/schema.ts').KnowledgeLessonSelection, requestId: string) => startTutoring(sessionId, { kind: 'passage', ...selection }, requestId), audioActions, async setBookEnabled(id: StudentSessionId, book: import('../types.ts').Textbook) {
      await textbookActions(id).command({ action: 'set-enabled', bookId: book.id, revision: book.revision, enabled: book.enabled === false })
    }, async pairPhone(id: StudentSessionId) {
      const result = await scope.remote.student.mistakePair(id, new AbortController().signal)
      if (!result.ok) throw new Error(result.error.message)
      return result.value
    } }), children: { 'student.knowledge.tools': { kind: 'single', scope: 'root' }, 'student.mistakes': { kind: 'single', scope: 'root' } } }, KnowledgeShelf))
    scope.slots.inject('student.knowledge.mistakes', () => scope.slots.register({ name: 'student.knowledge.mistakes', locale: mistakeNS, inject: () => ({ mistakeActions }) }, MistakePanel))
    scope.slots.inject('student.knowledge.reading', () => scope.slots.register({ name: 'student.knowledge.reading', locale: READING_NS, inject: () => ({ readingActions, synthesizeSpeech, draftTutoring, notify: notifyMistake }) }, ReadingLibraryPanel))
    scope.slots.inject('student.mistakes', () => scope.slots.register({ name: 'student.mistakes', locale: mistakeNS, inject: () => ({ mistakeActions }) }, MistakePanel))
    scope.slots.inject('student.desk', () => scope.slots.register({ name: 'student.desk', locale: NS, inject: () => ({ submitCourse: generation.submit, notify: notifyMistake, openExams: () => scope.layout.selectPanel(examPanel), openReadingLibrary, openExamAttempt, cadenceActions: {
      async command(sessionId: StudentSessionId, command: import('../types.ts').CadenceCommand) {
        const result = await scope.remote.student.cadence(sessionId, command, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        return result.value
      },
      async createPaper(sessionId: StudentSessionId, request: import('../types.ts').CadencePaperRequest) {
        const result = await scope.remote.student.createCadencePaper(sessionId, request, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        openExamVersion(sessionId, result.value.versionId)
        return result.value
      },
      async createMathVariantPaper(sessionId: StudentSessionId, request: import('../types.ts').MistakeExamRequest) {
        const result = await scope.remote.student.createMistakeExam(sessionId, request, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        openExamVersion(sessionId, result.value.versionId)
        return result.value
      },
      openExamVersion,
    }, synthesizeSpeech, exportExplainerMp4, rewardCommand: async (sessionId: StudentSessionId, command: import('../rewards/schema.ts').RewardCommand) => {
      const result = await scope.remote.studentProfile.reward(sessionId, command, new AbortController().signal)
      if (!result.ok) throw new Error(result.error.message)
      return result.value
    }, profileActions: {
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
      async update(sessionId: StudentSessionId, command: import('../profile/schema.ts').ProfileCommand) {
        const result = await scope.remote.studentProfile.update(sessionId, command, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        return result.value
      },
    }, openDesk: () => scope.sidebarRight.openTab('student'), startTutoring, practice, openLesson, openKnowledge, openKnowledgeLesson, vocabulary, chineseWordbook, mathNotebook, draftTutoring, readResult: async (sessionId: StudentSessionId, id: string) => { const result = await scope.remote.student.course(sessionId, { action: 'results', id }, new AbortController().signal); if (!result.ok) throw new Error(result.error.message); return result.value }, prepareLesson: async (sessionId: StudentSessionId, id: string, retry?: boolean) => { const result = await scope.remote.student.course(sessionId, { action: retry ? 'retry' : 'continue', id }, new AbortController().signal); if (!result.ok) throw new Error(result.error.message) } }) }, LearningSidebar))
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
