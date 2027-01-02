/** Client plugin composition root registering Study locales, slots, panels, and overlays with DSH. */
import { lazy, Suspense, useEffect, type ReactNode } from 'react'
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
import type { PropsLocale, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { IconChecklistOutlineRegular, IconLayersOutlineRegular, IconPlayOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { NS, zh, en } from '../locales.ts'
import { NS as mistakeNS, zh as mistakeZh, en as mistakeEn } from '../mistakes-copy.ts'
import { NS as knowledgeNS, zh as knowledgeZh, en as knowledgeEn } from '../knowledge/copy.ts'
import { EXAM_NS, examEn, examZh } from '../exams-copy.ts'
import { READING_NS, readingEn, readingZh } from '../reading-copy.ts'
import { registerModeTab } from '../mode.ts'
import { registerOpenmaicSettings } from '../openmaic-settings.tsx'
import { registerTeachingAids } from '../teaching-aids.tsx'
import { registerTutoringAudio } from '../tutoring-audio.tsx'
import { registerTutoringRecitation } from '../tutoring-recitation.tsx'
import { mountStudentResource } from '../resource.ts'
import { LearningSidebar, KnowledgeHome } from '../learning-content.tsx'
import { CompanionOverlay } from '../companion/CompanionOverlay.tsx'
import { isStudentTaskSession } from '../../task-session.ts'
import type { ChineseReadingSummary, StudentSessionId } from '../../types.ts'
import type { LearningStatus } from '../../profile/schema.ts'
import { createStudyNavigator, readExamNavigation, subscribeExamNavigation } from '../platform/navigation/navigator.ts'
import { createStudyToastController } from '../platform/toast/store.ts'
import { createSessionHelpers, createStudyActions, type StudyActions } from './actions.ts'
import { StudyAppProvider, StudyToastOverlay, type StudyAppContextValue } from './StudyProvider.tsx'

function lazySlot<P extends object>(load: () => Promise<{ default: (props: P) => ReactNode }>) {
  const Target = lazy(load)
  return function LazySlot(props: P) {
    return (
      <Suspense fallback={null}>
        <Target {...props} />
      </Suspense>
    )
  }
}

const ExamsPanel = lazySlot(async () => ({ default: (await import('../exams-view.tsx')).ExamsPage }))
const MistakePanel = lazySlot(async () => ({ default: (await import('../mistakes-view.tsx')).MistakePanel }))
const KnowledgeShelf = lazySlot(async () => ({ default: (await import('../knowledge/library.tsx')).KnowledgeShelf }))
const TextbookLibrary = lazySlot(async () => ({ default: (await import('../textbooks-view.tsx')).TextbookLibrary }))
const ReadingLibraryPanel = lazySlot(async () => ({ default: (await import('../reading-library.tsx')).ReadingLibrary }))

export const name = 'student'
export const inject = [
  'slots',
  'sessions',
  'workspaces',
  'uiSession',
  'uiWorkspace',
  'locale',
  'sidebarRightTabs',
  'sidebarRight',
  'remote',
  'resources',
  'conversation',
  'layout',
]

export const KNOWLEDGE_PANEL_ID = 'student-knowledge' as MainPanelId
export const EXAM_PANEL_ID = 'student-exams' as MainPanelId

type ExamNavigationSnapshot = {
  sequence: number
  sessionId?: StudentSessionId
  attemptId?: string
  versionId?: string
}

declare module '@deepseek-ai/dsh-client-ui-slots' {
  interface SlotMap {
    'student.knowledge.mistakes': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; active: boolean; openMistakeId?: string; mistakeStates?: Record<string, LearningStatus> | undefined } }
    'student.knowledge.reading': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; active: boolean; learnerGrade?: string | undefined; chineseSummary?: ChineseReadingSummary | undefined } }
    'student.mistakes': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; bookId?: string; pageIds?: string[] } }
    'student.desk': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; workspace?: string | undefined; visible: boolean; running: boolean; pending: boolean } }
    'student.knowledge.tools': { kind: 'single'; scope: 'root'; owner: { sessionId: StudentSessionId; pairing?: ReactNode; hiddenBookIds?: readonly string[] | undefined } }
    'student.knowledge.textbooks': { kind: 'single'; scope: 'root'; props: { maintenance: boolean; workspaceSessionId?: StudentSessionId } }
  }
}

function KnowledgeIcon({ size }: PropsRuntime<'sidebar.panellist'>) {
  return <IconLayersOutlineRegular size={size} />
}

