import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** One right sidebar composes learner-first focus tabs, unified overlays, and a separated parent view. */
import { lazy, Suspense, useEffect, useReducer, useRef, useState } from 'react';
import { Button, IconLayersOutlineRegular, IconPlayOutlineRegular, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { todayLessons } from "../profile/today.js";
import { recommendedTopic } from "../profile/derive.js";
import { knowledgeAddress, studentResourceAddress } from "./resource.js";
import { profileAddress } from "./profile-resource.js";
import { useResumeUpdates } from "./resume-storage.js";
import { LearningContentView, COURSE_STATUS_KEYS, classroomAnswersSchema, openOrPrepareCourse } from "./learning-content.js";
import { LearningPanel } from "./learning-panel.js";
import { LearningRewards } from "./learning-rewards.js";
import { LearningProfile, activityLabel, statusLabel } from "./learning-profile.js";
import { supportsLocalPractice } from "../practice/eligibility.js";
import { CadenceStrip } from "./cadence-entry.js";
import { readListeningResume } from "./listening-resume.js";
import { readRecitationResume } from "./recitation-resume.js";
import { requestKnowledgeLesson, requestKnowledgeSection } from "./knowledge-intent.js";
import { clearWorkbenchRouteIntent, readWorkbenchRouteIntent, subscribeWorkbenchRouteIntent } from "./workbench-intent.js";
import { createInitialWorkbenchNavState, currentOverlayFrame, isRewardsSurfaceActive, mapRouteIntentToAction, workbenchNavReducer } from "./workbench-nav.js";
import { nextResume } from "./companion/companion-guide.js";
import { CompanionStage } from "./companion/CompanionStage.js";
import { clearCompanionContext, publishCompanionContext, readCompanionPrefs, reportCompanionSignal, subscribeCompanionBus } from "./companion/companion-bus.js";
import { tutoringPrompt } from "./prompts.js";
import css from './workbench.module.css';
const LazyCadencePanel = lazy(() => import("./cadence-panel.js").then(mod => ({ default: mod.CadencePanel })));
const LazyPracticeRunner = lazy(() => import("./practice-runner.js").then(mod => ({ default: mod.PracticeRunner })));
const LazyVocabularyPanel = lazy(() => import("./vocabulary-panel.js").then(mod => ({ default: mod.VocabularyPanel })));
const LazyChineseWordbookPanel = lazy(() => import("./chinese-wordbook-panel.js").then(mod => ({ default: mod.ChineseWordbookPanel })));
const LazyMathNotebookPanel = lazy(() => import("./math-notebook-panel.js").then(mod => ({ default: mod.MathNotebookPanel })));
function contentValue(value) {
    return !!value && typeof value === 'object' && 'catalog' in value && 'learnerId' in value && 'termId' in value;
}
function LoadingBar({ label }) {
    return _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": label, children: _jsx("span", {}) });
}
/** Session identity resets local navigation and drafts before another learner is rendered. */
export function LearningSidebar(props) { return _jsx(Workbench, { ...props }, props.sessionId); }
function Workbench(props) {
    const { sessionId, visible, useResource, t } = props;
    const defaultWordbookTab = props.vocabulary ? 'english' : props.chineseWordbook ? 'chinese' : 'math';
    const [nav, dispatch] = useReducer(workbenchNavReducer, defaultWordbookTab, createInitialWorkbenchNavState);
    const [libraryOpened, setLibraryOpened] = useState(false), [wordsOpened, setWordsOpened] = useState(false);
    const [refresh, setRefresh] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState(''), [courseMessage, setCourseMessage] = useState('');
    const [homeResults, setHomeResults] = useState({});
    const [companionPlacement, setCompanionPlacement] = useState(() => readCompanionPrefs().placement);
    const lock = useRef(false), request = useRef(undefined);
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
    const pendingCourses = profile ? lessons.filter(row => row.status === 'ready' && !profile.profile.courseProgress?.[row.id])
        .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)) : [];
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
    const awaitingExams = profile?.examSummary?.awaitingReview ?? [];
    const primaryExam = inProgressExams[0];
    const recentActivities = profile?.recentActivities?.slice(0, 3) ?? [];
    const summary = profile?.sessionSummary;
    const courseNeedsResultSync = !!course && course.status === 'ready' && (profile?.profile.courseOpenedAt?.[course.id] ?? 0) > (profile?.profile.courseSyncedAt?.[course.id] ?? 0) && !homeResults[course.id];
    const needsOnboardingCheck = visible && isToday && !lessons.length && !topic;
    const catalogResource = useResource(needsOnboardingCheck ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '');
    const readyBooks = catalogResource.value?.kind === 'catalog' ? catalogResource.value.books.filter(item => item.book.enabled !== false && item.indexState === 'current') : undefined;
    const showOnboarding = needsOnboardingCheck && readyBooks !== undefined && readyBooks.length === 0;
    useResumeUpdates();
    const resumeListening = readListeningResume(sessionId, props.workspace);
    const resumeRecitation = readRecitationResume(sessionId, props.workspace);
    const { plan, workbooks } = profile ? todayLessons(profile, [...(resumeListening ? [resumeListening] : []), ...(resumeRecitation ? [resumeRecitation] : [])]) : { plan: [], workbooks: [] };
    const resume = props.startTutoring ? nextResume(sessionId, resumeListening, resumeRecitation) : undefined;
    const [resumeFailed, setResumeFailed] = useState(false), [inlineAction, setInlineAction] = useState();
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
        const selection = !newLesson && selected.selection.kind === 'passage' ? { ...selected.selection, practice: { ...(selected.conceptId ? { conceptId: selected.conceptId } : {}) } } : selected.selection;
        await dispatchPracticeOrTutoring(selection, supportsLocalPractice(selection));
    }
    async function startResume(kind) {
        if (!props.startTutoring && !props.practice)
            return;
        if (kind === 'listening') {
            if (!resumeListening?.indexSha256)
                return;
            if (JSON.stringify(readListeningResume(sessionId, props.workspace)) !== JSON.stringify(resumeListening))
                throw new Error(t('compChanged'));
            await dispatchPracticeOrTutoring({ resumeRevision: resumeListening.revision, kind: 'audio', bookId: resumeListening.bookId, lessonId: resumeListening.lessonId, indexSha256: resumeListening.indexSha256, audioId: resumeListening.audioId, sha256: resumeListening.sha256 }, true);
        }
        else {
            if (!resumeRecitation)
                return;
            if (JSON.stringify(readRecitationResume(sessionId, props.workspace)) !== JSON.stringify(resumeRecitation))
                throw new Error(t('compChanged'));
            await dispatchPracticeOrTutoring({ resumeContentSha256: resumeRecitation.contentSha256, kind: 'recitation', bookId: resumeRecitation.bookId, lessonId: resumeRecitation.lessonId, indexSha256: resumeRecitation.indexSha256 }, true);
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
    const primaryTabs = [
        { tab: 'today', label: t('wbTabToday') },
        { tab: 'notebooks', label: notebookTabLabel },
        { tab: 'rewards', label: t('wbTabRewards'), ...(pendingRewardsCount > 0 ? { badge: pendingRewardsCount } : {}) },
    ];
    return _jsxs("section", { className: css.sidebar, "aria-label": t('wbTitle'), children: [visible && !embedded && _jsx("div", { "data-companion-slot": "", style: { display: 'contents' } }), !isParent ? (_jsxs("header", { className: css.topBar, children: [_jsxs("div", { className: css.identityRow, children: [_jsx("h2", { children: profile?.profile.fields.name || t('wbLearner') }), profile?.profile.fields.grade && _jsx("small", { children: profile.profile.fields.grade })] }), _jsx(Button, { size: "sm", variant: "ghost", "aria-label": t('wbProfile'), onClick: () => { setError(''); dispatch({ type: 'ENTER_PARENT', scope: null }); }, children: t('wbParentEntry') })] })) : (_jsxs("header", { className: `${css.topBar} ${css.topBarParent}`, children: [_jsxs("div", { className: css.identityRow, children: [_jsx("span", { className: `${css.badge} ${css.badgeWarn}`, children: t('wbParentMode') }), _jsx("h2", { children: profile?.profile.fields.name || t('wbLearner') })] }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "ghost", onClick: () => { setError(''); dispatch({ type: 'POP_BACK' }); }, children: t('wbBack') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { setError(''); dispatch({ type: 'EXIT_PARENT' }); }, children: t('wbExitParent') })] })] })), !isParent && overlay && (_jsxs("header", { className: css.header, children: [_jsx(Button, { size: "sm", variant: "ghost", onClick: () => { setError(''); dispatch({ type: 'POP_BACK' }); }, children: t('wbBack') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => { setError(''); dispatch({ type: 'GO_TODAY' }); }, children: t('wbHome') })] })), !isParent && !overlay && (_jsx("nav", { className: css.primaryTabs, "aria-label": t('wbNavLabel'), children: primaryTabs.map(item => (_jsxs("button", { type: "button", className: `${css.primaryTab} ${nav.learnerTab === item.tab ? css.primaryTabActive : ''}`, "aria-current": nav.learnerTab === item.tab ? 'page' : undefined, onClick: () => { setError(''); dispatch({ type: 'SWITCH_LEARNER_TAB', tab: item.tab }); }, children: [item.label, item.badge !== undefined && _jsx("span", { className: css.primaryTabBadge, children: item.badge })] }, item.tab))) })), nav.activePractice && !isPracticeTop && (_jsxs("div", { className: css.draftBar, role: "status", children: [_jsx("strong", { children: t('wbDraftPaused') }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "primary", onClick: () => dispatch({ type: 'RESUME_PRACTICE' }), children: t('wbDraftResume') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => dispatch({ type: 'FINISH_PRACTICE' }), children: t('wbDraftDiscard') })] })] })), nav.pendingPracticeSwitch && (_jsx("div", { className: `${css.draftBar} ${css.draftBarWarn}`, role: "alertdialog", "aria-label": t('wbPracticeSwitchTitle'), children: _jsxs("div", { className: css.section, children: [_jsx("strong", { children: t('wbPracticeSwitchTitle') }), _jsx("small", { children: t('wbPracticeSwitchBody') }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "primary", onClick: () => dispatch({ type: 'CONFIRM_PRACTICE_SWITCH', choice: 'keep' }), children: t('wbPracticeSwitchKeep') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => dispatch({ type: 'CONFIRM_PRACTICE_SWITCH', choice: 'replace' }), children: t('wbPracticeSwitchConfirm') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => dispatch({ type: 'CONFIRM_PRACTICE_SWITCH', choice: 'cancel' }), children: t('wbPracticeSwitchCancel') })] })] }) })), error && _jsxs("div", { className: css.notice, role: "alert", children: [error, resumeFailed && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'library' } }), children: t('wbLibrary') })] }), isToday && _jsxs("div", { className: css.stack, "data-study-home": "", children: [embedded && _jsx(CompanionStage, { ...companion, onInlineAction: setInlineAction, t: t }), showOnboarding && _jsxs("article", { className: css.onboardingCard, "aria-label": t('wbStartTitle'), children: [_jsx("h3", { children: t('wbStartTitle') }), _jsx("p", { children: t('wbStartHelp') }), _jsxs("ol", { className: css.onboardingSteps, children: [_jsx("li", { children: t('wbStartStep1') }), _jsx("li", { children: t('wbStartStep2') }), _jsx("li", { children: t('wbStartStep3') })] }), inlineAction !== 'onboarding' && _jsx(Button, { variant: "primary", size: "sm", onClick: openManageBooks, children: t('wbStartImport') })] }), inProgressExams.length > 0 && _jsxs("section", { className: css.section, "aria-label": t('wbExamTodoTitle'), children: [_jsxs("header", { className: css.between, children: [_jsx("h3", { children: t('wbExamTodoTitle') }), props.openExams && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => props.openExams?.(), children: t('wbExams') })] }), inProgressExams.slice(0, 2).map(item => _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: item.title }), _jsx("span", { className: css.badge, children: item.code })] }), (inlineAction !== 'exam' || item !== primaryExam) && props.openExamAttempt && _jsx(Button, { size: "sm", variant: "primary", onClick: () => props.openExamAttempt(item.sourceSessionId, item.attemptId), children: t('wbExamContinue') })] }, item.attemptId))] }), (course || (resume && inlineAction !== resume.kind) || (resumeListening?.indexSha256 && resumeRecitation && props.startTutoring)) && _jsxs("section", { className: css.section, children: [_jsx("h3", { children: t('wbContinue') }), inlineAction !== 'listening' && resumeListening && props.startTutoring && resumeListening.indexSha256 && _jsxs(Button, { variant: "outline", className: css.choice, disabled: busy || working, onClick: () => void run(() => startResume('listening')), children: [_jsx("strong", { children: t('listeningResume').replace('{n}', String(resumeListening.index + 1)) }), resumeListening.title && _jsx("small", { children: resumeListening.title })] }), inlineAction !== 'recitation' && resumeRecitation && props.startTutoring && _jsxs(Button, { variant: "outline", className: css.choice, disabled: busy || working, onClick: () => void run(() => startResume('recitation')), children: [_jsx("strong", { children: t('reciteResume').replace('{n}', String(resumeRecitation.index + 1)) }), resumeRecitation.title && _jsx("small", { children: resumeRecitation.title })] }), course && _jsxs("article", { className: css.continueCard, children: [_jsxs("div", { className: css.between, children: [_jsxs("small", { children: [t('contentCourses'), course.subject ? ' · ' + t(course.subject) : ''] }), _jsx("span", { className: css.badge, children: t('wbActive') })] }), _jsx("h2", { children: course.title }), course.audioTitles?.length ? _jsx("small", { children: t('wbCourseAudio').replace('{n}', String(course.audioTitles.length)) }) : null, courseNeedsResultSync && _jsx("p", { className: css.notice, role: "status", children: t('wbCourseResultsPending') }), course.error && _jsx("p", { role: "alert", children: course.error }), course.warning && _jsx("p", { role: "status", children: course.warning }), _jsxs("div", { className: css.filters, children: [inlineAction !== 'course' && _jsxs(Button, { variant: "primary", disabled: !available || busy, onClick: () => void run(openPrimaryCourse), children: [_jsx(IconPlayOutlineRegular, {}), t('wbResume')] }), _jsx(Button, { size: "sm", variant: "outline", disabled: !profileAvailable || busy, onClick: () => void run(() => courseProgress(course.id, 'done')), children: t('wbCourseDone') }), props.readResult && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(async () => {
                                                    setCourseMessage('');
                                                    const { answers, cached } = classroomAnswersSchema.parse(await props.readResult(sessionId, course.id));
                                                    setHomeResults(previous => ({ ...previous, [course.id]: answers }));
                                                    if (cached)
                                                        setCourseMessage(t('contentCached'));
                                                }), children: t('contentAnswers') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: !available || busy, onClick: () => props.draftTutoring(sessionId, tutoringPrompt(t, course)), children: t('tutorCourseAction') })] }), props.readResult && !homeResults[course.id] && !courseNeedsResultSync && _jsx("small", { children: t('wbCourseResultsHint') }), courseMessage && _jsx("p", { role: "status", children: courseMessage }), homeResults[course.id] && _jsxs("div", { className: css.section, children: [_jsx(Button, { size: "sm", variant: "ghost", onClick: () => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'course', id: course.id } }), children: t('wbEvidence') }), homeResults[course.id].length === 0 && _jsx("p", { children: t('contentNoResults') }), homeResults[course.id].map(answer => _jsxs("div", { className: css.evidence, children: [_jsx("p", { children: answer.question }), _jsxs("small", { children: [t('contentAnswer'), ": ", Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer] }), _jsxs("small", { children: [t('contentScore'), ": ", answer.grade ?? t('contentPending'), answer.feedback && ' · ' + answer.feedback] }), _jsx(Button, { variant: "outline", size: "sm", disabled: !available || busy, onClick: () => props.draftTutoring(sessionId, tutoringPrompt(t, course, answer)), children: t('tutorQuestionAction') })] }, answer.id))] })] })] }), !!(pendingCourses.length || preparingCourses.length) && _jsxs("section", { className: css.section, children: [_jsx("h3", { children: t('contentCourses') }), [...pendingCourses, ...preparingCourses].map(item => _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: item.title }), _jsx("span", { className: css.badge, children: t(item.status === 'ready' ? 'wbUnmarked' : COURSE_STATUS_KEYS[item.status]) })] }), item.error && _jsx("p", { role: "alert", children: item.error }), item.warning && _jsx("p", { role: "status", children: item.warning }), item.status === 'unknown' || (item.status === 'failed' && !item.retryable)
                                        ? _jsx(Button, { size: "sm", variant: "outline", onClick: () => showCourse(item.id), children: t('wbCourses') })
                                        : _jsx(Button, { size: "sm", variant: item.status === 'ready' ? 'primary' : 'outline', disabled: !available || busy, onClick: () => void run(async () => {
                                                if (await openOrPrepareCourse(item, props, sessionId, t))
                                                    setRefresh(value => value + 1);
                                            }), children: t(item.status === 'ready' ? 'wbStartCourse' : item.status === 'failed' ? 'contentRetryStep' : 'openmaicQuery') })] }, item.id))] }), !!plan.length && _jsxs("section", { className: css.section, children: [_jsx("h3", { children: t('wbPlanTitle') }), plan.map(({ lesson, reason }) => _jsxs("article", { className: css.card, children: [_jsxs("small", { children: [lesson.textbook?.title, " \u00B7 ", t(reason === 'assigned' ? 'wbAssigned' : reason === 'school' ? 'wbProgressSuggestionTitle' : 'wbNextLesson')] }), _jsx("h2", { children: lesson.title }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { variant: "outline", disabled: !profileAvailable || busy || working, onClick: () => void run(() => practice(lesson, true)), children: t('wbStartLessonAction') }), lesson.selection?.kind === 'passage' && props.openKnowledgeLesson && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => {
                                                    if (lesson.selection?.kind === 'passage')
                                                        props.openKnowledgeLesson?.(sessionId, lesson.selection.bookId, lesson.selection.lessonId);
                                                }, children: t('wbMaterials') }), lesson.textbook && profile && _jsx(Button, { size: "sm", variant: "ghost", disabled: !profileAvailable || busy, onClick: () => void run(async () => {
                                                    await props.profileActions.update(sessionId, { action: 'lesson-progress', revision: profile.profile.revision, id: lesson.id, subject: lesson.subject, state: 'done' });
                                                    setRefresh(value => value + 1);
                                                    props.notify(t('wbSaved'), true);
                                                }), children: t('wbLessonDone') })] })] }, lesson.id))] }), !!workbooks.length && _jsxs("section", { className: css.section, children: [_jsx("h3", { children: t('wbSyncPractice') }), workbooks.map(row => _jsxs(Button, { className: css.choice, variant: "outline", onClick: () => {
                                    if (row.selection?.kind !== 'passage')
                                        return;
                                    requestKnowledgeLesson(sessionId, row.selection.bookId, row.selection.lessonId, undefined, true);
                                    props.openKnowledge();
                                }, children: [_jsx("strong", { children: row.title }), _jsx("small", { children: t('wbSyncRemaining').replace('{n}', String(row.textbook?.remaining)) })] }, row.id))] }), !!reviews.length && _jsxs("section", { className: css.section, children: [_jsx("h3", { children: t('wbDueMistakes').replace('{n}', String(reviews.length)) }), _jsx(Button, { variant: "outline", onClick: () => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'cadence', period: 'daily' } }), children: t('cadDaily') })] }), topic && _jsxs("section", { className: css.section, children: [_jsxs("header", { className: css.between, children: [_jsx("h3", { children: t('wbTarget') }), _jsx("small", { children: t('wbFromProfile') })] }), _jsxs("article", { className: css.card, children: [topic.lessonTitle !== topic.title && _jsx("small", { children: topic.lessonTitle }), _jsxs("div", { className: css.between, children: [_jsx("h2", { children: topic.title }), topic.activityKind && _jsx("span", { className: css.badge, children: activityLabel(topic.activityKind, t) })] }), _jsx("span", { className: css.badge, children: statusLabel(topic.status, t) }), _jsx("p", { children: t(topic.audioOnlyUnknown ? 'wbReasonAudioOnly' : topic.status === 'weak' ? 'wbReasonWeak' : topic.status === 'assisted' ? 'wbReasonAssisted' : topic.status === 'review' ? 'wbReasonReview' : 'wbReasonUncertain') }), topic.prerequisites && topic.prerequisites.length > 0 && _jsxs("div", { className: css.section, children: [_jsxs("small", { children: [t('wbPrereqTitle'), "\uFF1A", topic.prerequisites.map(pre => `${pre.title}（${statusLabel(pre.status, t)}）`).join(' · ')] }), topic.prerequisites.filter(pre => pre.selectable).slice(0, 1).map(pre => {
                                                const prereqTopic = profile?.topics.find(item => item.id === pre.topicId);
                                                return prereqTopic ? _jsxs(Button, { size: "sm", variant: "ghost", disabled: !profileAvailable || busy || working, onClick: () => void run(() => practice(prereqTopic)), children: [t('wbPrereqPractice'), "\uFF1A", pre.title] }, pre.topicId) : null;
                                            })] }), _jsxs("div", { className: css.between, children: [inlineAction !== 'practice' && _jsx(Button, { variant: "outline", disabled: !profileAvailable || busy || working, onClick: () => void run(() => practice(topic)), children: t('wbPractice') }), _jsxs(Button, { size: "sm", variant: "ghost", onClick: () => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'topic', id: topic.id } }), children: [t('wbEvidence'), " \u00B7 ", topic.evidenceCount] })] })] })] }), _jsxs("section", { className: css.section, children: [_jsxs(Button, { size: "sm", variant: "ghost", onClick: () => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'courses' } }), children: [t('wbCourses'), " \u00B7 ", lessons.length] }), recentActivities.length > 0 && _jsxs("div", { className: css.section, children: [_jsx("small", { children: t('wbRecentActivities') }), recentActivities.map(item => _jsxs("div", { className: css.between, children: [_jsx("small", { children: item.title }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void run(() => props.profileActions.openSession(item.sessionId)), children: t('wbOpenSession') })] }, item.id))] }), !data && courseResource.status !== 'failed' && courseResource.status !== 'live' && loadingFallback] }), profile?.cadence && _jsx(CadenceStrip, { data: profile.cadence, open: period => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'cadence', period } }), t: t }), _jsxs("section", { className: css.section, children: [_jsx("h3", { children: t('wbSelf') }), _jsxs("div", { className: css.exploreGrid, children: [inlineAction !== 'library' && _jsxs(Button, { variant: "outline", className: css.choice, onClick: () => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'library' } }), children: [_jsxs("span", { children: [_jsx(IconLayersOutlineRegular, {}), " ", t('wbLibrary')] }), _jsx("small", { children: t('wbMaterials') })] }), props.openExams && _jsxs(Button, { variant: "outline", className: css.choice, onClick: () => props.openExams?.(), children: [_jsx("strong", { children: t('wbExams') }), _jsx("small", { children: t('wbExamsHelp') })] }), props.openReadingLibrary && _jsxs(Button, { variant: "outline", className: css.choice, onClick: () => props.openReadingLibrary?.(), children: [_jsx("strong", { children: t('wbReadingShort') }), _jsx("small", { children: t('cadChineseOpenLibrary') })] })] })] })] }), isCoursesTop && _jsxs(_Fragment, { children: [_jsx("h2", { children: t('wbCourses') }), _jsx(LearningContentView, { ...props, profile: profile?.profile, onProgress: courseProgress, onOpened: () => setRefresh(value => value + 1), data: data && activeCourseFilterId ? { ...data, catalog: { ...data.catalog, lessons: lessons.filter(row => row.id === activeCourseFilterId) } } : data, available: available, working: working, showEvidence: id => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'course', id } }) })] }), isCadenceTop && profile?.cadence && _jsx(Suspense, { fallback: loadingFallback, children: _jsx(LazyCadencePanel, { sessionId: sessionId, data: profile.cadence, learnerGrade: profile.profile.fields.grade, ...(nav.cadencePeriod ? { initialPeriod: nav.cadencePeriod } : {}), ...(props.cadenceActions ? { actions: props.cadenceActions } : {}), onPractice: selection => launchSelection(sessionId, selection, crypto.randomUUID()), ...(props.openKnowledgeLesson ? { onOpenLesson: (bookId, lessonId) => props.openKnowledgeLesson(sessionId, bookId, lessonId) } : {}), ...(props.openReadingLibrary ? { onOpenReadingLibrary: props.openReadingLibrary } : {}), onOpenNotebooks: tab => dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'notebooks', ...(tab ? { wordbookTab: tab } : {}) }), onDraftTutor: prompt => props.draftTutoring(sessionId, prompt), onRefresh: () => setRefresh(value => value + 1), notify: props.notify, t: t, busy: busy || working }, nav.cadencePeriod ?? profile.cadence.recommendedPeriod) }), nav.activePractice && props.practice && (_jsx("div", { hidden: !isPracticeTop, children: _jsx(Suspense, { fallback: loadingFallback, children: _jsx(LazyPracticeRunner, { sessionId: sessionId, workspace: props.workspace, selection: nav.activePractice.selection, actions: props.practice, escalateToTutor: escalateToTutor, synthesizeSpeech: props.synthesizeSpeech, openKnowledgeLesson: props.openKnowledgeLesson, onDone: () => { dispatch({ type: 'FINISH_PRACTICE' }); dispatch({ type: 'GO_TODAY' }); }, onRecorded: () => setRefresh(value => value + 1), notify: props.notify, rewardTheme: profile?.rewards.settings.theme, onOpenRewards: () => dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'rewards' }), t: t }, nav.activePractice.selectionKey) }) })), libraryOpened && (props.startTutoring || props.practice) && (_jsx("div", { hidden: !isLibraryTop, children: _jsx(LearningPanel, { ...props, visible: visible && isLibraryTop, working: working, startTutoring: launchSelection, done: () => { if (overlayRef.current?.kind === 'library')
                        dispatch({ type: 'GO_TODAY' }); }, openCourse: showCourse }) })), isParent && (_jsxs("div", { className: css.stack, children: [_jsx("p", { className: css.notice, children: t('wbParentBanner') }), summary && summary.total > 0 && (_jsxs("article", { className: css.card, "aria-label": t('wbSessionSummaryTitle'), children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('wbSessionSummaryTitle') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => dispatch({ type: 'ENTER_PARENT', scope: null, focusRecords: true }), children: t('wbRecords') })] }), _jsx("small", { children: t('wbSessionSummaryStats').replace('{total}', String(summary.total)).replace('{ind}', String(summary.independent)).replace('{ast}', String(summary.assisted)).replace('{weak}', String(summary.incorrect)).replace('{pending}', String(summary.pending)) })] })), awaitingExams.length > 0 && (_jsxs("section", { className: css.section, "aria-label": t('wbExamTodoTitle'), children: [_jsxs("header", { className: css.between, children: [_jsx("h3", { children: t('wbExamTodoTitle') }), props.openExams && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => props.openExams?.(), children: t('wbExams') })] }), awaitingExams.slice(0, 2).map(item => _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: item.title }), _jsx("span", { className: css.badge, children: t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview') })] }), props.openExamAttempt && _jsx(Button, { size: "sm", variant: "outline", onClick: () => props.openExamAttempt(item.sourceSessionId, item.attemptId), children: t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview') })] }, item.attemptId))] })), _jsx(LearningProfile, { ...props, recordsEntry: nav.recordsEntry, setFilters: filters => dispatch({ type: 'SET_EVIDENCE_FILTERS', filters }), data: profile, available: profileAvailable, actions: props.profileActions, topicId: topicId, courseId: evidenceCourseId, evidenceId: evidenceId, selectTopic: id => dispatch({ type: 'SET_EVIDENCE_SCOPE', scope: id ? { kind: 'topic', id } : null }), page: nav.evidencePage, setPage: nextPage => dispatch({ type: 'SET_EVIDENCE_PAGE', page: nextPage }), openBank: target => { requestKnowledgeSection('bank', { sessionId, ...target }); props.openKnowledge(); }, practice: practice, openCourse: showCourse, openMistakes: openMistakesSection, openManageBooks: openManageBooks, openRewards: () => dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'rewards' }) })] })), isRewards && (_jsx(LearningRewards, { entry: nav.rewardEntry, data: profile?.rewards, available: profileAvailable, visible: visible && isRewards, ...(props.synthesizeSpeech ? { synthesizeSpeech: (req, signal) => props.synthesizeSpeech(sessionId, req, signal) } : {}), onLaunchSubject: subject => {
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
                }, evidence: id => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'evidence', id } }), home: () => dispatch({ type: 'GO_TODAY' }), refresh: () => setRefresh(value => value + 1), page: nav.rewardPage, setPage: nextPage => dispatch({ type: 'SET_REWARD_PAGE', page: nextPage }), notify: props.notify, t: t })), wordsOpened && hasAnyNotebook && (_jsx("div", { hidden: !isNotebooks, className: css.stack, children: (() => {
                    const tabs = [
                        ...(props.vocabulary ? [{ value: 'english', label: t('wordbookTabEnglish') }] : []),
                        ...(props.chineseWordbook ? [{ value: 'chinese', label: t('wordbookTabChinese') }] : []),
                        ...(props.mathNotebook ? [{ value: 'math', label: t('wordbookTabMath') }] : []),
                    ];
                    const activeTab = tabs.some(item => item.value === nav.wordbookTab) ? nav.wordbookTab : tabs[0].value;
                    const commonNotebookProps = {
                        useResource, sessionId, visible, notify: props.notify, t,
                        ...(props.startTutoring || props.practice ? { startTutoring: launchSelection } : {}),
                        ...(props.openKnowledgeLesson ? { openKnowledgeLesson: props.openKnowledgeLesson } : {}),
                    };
                    return _jsxs(_Fragment, { children: [tabs.length > 1 && _jsx(SegmentedControl, { id: "workbench-wordbook-tabs", label: t('wordbookUnifiedTitle'), value: activeTab, onChange: tab => dispatch({ type: 'SET_WORDBOOK_TAB', tab }), options: tabs }), props.vocabulary && activeTab === 'english' && _jsx(Suspense, { fallback: loadingFallback, children: _jsx(LazyVocabularyPanel, { ...commonNotebookProps, states: profile?.english?.vocabularyStates, learnerGrade: profile?.profile.fields.grade, synthesizeSpeech: props.synthesizeSpeech, active: isNotebooks && activeTab === 'english', actions: props.vocabulary }) }), props.chineseWordbook && activeTab === 'chinese' && _jsx(Suspense, { fallback: loadingFallback, children: _jsx(LazyChineseWordbookPanel, { ...commonNotebookProps, states: profile?.chinese?.wordbookStates, learnerGrade: profile?.profile.fields.grade, synthesizeSpeech: props.synthesizeSpeech, active: isNotebooks && activeTab === 'chinese', actions: props.chineseWordbook, ...(props.openExams ? { openExams: props.openExams } : {}) }) }), props.mathNotebook && activeTab === 'math' && _jsx(Suspense, { fallback: loadingFallback, children: _jsx(LazyMathNotebookPanel, { ...commonNotebookProps, states: profile?.math?.notebookStates, active: isNotebooks && activeTab === 'math', actions: props.mathNotebook }) })] });
                })() })), isNotebooks && !hasAnyNotebook && _jsx("p", { className: css.notice, children: t('wordbookUnifiedHelp') }), working && _jsx("p", { className: css.notice, role: "status", children: t('contentPreparing') }), courseResource.failure && _jsx("p", { role: "alert", children: courseResource.failure.message }), !data && courseResource.status === 'live' && _jsx("p", { role: "alert", children: t(courseResource.value?.status === 'missing' ? 'setupFirst' : 'contentInvalid') }), profileResource.failure && _jsxs("p", { role: "alert", children: [profileResource.failure.message, _jsx(Button, { size: "sm", variant: "ghost", onClick: () => setRefresh(value => value + 1), children: t('wbRefresh') })] }), profile?.partial && _jsx("p", { role: "status", children: t('recentPartial') })] });
}
//# sourceMappingURL=workbench.js.map