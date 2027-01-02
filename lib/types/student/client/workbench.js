import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
/** One right sidebar composes learner-first focus tabs, unified overlays, and a separated parent view. */
import { lazy, Suspense, useEffect, useReducer, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { todayLessons } from "../profile/today.js";
import { recommendedTopic } from "../profile/derive.js";
import { knowledgeAddress, studentResourceAddress } from "./resource.js";
import { profileAddress } from "./profile-resource.js";
import { useResumeUpdates } from "./resume-storage.js";
import { LearningContentView, openOrPrepareCourse } from "./learning-content.js";
import { LearningPanel } from "./learning-panel.js";
import { supportsLocalPractice } from "../practice/eligibility.js";
import { readListeningResume } from "./listening-resume.js";
import { readRecitationResume } from "./recitation-resume.js";
import { requestKnowledgeSection } from "./knowledge-intent.js";
import { clearWorkbenchRouteIntent, readWorkbenchRouteIntent, subscribeWorkbenchRouteIntent } from "./workbench-intent.js";
import { createInitialWorkbenchNavState, currentOverlayFrame, isRewardsSurfaceActive, mapRouteIntentToAction, workbenchNavReducer } from "./workbench-nav.js";
import { nextResume } from "./companion/companion-guide.js";
import { clearCompanionContext, publishCompanionContext, readCompanionPrefs, reportCompanionSignal, subscribeCompanionBus } from "./companion/companion-bus.js";
import { cx } from "./design-system/components/cx.js";
import { WorkbenchHeader } from "./workbench/WorkbenchHeader.js";
import { TodayView } from "./workbench/TodayView.js";
import { ParentWorkbenchView } from "./workbench/ParentWorkbenchView.js";
import { NotebooksView } from "./workbench/NotebooksView.js";
import css from './workbench.module.css';
const LazyCadencePanel = lazy(() => import("./cadence-panel.js").then(mod => ({ default: mod.CadencePanel })));
const LazyPracticeRunner = lazy(() => import("./practice-runner.js").then(mod => ({ default: mod.PracticeRunner })));
const LazyLearningRewards = lazy(() => import("./learning-rewards.js").then(mod => ({ default: mod.LearningRewards })));
function contentValue(value) {
    return !!value && typeof value === 'object' && 'catalog' in value && 'learnerId' in value && 'termId' in value;
}
function LoadingBar({ label }) {
    return _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": label, children: _jsx("span", {}) });
}
/** Session identity resets local navigation and drafts before another learner is rendered. */
export function LearningSidebar(props) {
    return _jsx(Workbench, { ...props }, props.sessionId);
}
function Workbench(props) {
    const { sessionId, visible, useResource, t } = props;
    const defaultWordbookTab = props.vocabulary ? 'english' : props.chineseWordbook ? 'chinese' : 'math';
    const [nav, dispatch] = useReducer(workbenchNavReducer, defaultWordbookTab, createInitialWorkbenchNavState);
    const [libraryOpened, setLibraryOpened] = useState(false);
    const [wordsOpened, setWordsOpened] = useState(false);
    const [refresh, setRefresh] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [courseMessage, setCourseMessage] = useState('');
    const [homeResults, setHomeResults] = useState({});
    const [companionPlacement, setCompanionPlacement] = useState(() => readCompanionPrefs().placement);
    const lock = useRef(false);
    const request = useRef(undefined);
    const overlay = currentOverlayFrame(nav);
    const isParent = nav.mode === 'parent';
    const isToday = !isParent && !overlay && nav.learnerTab === 'today';
    const isNotebooks = !isParent && !overlay && nav.learnerTab === 'notebooks';
    const isRewards = isRewardsSurfaceActive(nav);
    const isPracticeTop = !isParent && overlay?.kind === 'practice';
    const isLibraryTop = !isParent && overlay?.kind === 'library';
    const isCoursesTop = !isParent && overlay?.kind === 'courses';
    const isCadenceTop = !isParent && overlay?.kind === 'cadence';
    const overlayRef = useRef(overlay);
    overlayRef.current = overlay;
    useEffect(() => {
        if (isLibraryTop)
            setLibraryOpened(true);
        if (isNotebooks)
            setWordsOpened(true);
    }, [isLibraryTop, isNotebooks]);
    const courseResource = useResource(visible ? studentResourceAddress(sessionId, { kind: 'learning-content' }) : '');
    const raw = courseResource.value?.data;
    const data = contentValue(raw) ? raw : undefined;
    const topicId = nav.evidenceScope?.kind === 'topic' ? nav.evidenceScope.id : '';
    const evidenceCourseId = nav.evidenceScope?.kind === 'course' ? nav.evidenceScope.id : '';
    const evidenceId = nav.evidenceScope?.kind === 'evidence' ? nav.evidenceScope.id : '';
    const scope = evidenceId ? { evidenceId } : topicId ? { topicId } : evidenceCourseId ? { courseId: evidenceCourseId } : nav.evidenceFilters;
    const profileQuery = isParent ? { weekly: true, offset: nav.evidencePage * 30, ...scope } : { rewardOffset: nav.rewardPage * 20 };
    const profileKey = profileAddress(sessionId, profileQuery);
    const profileResource = useResource(visible ? profileAddress(sessionId, profileQuery, refresh) : '');
    const [cachedProfile, setCachedProfile] = useState();
    useEffect(() => {
        if (profileResource.value)
            setCachedProfile({ key: profileKey, value: profileResource.value });
    }, [profileKey, profileResource.value]);
    const profile = profileResource.value ?? (cachedProfile?.key === profileKey ? cachedProfile.value : undefined);
    const available = courseResource.status === 'live' && !!data && !data.catalog.error;
    const profileAvailable = profileResource.status === 'live' && !!profile;
    const lessons = data?.catalog.lessons.filter(row => row.learnerId === data.learnerId && row.termId === data.termId) ?? [];
    const activeCourses = lessons.filter(row => row.status === 'ready' && profile?.profile.courseProgress?.[row.id] === 'active');
    const course = activeCourses.sort((a, b) => (profile?.profile.courseOpenedAt?.[b.id] ?? 0) - (profile?.profile.courseOpenedAt?.[a.id] ?? 0))[0];
    const pendingCourses = profile
        ? lessons.filter(row => row.status === 'ready' && !profile.profile.courseProgress?.[row.id])
            .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
        : [];
    const preparingCourses = lessons.filter(row => row.status === 'generating' || row.status === 'failed' || row.status === 'unknown');
    const topic = profile && recommendedTopic(profile.topics, profile.profile.fields);
    const reviews = profile?.cadence?.periods.daily.mistakes.filter(item => !item.reviewedInWindow) ?? [];
    async function courseProgress(id, state) {
        if (!profileAvailable || !profile)
            throw new Error(t('wbProfileFailed'));
        await props.profileActions.update(sessionId, { action: 'course-progress', id, state, revision: profile.profile.revision });
        setCourseMessage('');
        setRefresh(value => value + 1);
        props.notify(t('wbSaved'), true);
    }
    const inProgressExams = profile?.examSummary?.inProgress ?? [];
    const primaryExam = inProgressExams[0];
    const recentActivities = profile?.recentActivities?.slice(0, 3) ?? [];
    const courseNeedsResultSync = !!course && course.status === 'ready'
        && (profile?.profile.courseOpenedAt?.[course.id] ?? 0) > (profile?.profile.courseSyncedAt?.[course.id] ?? 0)
        && !homeResults[course.id];
    const needsOnboardingCheck = visible && isToday && !lessons.length && !topic;
    const catalogResource = useResource(needsOnboardingCheck ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '');
    const readyBooks = catalogResource.value?.kind === 'catalog'
        ? catalogResource.value.books.filter(item => item.book.enabled !== false && item.indexState === 'current')
        : undefined;
    const showOnboarding = needsOnboardingCheck && readyBooks !== undefined && readyBooks.length === 0;
    useResumeUpdates();
    const resumeListening = readListeningResume(sessionId, props.workspace);
    const resumeRecitation = readRecitationResume(sessionId, props.workspace);
    const { plan, workbooks } = profile
        ? todayLessons(profile, [...(resumeListening ? [resumeListening] : []), ...(resumeRecitation ? [resumeRecitation] : [])])
        : { plan: [], workbooks: [] };
    const resume = props.startTutoring ? nextResume(sessionId, resumeListening, resumeRecitation) : undefined;
    const [resumeFailed, setResumeFailed] = useState(false);
    const [inlineAction, setInlineAction] = useState();
    const embedded = visible && isToday && (companionPlacement === 'sidebar' || companionPlacement === 'auto');
    const targetKey = JSON.stringify([sessionId, props.workspace, primaryExam?.attemptId, resume, topic?.id, topic?.selection, course?.id]);
    const working = props.running || props.pending;
    const loadingFallback = _jsx(LoadingBar, { label: t('menuLoading') });
    const openManageBooks = () => { requestKnowledgeSection('manage'); props.openKnowledge(); };
    const openMistakesSection = () => { requestKnowledgeSection('mistakes'); props.openKnowledge(); };
    useEffect(() => {
        const sync = () => {
            const intent = readWorkbenchRouteIntent();
            if (!intent)
                return;
            clearWorkbenchRouteIntent(intent);
            setError('');
            dispatch(mapRouteIntentToAction(intent));
        };
        sync();
        return subscribeWorkbenchRouteIntent(sync);
    }, []);
    function showCourse(id) {
        if (lessons.some(row => row.id === id)) {
            setError('');
            dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'courses', courseId: id } });
            return;
        }
        // Older classroom evidence remains usable beyond the recent-course card limit.
        void run(async () => {
            const opened = await props.openLesson(sessionId, id);
            if (opened.status !== 'opened')
                throw new Error(t('classroomUnavailable'));
            props.notify(t('menuPlaying'), true);
            setRefresh(value => value + 1);
        });
    }
    async function run(action) {
        if (lock.current)
            return;
        lock.current = true;
        setBusy(true);
        setError('');
        setResumeFailed(false);
        try {
            await action();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('menuUnavailable'));
        }
        finally {
            lock.current = false;
            setBusy(false);
        }
    }
    async function launchSelection(sid, selection, requestId) {
        if (props.practice && supportsLocalPractice(selection)) {
            setError('');
            dispatch({ type: 'OPEN_PRACTICE', selection });
            return;
        }
        if (!props.startTutoring)
            throw new Error(t('wbSourceChanged'));
        await props.startTutoring(sid, selection, requestId);
    }
    async function dispatchPracticeOrTutoring(selection, allowLocal) {
        if (props.practice && allowLocal) {
            setError('');
            dispatch({ type: 'OPEN_PRACTICE', selection });
            return;
        }
        const key = JSON.stringify(selection);
        if (request.current?.key !== key)
            request.current = { key, id: crypto.randomUUID() };
        await props.startTutoring(sessionId, selection, request.current.id);
        request.current = undefined;
        props.notify(t('wbSent'), true);
    }
    async function escalateToTutor(selection) {
        if (!props.startTutoring)
            throw new Error(t('wbSourceChanged'));
        await props.startTutoring(sessionId, selection, crypto.randomUUID());
        dispatch({ type: 'FINISH_PRACTICE' });
        dispatch({ type: 'GO_TODAY' });
    }
    async function practice(selected, newLesson = false) {
        if (!selected.selection || (!props.startTutoring && !props.practice))
            throw new Error(t('wbSourceChanged'));
        const selection = !newLesson && selected.selection.kind === 'passage'
            ? { ...selected.selection, practice: { ...(selected.conceptId ? { conceptId: selected.conceptId } : {}) } }
            : selected.selection;
        await dispatchPracticeOrTutoring(selection, supportsLocalPractice(selection));
    }
    async function startResume(kind) {
        if (!props.startTutoring && !props.practice)
            return;
        if (kind === 'listening') {
            if (!resumeListening?.indexSha256)
                return;
            if (JSON.stringify(readListeningResume(sessionId, props.workspace)) !== JSON.stringify(resumeListening)) {
                throw new Error(t('compChanged'));
            }
            await dispatchPracticeOrTutoring({
                resumeRevision: resumeListening.revision,
                kind: 'audio',
                bookId: resumeListening.bookId,
                lessonId: resumeListening.lessonId,
                indexSha256: resumeListening.indexSha256,
                audioId: resumeListening.audioId,
                sha256: resumeListening.sha256,
            }, true);
        }
        else {
            if (!resumeRecitation)
                return;
            if (JSON.stringify(readRecitationResume(sessionId, props.workspace)) !== JSON.stringify(resumeRecitation)) {
                throw new Error(t('compChanged'));
            }
            await dispatchPracticeOrTutoring({
                resumeContentSha256: resumeRecitation.contentSha256,
                kind: 'recitation',
                bookId: resumeRecitation.bookId,
                lessonId: resumeRecitation.lessonId,
                indexSha256: resumeRecitation.indexSha256,
            }, true);
        }
    }
    async function openPrimaryCourse() {
        if (course && await openOrPrepareCourse(course, props, sessionId, t))
            setRefresh(value => value + 1);
    }
    function handleCompanionAction(kind, shownKey) {
        if (lock.current || working)
            return;
        if (shownKey !== targetKey) {
            props.notify(t('compChanged'), false);
            return;
        }
        if (!visible && (kind === 'rewards' || kind === 'library'))
            props.openDesk?.();
        if (kind === 'onboarding') {
            openManageBooks();
            return;
        }
        if (kind === 'exam') {
            if (primaryExam && props.openExamAttempt) {
                props.openExamAttempt(primaryExam.sourceSessionId, primaryExam.attemptId);
                return;
            }
            props.openExams?.();
            return;
        }
        if (kind === 'rewards') {
            setError('');
            dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'rewards' });
            return;
        }
        if (kind === 'listening' || kind === 'recitation') {
            void run(async () => {
                const current = nextResume(sessionId, readListeningResume(sessionId, props.workspace), readRecitationResume(sessionId, props.workspace));
                try {
                    if (kind !== current?.kind || JSON.stringify(resume) !== JSON.stringify(current))
                        throw new Error(t('compChanged'));
                    await startResume(kind);
                }
                catch (reason) {
                    if (!visible)
                        props.openDesk?.();
                    setResumeFailed(true);
                    throw reason;
                }
            });
            return;
        }
        if (kind === 'practice' && topic) {
            void run(() => practice(topic));
            return;
        }
        if (kind === 'course' && course) {
            void run(openPrimaryCourse);
            return;
        }
        setError('');
        dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'library' } });
    }
    const companionActionRef = useRef(handleCompanionAction);
    companionActionRef.current = handleCompanionAction;
    const companionSynthRef = useRef(props.synthesizeSpeech);
    companionSynthRef.current = props.synthesizeSpeech;
    useEffect(() => {
        const sync = () => setCompanionPlacement(readCompanionPrefs().placement);
        sync();
        return subscribeCompanionBus(sync);
    }, []);
    const companion = {
        sessionId, visible, embedded, working, busy, targetKey,
        rewardTheme: profile?.rewards.settings.theme, pendingRewards: profile?.rewards.pendingTotal ?? 0, showOnboarding,
        inProgressExamTitle: primaryExam?.title, resumeTitle: resume?.value.title,
        resumeListeningSentence: resume?.kind === 'listening' ? resume.value.index + 1 : undefined,
        resumeRecitationSentence: resume?.kind === 'recitation' ? resume.value.index + 1 : undefined,
        recommendedTopicTitle: topic?.selection && props.startTutoring && profileAvailable ? topic.title : undefined,
        readyCourseTitle: available && course?.status === 'ready' ? course.title : undefined,
        synthesize: companionSynthRef.current ? (req, signal) => companionSynthRef.current(sessionId, req, signal) : undefined,
        onAction: (kind, key) => companionActionRef.current(kind, key),
    };
    useEffect(() => {
        publishCompanionContext(companion);
    }, [sessionId, visible, embedded, working, busy, targetKey, companion.rewardTheme, companion.pendingRewards, showOnboarding, companion.inProgressExamTitle, companion.recommendedTopicTitle, companion.readyCourseTitle]);
    useEffect(() => () => clearCompanionContext(sessionId), [sessionId]);
    const hasAnyNotebook = Boolean(props.vocabulary || props.chineseWordbook || props.mathNotebook);
    const notebookCount = [props.vocabulary, props.chineseWordbook, props.mathNotebook].filter(Boolean).length;
    const notebookTabLabel = notebookCount === 1
        ? t(props.mathNotebook ? 'mathNoteTitle' : props.chineseWordbook ? 'zhWordsTitle' : 'wordsTitle')
        : t('wordbookUnifiedTitle');
    const pendingRewardsCount = profile?.rewards.pendingTotal ?? 0;
    const activeCourseFilterId = overlay?.kind === 'courses' ? (overlay.courseId ?? '') : '';
    return (_jsxs("section", { className: cx('study-surface', css.sidebar, isParent && css.sidebarParent), "aria-label": t('wbTitle'), "data-study-mode": isParent ? 'parent' : 'learner', children: [visible && !embedded && _jsx("div", { "data-companion-slot": "", style: { display: 'contents' } }), _jsx(WorkbenchHeader, { nav: nav, overlay: overlay, isParent: isParent, isPracticeTop: isPracticeTop, learnerName: profile?.profile.fields.name, learnerGrade: profile?.profile.fields.grade, notebookTabLabel: notebookTabLabel, pendingRewardsCount: pendingRewardsCount, error: error, resumeFailed: resumeFailed, onClearError: () => setError(''), dispatch: dispatch, t: t }), isToday && (_jsx(TodayView, { sessionId: sessionId, embedded: embedded, companion: companion, inlineAction: inlineAction, onInlineAction: setInlineAction, showOnboarding: showOnboarding, openManageBooks: openManageBooks, inProgressExams: inProgressExams, primaryExam: primaryExam, openExams: props.openExams, openExamAttempt: props.openExamAttempt, openReadingLibrary: props.openReadingLibrary, resume: resume, resumeListening: resumeListening, resumeRecitation: resumeRecitation, course: course, courseNeedsResultSync: courseNeedsResultSync, pendingCourses: pendingCourses, preparingCourses: preparingCourses, lessons: lessons, plan: plan, workbooks: workbooks, reviews: reviews, topic: topic, recentActivities: recentActivities, profile: profile, data: data, courseResourceStatus: courseResource.status, loadingFallback: loadingFallback, available: available, profileAvailable: profileAvailable, busy: busy, working: working, courseMessage: courseMessage, homeResults: homeResults, playback: props, onSetCourseMessage: setCourseMessage, onSetHomeResults: setHomeResults, onRefresh: () => setRefresh(value => value + 1), run: run, startResume: startResume, openPrimaryCourse: openPrimaryCourse, courseProgress: courseProgress, showCourse: showCourse, practice: practice, dispatch: dispatch, t: t })), isCoursesTop && (_jsxs(_Fragment, { children: [_jsx("h2", { children: t('wbCourses') }), _jsx(LearningContentView, { ...props, profile: profile?.profile, onProgress: courseProgress, onOpened: () => setRefresh(value => value + 1), data: data && activeCourseFilterId ? { ...data, catalog: { ...data.catalog, lessons: lessons.filter(row => row.id === activeCourseFilterId) } } : data, available: available, working: working, showEvidence: id => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'course', id } }) })] })), isCadenceTop && profile?.cadence && (_jsx(Suspense, { fallback: loadingFallback, children: _jsx(LazyCadencePanel, { sessionId: sessionId, data: profile.cadence, learnerGrade: profile.profile.fields.grade, ...(nav.cadencePeriod ? { initialPeriod: nav.cadencePeriod } : {}), ...(props.cadenceActions ? { actions: props.cadenceActions } : {}), onPractice: selection => launchSelection(sessionId, selection, crypto.randomUUID()), ...(props.openKnowledgeLesson ? { onOpenLesson: (bookId, lessonId) => props.openKnowledgeLesson(sessionId, bookId, lessonId) } : {}), ...(props.openReadingLibrary ? { onOpenReadingLibrary: props.openReadingLibrary } : {}), onOpenNotebooks: tab => dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'notebooks', ...(tab ? { wordbookTab: tab } : {}) }), onDraftTutor: prompt => props.draftTutoring(sessionId, prompt), onRefresh: () => setRefresh(value => value + 1), notify: props.notify, t: t, busy: busy || working }, nav.cadencePeriod ?? profile.cadence.recommendedPeriod) })), nav.activePractice && props.practice && (_jsx("div", { hidden: !isPracticeTop, children: _jsx(Suspense, { fallback: loadingFallback, children: _jsx(LazyPracticeRunner, { sessionId: sessionId, workspace: props.workspace, selection: nav.activePractice.selection, actions: props.practice, escalateToTutor: escalateToTutor, synthesizeSpeech: props.synthesizeSpeech, openKnowledgeLesson: props.openKnowledgeLesson, onDone: () => { dispatch({ type: 'FINISH_PRACTICE' }); dispatch({ type: 'GO_TODAY' }); }, onRecorded: () => setRefresh(value => value + 1), notify: props.notify, rewardTheme: profile?.rewards.settings.theme, onOpenRewards: () => dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'rewards' }), t: t }, nav.activePractice.selectionKey) }) })), libraryOpened && (props.startTutoring || props.practice) && (_jsx("div", { hidden: !isLibraryTop, children: _jsx(LearningPanel, { ...props, visible: visible && isLibraryTop, working: working, startTutoring: launchSelection, done: () => { if (overlayRef.current?.kind === 'library')
                        dispatch({ type: 'GO_TODAY' }); }, openCourse: showCourse }) })), isParent && (_jsx(ParentWorkbenchView, { sessionId: sessionId, nav: nav, profile: profile, profileAvailable: profileAvailable, topicId: topicId, evidenceCourseId: evidenceCourseId, evidenceId: evidenceId, profileActions: props.profileActions, openKnowledge: props.openKnowledge, openKnowledgeLesson: props.openKnowledgeLesson, openExams: props.openExams, openExamAttempt: props.openExamAttempt, openMistakes: openMistakesSection, openManageBooks: openManageBooks, synthesizeSpeech: props.synthesizeSpeech, exportExplainerMp4: props.exportExplainerMp4, practice: practice, showCourse: showCourse, notify: props.notify, dispatch: dispatch, t: t })), isRewards && (_jsx(Suspense, { fallback: loadingFallback, children: _jsx(LazyLearningRewards, { entry: nav.rewardEntry, data: profile?.rewards, available: profileAvailable, visible: visible && isRewards, ...(props.synthesizeSpeech ? { synthesizeSpeech: (req, signal) => props.synthesizeSpeech(sessionId, req, signal) } : {}), onLaunchSubject: subject => {
                        const hasNotebook = subject === 'math' ? Boolean(props.mathNotebook) : subject === 'chinese' ? Boolean(props.chineseWordbook) : Boolean(props.vocabulary);
                        if (hasNotebook) {
                            dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'notebooks', wordbookTab: subject });
                            return;
                        }
                        dispatch({ type: 'PUSH_OVERLAY', frame: { kind: profile?.cadence ? 'cadence' : 'library' } });
                    }, command: async (input) => {
                        const result = await props.rewardCommand(sessionId, input);
                        if (input.action === 'claim' && result.added)
                            reportCompanionSignal(sessionId, 'celebrating');
                        return result;
                    }, evidence: id => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'evidence', id } }), home: () => dispatch({ type: 'GO_TODAY' }), refresh: () => setRefresh(value => value + 1), page: nav.rewardPage, setPage: nextPage => dispatch({ type: 'SET_REWARD_PAGE', page: nextPage }), notify: props.notify, t: t }) })), wordsOpened && hasAnyNotebook && (_jsx(NotebooksView, { sessionId: sessionId, visible: visible, isNotebooks: isNotebooks, useResource: useResource, wordbookTab: nav.wordbookTab, onSelectWordbookTab: tab => dispatch({ type: 'SET_WORDBOOK_TAB', tab }), profile: profile, vocabulary: props.vocabulary, chineseWordbook: props.chineseWordbook, mathNotebook: props.mathNotebook, canStartTutoring: Boolean(props.startTutoring || props.practice), launchSelection: launchSelection, openKnowledgeLesson: props.openKnowledgeLesson, openExams: props.openExams, synthesizeSpeech: props.synthesizeSpeech, loadingFallback: loadingFallback, notify: props.notify, t: t })), isNotebooks && !hasAnyNotebook && _jsx("p", { className: css.notice, children: t('wordbookUnifiedHelp') }), working && _jsx("p", { className: css.notice, role: "status", children: t('contentPreparing') }), courseResource.failure && _jsx("p", { role: "alert", children: courseResource.failure.message }), !data && courseResource.status === 'live' && (_jsx("p", { role: "alert", children: t(courseResource.value?.status === 'missing' ? 'setupFirst' : 'contentInvalid') })), profileResource.failure && (_jsxs("p", { role: "alert", children: [profileResource.failure.message, _jsx(Button, { size: "sm", variant: "ghost", onClick: () => setRefresh(value => value + 1), children: t('wbRefresh') })] })), profile?.partial && _jsx("p", { role: "status", children: t('recentPartial') })] }));
}
//# sourceMappingURL=workbench.js.map