function ExamIcon({ size }: PropsRuntime<'sidebar.panellist'>) {
  return <IconChecklistOutlineRegular size={size} />
}

function KnowledgeTools({
  sessionId,
  t,
  textbookActions,
  pairing,
  hiddenBookIds,
}: PropsRuntime<'student.knowledge.tools'> & PropsLocale<typeof NS> & Pick<StudyActions, 'textbookActions'>) {
  return (
    <div className="student-desk student-knowledge-tools study-surface">
      <TextbookLibrary api={textbookActions(sessionId)} t={t} scope={sessionId} pairing={pairing} hiddenBookIds={hiddenBookIds} />
    </div>
  )
}

function Sidebar({
  sessionId,
  useTabInfo,
  useSession,
  useSessions,
  renderSlot,
}: PropsRuntime<'sidebar.right.pane.tab'> & PropsRenderSlots<'student.desk'>) {
  const preset = useSessions(state => state.byId[sessionId]?.projectionValues?.agentPreset)
  const { tab } = useTabInfo()
  useEffect(() => {
    if (typeof preset === 'string' && preset !== 'student') tab.actions.close()
  }, [preset, tab.actions])
  const session = useSession(snapshot => snapshot)
  const workspace = useSessions(state => state.byId[sessionId]?.cwd)
  return preset === 'student'
    ? renderSlot('student.desk', {
        sessionId,
        workspace,
        visible: tab.visible,
        running: !!session.running,
        pending: session.pendingSubmissions.length > 0 || session.awaitingFirstTurn,
      })
    : null
}

function withStudyApp<P extends object>(
  Component: (props: P) => ReactNode,
  studyApp: StudyAppContextValue,
) {
  return function StudySlotRoot(props: P) {
    return (
      <StudyAppProvider value={studyApp}>
        <Component {...props} />
      </StudyAppProvider>
    )
  }
}

