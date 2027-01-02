import { jsx as _jsx } from "react/jsx-runtime";
/** Client plugin composition root registering Study locales, slots, panels, and overlays with DSH. */
import { lazy, Suspense, useEffect } from 'react';
import { IconChecklistOutlineRegular, IconLayersOutlineRegular, IconPlayOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store';
import { NS, zh, en } from "../locales.js";
import { NS as mistakeNS, zh as mistakeZh, en as mistakeEn } from "../mistakes-copy.js";
import { NS as knowledgeNS, zh as knowledgeZh, en as knowledgeEn } from "../knowledge/copy.js";
import { EXAM_NS, examEn, examZh } from "../exams-copy.js";
import { READING_NS, readingEn, readingZh } from "../reading-copy.js";
import { registerModeTab } from "../mode.js";
import { registerOpenmaicSettings } from "../openmaic-settings.js";
import { registerTeachingAids } from "../teaching-aids.js";
import { registerTutoringAudio } from "../tutoring-audio.js";
import { registerTutoringRecitation } from "../tutoring-recitation.js";
import { mountStudentResource } from "../resource.js";
import { LearningSidebar, KnowledgeHome } from "../learning-content.js";
import { CompanionOverlay } from "../companion/CompanionOverlay.js";
import { isStudentTaskSession } from "../../task-session.js";
import { createStudyNavigator, readExamNavigation, subscribeExamNavigation } from "../platform/navigation/navigator.js";
import { createStudyToastController } from "../platform/toast/store.js";
import { createSessionHelpers, createStudyActions } from "./actions.js";
import { StudyAppProvider, StudyToastOverlay } from "./StudyProvider.js";
function lazySlot(load) {
    const Target = lazy(load);
    return function LazySlot(props) {
        return (_jsx(Suspense, { fallback: null, children: _jsx(Target, { ...props }) }));
    };
}
const ExamsPanel = lazySlot(async () => ({ default: (await import("../exams-view.js")).ExamsPage }));
const MistakePanel = lazySlot(async () => ({ default: (await import("../mistakes-view.js")).MistakePanel }));
const KnowledgeShelf = lazySlot(async () => ({ default: (await import("../knowledge/library.js")).KnowledgeShelf }));
const TextbookLibrary = lazySlot(async () => ({ default: (await import("../textbooks-view.js")).TextbookLibrary }));
const ReadingLibraryPanel = lazySlot(async () => ({ default: (await import("../reading-library.js")).ReadingLibrary }));
export const name = 'student';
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
];
export const KNOWLEDGE_PANEL_ID = 'student-knowledge';
export const EXAM_PANEL_ID = 'student-exams';
function KnowledgeIcon({ size }) {
    return _jsx(IconLayersOutlineRegular, { size: size });
}
function ExamIcon({ size }) {
    return _jsx(IconChecklistOutlineRegular, { size: size });
}
function KnowledgeTools({ sessionId, t, textbookActions, pairing, hiddenBookIds, }) {
    return (_jsx("div", { className: "student-desk student-knowledge-tools study-surface", children: _jsx(TextbookLibrary, { api: textbookActions(sessionId), t: t, scope: sessionId, pairing: pairing, hiddenBookIds: hiddenBookIds }) }));
}
function Sidebar({ sessionId, useTabInfo, useSession, useSessions, renderSlot, }) {
    const preset = useSessions(state => state.byId[sessionId]?.projectionValues?.agentPreset);
    const { tab } = useTabInfo();
    useEffect(() => {
        if (typeof preset === 'string' && preset !== 'student')
            tab.actions.close();
    }, [preset, tab.actions]);
    const session = useSession(snapshot => snapshot);
    const workspace = useSessions(state => state.byId[sessionId]?.cwd);
    return preset === 'student'
        ? renderSlot('student.desk', {
            sessionId,
            workspace,
            visible: tab.visible,
            running: !!session.running,
            pending: session.pendingSubmissions.length > 0 || session.awaitingFirstTurn,
        })
        : null;
}
function withStudyApp(Component, studyApp) {
    return function StudySlotRoot(props) {
        return (_jsx(StudyAppProvider, { value: studyApp, children: _jsx(Component, { ...props }) }));
    };
}
/** Register the Study workbench, Knowledge Library, Exams, and overlays inside DSH. */
export async function apply(context) {
    await mountStudentResource(context);
    // Completed workers remain discoverable in their background project.
    context.remote.$on('api-session/removed', id => {
        if (isStudentTaskSession(id)) {
            void context.sessions.refresh().catch(error => context.logger.warn(`Student session list refresh failed: ${String(error)}`));
        }
    });
    registerOpenmaicSettings(context);
    context.effect(() => {
        const offs = [
            context.locale.register(mistakeNS, { zh: mistakeZh, en: mistakeEn }),
            context.locale.register(NS, { zh, en }),
            context.locale.register(knowledgeNS, { zh: knowledgeZh, en: knowledgeEn }),
            context.locale.register(EXAM_NS, { zh: examZh, en: examEn }),
            context.locale.register(READING_NS, { zh: readingZh, en: readingEn }),
        ];
        return () => {
            for (const off of offs)
                off();
        };
    }, 'student: dictionaries');
    const t = context.locale.bind(NS);
    context.effect(() => registerModeTab(context, {
        id: '@winterhuan/dsh-study',
        kind: 'student',
        keepMounted: true,
        title: () => t('title'),
        guide: [{ id: 'student', order: 24, title: () => t('title'), description: () => t('description'), icon: IconPlayOutlineRegular }],
    }), 'student: sidebar');
    context.inject(['remote.student', 'remote.studentOpenmaicPlayback', 'remote.studentProfile'], scope => {
        const toast = createStudyToastController();
        const examNavigation = createSnapshotStore({ sequence: 0 });
        scope.effect(() => subscribeExamNavigation(() => {
            const intent = readExamNavigation();
            if (!intent)
                return;
            examNavigation.set({
                sequence: examNavigation.getSnapshot().sequence + 1,
                ...(intent.sessionId ? { sessionId: intent.sessionId } : {}),
                ...(intent.attemptId ? { attemptId: intent.attemptId } : {}),
                ...(intent.versionId ? { versionId: intent.versionId } : {}),
            });
        }), 'student: exam navigation bridge');
        const sessionHelpers = createSessionHelpers(scope);
        const selectKnowledgePanel = () => scope.layout.selectPanel(KNOWLEDGE_PANEL_ID);
        const selectExamsPanel = () => scope.layout.selectPanel(EXAM_PANEL_ID);
        const openWorkbenchTab = () => scope.sidebarRight.openTab('student');
        const navigator = createStudyNavigator({
            selectKnowledgePanel,
            selectExamsPanel,
            openWorkbenchTab,
            openSession: sessionHelpers.openSession,
        });
        const actions = createStudyActions(scope, {
            navigator,
            toast,
            selectKnowledgePanel,
            openWorkbenchTab,
            ...sessionHelpers,
        });
        const studyApp = { navigator, toast, actions };
        registerTutoringAudio(scope, actions.synthesizeSpeech);
        registerTutoringRecitation(scope, actions.synthesizeSpeech);
        registerTeachingAids(scope, actions.draftTutoring, actions.synthesizeSpeech, actions.exportExplainerMp4);
        scope.slots.inject('shell.overlay', () => scope.slots.register({
            name: 'shell.overlay',
            id: 'student-mistakes-toast',
            inject: () => ({ hooks: { notice: toast.store }, dismiss: toast.dismiss }),
        }, StudyToastOverlay));
        scope.slots.inject('shell.overlay', () => scope.slots.register({
            name: 'shell.overlay',
            id: 'student-companion-overlay',
            locale: NS,
        }, CompanionOverlay));
        const ExamsRoot = withStudyApp(ExamsPanel, studyApp);
        const KnowledgeHomeRoot = withStudyApp(KnowledgeHome, studyApp);
        const LearningSidebarRoot = withStudyApp(LearningSidebar, studyApp);
        scope.slots.inject('main', () => scope.slots.register({
            name: 'main',
            key: EXAM_PANEL_ID,
            locale: EXAM_NS,
            inject: () => ({
                examActions: actions.examActions,
                notify: actions.notify,
                hooks: { navigation: examNavigation },
                onProfile: (sessionId) => navigator.openWorkbenchRoute('profile', { sessionId }),
                onMistakes: () => navigator.openKnowledgeSection('mistakes'),
                onManageBooks: () => navigator.openKnowledgeSection('manage'),
            }),
        }, ExamsRoot));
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
        }, KnowledgeHomeRoot));
        scope.slots.inject('student.knowledge.textbooks', () => scope.slots.register({
            name: 'student.knowledge.textbooks',
            locale: knowledgeNS,
            inject: () => actions.knowledgeShelfProps,
            children: {
                'student.knowledge.tools': { kind: 'single', scope: 'root' },
                'student.mistakes': { kind: 'single', scope: 'root' },
            },
        }, KnowledgeShelf));
        scope.slots.inject('student.knowledge.mistakes', () => scope.slots.register({
            name: 'student.knowledge.mistakes',
            locale: mistakeNS,
            inject: () => ({ mistakeActions: actions.mistakeActions }),
        }, MistakePanel));
        scope.slots.inject('student.knowledge.reading', () => scope.slots.register({
            name: 'student.knowledge.reading',
            locale: READING_NS,
            inject: () => ({
                readingActions: actions.readingActions,
                synthesizeSpeech: actions.synthesizeSpeech,
                draftTutoring: actions.draftTutoring,
                notify: actions.notify,
            }),
        }, ReadingLibraryPanel));
        scope.slots.inject('student.mistakes', () => scope.slots.register({
            name: 'student.mistakes',
            locale: mistakeNS,
            inject: () => ({ mistakeActions: actions.mistakeActions }),
        }, MistakePanel));
        scope.slots.inject('student.desk', () => scope.slots.register({
            name: 'student.desk',
            locale: NS,
            inject: () => actions.deskProps,
        }, LearningSidebarRoot));
        scope.slots.inject('sidebar.panellist', () => scope.slots.register({
            name: 'sidebar.panellist',
            id: KNOWLEDGE_PANEL_ID,
            order: 24,
            label: () => t('menuLibrary'),
            locale: knowledgeNS,
        }, KnowledgeIcon));
        scope.slots.inject('sidebar.panellist', () => scope.slots.register({
            name: 'sidebar.panellist',
            id: EXAM_PANEL_ID,
            order: 25,
            label: () => t('wbExams'),
            locale: EXAM_NS,
        }, ExamIcon));
        scope.slots.inject('student.knowledge.tools', () => scope.slots.register({
            name: 'student.knowledge.tools',
            locale: NS,
            inject: () => ({ textbookActions: actions.textbookActions }),
        }, KnowledgeTools));
        scope.slots.inject('sidebar.right.pane.tab', () => scope.slots.register({
            name: 'sidebar.right.pane.tab',
            key: '@winterhuan/dsh-study',
            children: { 'student.desk': { kind: 'single', scope: 'root' } },
        }, Sidebar));
    });
}
//# sourceMappingURL=register.js.map