/** Register the Study workbench, Knowledge Library, Exams, and overlays inside DSH. */
export async function apply(context: Context): Promise<void> {
  await mountStudentResource(context)
  // Completed workers remain discoverable in their background project.
  context.remote.$on('api-session/removed', id => {
    if (isStudentTaskSession(id)) {
      void context.sessions.refresh().catch(error =>
        context.logger.warn(`Student session list refresh failed: ${String(error)}`),
      )
    }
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
    return () => {
      for (const off of offs) off()
    }
  }, 'student: dictionaries')

  const t = context.locale.bind(NS)
  context.effect(() => registerModeTab(context, {
    id: '@winterhuan/dsh-study',
    kind: 'student',
    keepMounted: true,
    title: () => t('title'),
    guide: [{ id: 'student', order: 24, title: () => t('title'), description: () => t('description'), icon: IconPlayOutlineRegular }],
  }), 'student: sidebar')

  context.inject(['remote.student', 'remote.studentOpenmaicPlayback', 'remote.studentProfile'], scope => {
    const toast = createStudyToastController()
    const examNavigation = createSnapshotStore<ExamNavigationSnapshot>({ sequence: 0 })
    scope.effect(() => subscribeExamNavigation(() => {
      const intent = readExamNavigation()
      if (!intent) return
      examNavigation.set({
        sequence: examNavigation.getSnapshot().sequence + 1,
        ...(intent.sessionId ? { sessionId: intent.sessionId } : {}),
        ...(intent.attemptId ? { attemptId: intent.attemptId } : {}),
        ...(intent.versionId ? { versionId: intent.versionId } : {}),
      })
    }), 'student: exam navigation bridge')

    const sessionHelpers = createSessionHelpers(scope)
    const selectKnowledgePanel = () => scope.layout.selectPanel(KNOWLEDGE_PANEL_ID)
    const selectExamsPanel = () => scope.layout.selectPanel(EXAM_PANEL_ID)
    const openWorkbenchTab = () => scope.sidebarRight.openTab('student')
    const navigator = createStudyNavigator({
      selectKnowledgePanel,
      selectExamsPanel,
      openWorkbenchTab,
      openSession: sessionHelpers.openSession,
    })

    const actions = createStudyActions(scope, {
      navigator,
      toast,
      selectKnowledgePanel,
      openWorkbenchTab,
      ...sessionHelpers,
    })
    const studyApp: StudyAppContextValue = { navigator, toast, actions }

    registerTutoringAudio(scope, actions.synthesizeSpeech)
    registerTutoringRecitation(scope, actions.synthesizeSpeech)
    registerTeachingAids(scope, actions.draftTutoring, actions.synthesizeSpeech, actions.exportExplainerMp4)

    scope.slots.inject('shell.overlay', () => scope.slots.register({
      name: 'shell.overlay',
      id: 'student-mistakes-toast',
      inject: () => ({ hooks: { notice: toast.store }, dismiss: toast.dismiss }),
    }, StudyToastOverlay))

    scope.slots.inject('shell.overlay', () => scope.slots.register({
      name: 'shell.overlay',
      id: 'student-companion-overlay',
      locale: NS,
    }, CompanionOverlay))

    const ExamsRoot = withStudyApp(ExamsPanel, studyApp)
    const KnowledgeHomeRoot = withStudyApp(KnowledgeHome, studyApp)
    const LearningSidebarRoot = withStudyApp(LearningSidebar, studyApp)

    scope.slots.inject('main', () => scope.slots.register({
      name: 'main',
      key: EXAM_PANEL_ID,
      locale: EXAM_NS,
      inject: () => ({
        examActions: actions.examActions,
        notify: actions.notify,
        hooks: { navigation: examNavigation },
        onProfile: (sessionId: StudentSessionId) => navigator.openWorkbenchRoute('profile', { sessionId }),
        onMistakes: () => navigator.openKnowledgeSection('mistakes'),
        onManageBooks: () => navigator.openKnowledgeSection('manage'),
      }),
    }, ExamsRoot))

    scope.slots.inject('main', () => scope.slots.register({
      name: 'main',
      key: KNOWLEDGE_PANEL_ID,
      locale: NS,
      inject: () => ({ study: actions.knowledgeGraphAndBank }),
      children: {
        'student.knowledge.textbooks': { kind: 'single', scope: 'root' },
        'student.knowledge.mistakes': { kind: 'single', scope: 'root' },
        'student.knowledge.reading': { kind: 'single', scope: 'root' },
      },
    }, KnowledgeHomeRoot))

    scope.slots.inject('student.knowledge.textbooks', () => scope.slots.register({
      name: 'student.knowledge.textbooks',
      locale: knowledgeNS,
      inject: () => actions.knowledgeShelfProps,
      children: {
        'student.knowledge.tools': { kind: 'single', scope: 'root' },
        'student.mistakes': { kind: 'single', scope: 'root' },
      },
    }, KnowledgeShelf))

    scope.slots.inject('student.knowledge.mistakes', () => scope.slots.register({
      name: 'student.knowledge.mistakes',
      locale: mistakeNS,
      inject: () => ({ mistakeActions: actions.mistakeActions }),
    }, MistakePanel))

    scope.slots.inject('student.knowledge.reading', () => scope.slots.register({
      name: 'student.knowledge.reading',
      locale: READING_NS,
      inject: () => ({
        readingActions: actions.readingActions,
        synthesizeSpeech: actions.synthesizeSpeech,
        draftTutoring: actions.draftTutoring,
        notify: actions.notify,
      }),
    }, ReadingLibraryPanel))

    scope.slots.inject('student.mistakes', () => scope.slots.register({
      name: 'student.mistakes',
      locale: mistakeNS,
      inject: () => ({ mistakeActions: actions.mistakeActions }),
    }, MistakePanel))

    scope.slots.inject('student.desk', () => scope.slots.register({
      name: 'student.desk',
      locale: NS,
      inject: () => actions.deskProps,
    }, LearningSidebarRoot))

    scope.slots.inject('sidebar.panellist', () => scope.slots.register({
      name: 'sidebar.panellist',
      id: KNOWLEDGE_PANEL_ID,
      order: 24,
      label: () => t('menuLibrary'),
      locale: knowledgeNS,
    }, KnowledgeIcon))

    scope.slots.inject('sidebar.panellist', () => scope.slots.register({
      name: 'sidebar.panellist',
      id: EXAM_PANEL_ID,
      order: 25,
      label: () => t('wbExams'),
      locale: EXAM_NS,
    }, ExamIcon))

    scope.slots.inject('student.knowledge.tools', () => scope.slots.register({
      name: 'student.knowledge.tools',
      locale: NS,
      inject: () => ({ textbookActions: actions.textbookActions }),
    }, KnowledgeTools))

    scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({
      name: 'sidebar.right.pane.tab',
      key: '@winterhuan/dsh-study',
      children: { 'student.desk': { kind: 'single', scope: 'root' } },
    }, Sidebar))
  })
}
