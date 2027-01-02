import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Interactive courses generated from the knowledge library, with no daily-plan state. */
import { z } from 'zod';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { profileAddress } from "./profile-resource.js";
import { clearKnowledgeSectionIntent, readKnowledgeSectionIntent, subscribeKnowledgeIntent } from "./knowledge-intent.js";
import { sameSessionList, selectStudentSessions, useLibraryWorkspace } from "./library-workspace.js";
import css from './learning-content.module.css';
import { tutoringPrompt } from "./prompts.js";
/** Localized copy keys for OpenMAIC course generation statuses. */
export const COURSE_STATUS_KEYS = { planned: 'courseDraft', unknown: 'openmaicUnknown', generating: 'openmaicGenerating', ready: 'openmaicReady', failed: 'openmaicFailed' };
/** Validation schema for official classroom quiz answer snapshots returned by the host. */
export const classroomAnswersSchema = z.object({ cached: z.boolean().optional(), answers: z.array(z.object({ id: z.string(), question: z.string(), answer: z.union([z.string(), z.array(z.string())]), grade: z.number().nullable(), feedback: z.string() })) });
/** Open a ready course in the classroom viewer or trigger generation/retry; returns true when opened. */
export async function openOrPrepareCourse(course, actions, sessionId, t) {
    if (course.status !== 'ready') {
        await actions.prepareLesson(sessionId, course.id, course.status === 'failed' && course.retryable === true);
        return false;
    }
    const opened = await actions.openLesson(sessionId, course.id);
    if (opened.status !== 'opened')
        throw new Error(t('classroomUnavailable'));
    actions.notify(t('menuPlaying'), true);
    return true;
}
/** Interactive course catalog list with subject filtering, playback launch and answer inspection. */
export function LearningContentView({ sessionId, profile, onProgress, onOpened, data, available, working, t, openLesson, prepareLesson, readResult, draftTutoring, notify, showEvidence }) {
    const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
    const [subject, setSubject] = useState('all');
    const lock = useRef(false);
    const [results, setResults] = useState({});
    const lessons = data?.catalog.lessons.filter(lesson => lesson.learnerId === data.learnerId && lesson.termId === data.termId) ?? [];
    const subjects = [...new Set(lessons.flatMap(lesson => lesson.subject ? [lesson.subject] : []))];
    const visible = lessons.filter(lesson => subject === 'all' || lesson.subject === subject);
    async function run(action) {
        if (lock.current)
            return;
        lock.current = true;
        setBusy(true);
        setError('');
        setMessage('');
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
    return _jsxs("div", { className: css.menu, children: [working && _jsx("p", { role: "status", children: t('contentPreparing') }), error && _jsx("p", { role: "alert", children: error }), message && _jsx("p", { role: "status", children: message }), !lessons.length && data && !working && _jsx("p", { children: t('contentEmpty') }), !!lessons.length && _jsxs("section", { children: [_jsx("h3", { children: t('contentCourses') }), subjects.length > 1 && _jsx("div", { className: css.actions, role: "group", "aria-label": t('wbFilters'), children: ['all', 'chinese', 'math', 'english'].filter(value => value === 'all' || subjects.includes(value)).map(value => _jsx(Button, { size: "sm", variant: subject === value ? 'primary' : 'outline', "aria-pressed": subject === value, onClick: () => setSubject(value), children: t(value === 'all' ? 'wbAll' : value) }, value)) }), _jsx("div", { className: css.catalog, children: visible.map(lesson => {
                            const ready = lesson.status === 'ready';
                            const progress = profile?.courseProgress?.[lesson.id];
                            return _jsxs("article", { children: [_jsx("h3", { children: lesson.title }), _jsx("p", { children: [t(COURSE_STATUS_KEYS[lesson.status]), lesson.subject ? t(lesson.subject) : '', lesson.audioTitles?.length ? t('wbCourseAudio').replace('{n}', String(lesson.audioTitles.length)) : ''].filter(Boolean).join(' · ') }), ready && profile && onProgress && _jsxs("div", { className: css.actions, children: [_jsx("small", { children: t(progress === 'done' ? 'wbCompleted' : progress === 'active' ? 'wbActive' : 'wbUnmarked') }), progress !== 'done' && _jsx(Button, { size: "sm", variant: "outline", disabled: busy || !available, onClick: () => void run(() => onProgress(lesson.id, 'done')), children: t('wbCourseDone') }), progress === 'done' && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy || !available, onClick: () => void run(() => onProgress(lesson.id, 'clear')), children: t('wbClearProgress') })] }), lesson.warning && _jsx("p", { role: "status", children: lesson.warning }), lesson.error && _jsx("p", { role: "alert", children: lesson.error }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { disabled: !available || busy || (lesson.status === 'failed' && lesson.retryable === false), onClick: () => void run(async () => { if (await openOrPrepareCourse(lesson, { openLesson, prepareLesson, notify }, sessionId, t))
                                                    onOpened?.(); }), children: t(ready ? progress === 'done' ? 'wbReplay' : profile && !progress ? 'wbStartCourse' : 'contentOpenCourse' : lesson.retryable && lesson.status === 'failed' ? 'contentRetryStep' : lesson.status === 'generating' ? 'openmaicQuery' : 'contentPrepare') }), ready && readResult && _jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(async () => {
                                                    const { answers, cached } = classroomAnswersSchema.parse(await readResult(sessionId, lesson.id));
                                                    setResults(previous => ({ ...previous, [lesson.id]: answers }));
                                                    if (cached)
                                                        setMessage(t('contentCached'));
                                                }), children: t('contentAnswers') }), _jsx(Button, { variant: "outline", disabled: !available || busy, onClick: () => draftTutoring(sessionId, tutoringPrompt(t, lesson)), children: t('tutorCourseAction') })] }), results[lesson.id] && showEvidence && _jsx(Button, { variant: "ghost", size: "sm", onClick: () => showEvidence(lesson.id), children: t('wbEvidence') }), results[lesson.id]?.length === 0 && _jsx("p", { children: t('contentNoResults') }), results[lesson.id]?.map(answer => _jsxs("div", { children: [_jsx("p", { children: answer.question }), _jsxs("p", { children: [t('contentAnswer'), ": ", Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer] }), _jsxs("p", { children: [t('contentScore'), ": ", answer.grade ?? t('contentPending'), answer.feedback && ' · ' + answer.feedback] }), _jsx(Button, { variant: "outline", size: "sm", disabled: !available || busy, onClick: () => draftTutoring(sessionId, tutoringPrompt(t, lesson, answer)), children: t('tutorQuestionAction') })] }, answer.id))] }, lesson.id);
                        }) })] }), !!lessons.length && !visible.length && _jsx("p", { children: t('contentEmpty') })] });
}
const StudyTools = lazy(() => import("./knowledge/study-tools.js").then(module => ({ default: module.StudyTools })));
/** Browse textbooks, subject notebooks, extracurricular reading and textbook management in the knowledge library. */
export function KnowledgeHome({ t, useSessions, useResource, renderSlot, study }) {
    const sessions = useSessions(selectStudentSessions, sameSessionList);
    const phase = useSessions(state => state.phase);
    const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions);
    return _jsx("main", { className: `${css.root} study-surface`, "data-learner-library": true, "aria-label": t('menuLibrary'), children: _jsxs("div", { className: css.page, children: [_jsxs("header", { children: [_jsx("h1", { children: t('menuLibrary') }), workspaces.length > 1 && _jsx("select", { "aria-label": t('menuWorkspace'), value: session?.cwd, onChange: event => selectWorkspace(event.target.value), children: workspaces.map(item => _jsx("option", { value: item.cwd, children: item.cwd }, item.cwd)) })] }), session
                    ? _jsx(LibrarySections, { sessionId: session.id, study: study, t: t, useResource: (useResource), renderSlot: renderSlot }, session.id)
                    : phase === 'pending' ? _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('menuLoading'), children: _jsx("span", {}) })
                        : _jsx("p", { children: t('menuNoSession') })] }) });
}
function LibrarySections({ sessionId, t, useResource, renderSlot, study }) {
    const [section, setSection] = useState(() => readKnowledgeSectionIntent()?.section ?? 'shelf');
    const [entry, setEntry] = useState();
    const [opened, setOpened] = useState(() => {
        const initial = readKnowledgeSectionIntent()?.section;
        return { mistakes: initial === 'mistakes', reading: initial === 'reading' };
    });
    const selectSection = (next, intent) => {
        setEntry(intent);
        setSection(next);
        if (next === 'mistakes' || next === 'reading')
            setOpened(prev => prev[next] ? prev : { ...prev, [next]: true });
    };
    useEffect(() => {
        const sync = () => {
            const intent = readKnowledgeSectionIntent();
            if (!intent)
                return;
            if (intent.target && intent.target.sessionId !== sessionId)
                return;
            selectSection(intent.section, intent);
            clearKnowledgeSectionIntent(intent);
        };
        sync();
        return subscribeKnowledgeIntent(sync);
    }, []);
    const view = useResource(profileAddress(sessionId, {}));
    const fields = view.value?.profile?.fields;
    const summary = fields ? [fields.name, fields.grade].filter(Boolean).join(' · ') : '';
    return _jsxs(_Fragment, { children: [_jsxs("div", { className: css.libraryNavigation, "data-section": section, children: [_jsx(SegmentedControl, { id: "knowledge-sections", className: css.libraryMenu, label: t('menuLibrary'), value: section, onChange: next => selectSection(next), options: [{ value: 'shelf', label: t('menuShelf') }, { value: 'graph', label: t('menuGraph') }, { value: 'bank', label: t('menuBank') }, { value: 'mistakes', label: t('menuMistakeShelf') }, { value: 'manage', label: t('menuManageBooks') }, { value: 'reading', label: t('menuReadingShelf') }] }), summary && _jsx("p", { className: css.profile, children: summary })] }), _jsx("div", { hidden: section !== 'shelf' && section !== 'manage', role: "tabpanel", id: `knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}-panel`, "aria-labelledby": `knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}`, children: renderSlot('student.knowledge.textbooks', { maintenance: section === 'manage', workspaceSessionId: sessionId }) }), study && (section === 'graph' || section === 'bank') && _jsx("div", { role: "tabpanel", id: `knowledge-sections-${section}-panel`, "aria-labelledby": `knowledge-sections-${section}`, children: _jsx(Suspense, { fallback: _jsx("p", { role: "status", children: t('menuLoading') }), children: _jsx(StudyTools, { sessionId: sessionId, actions: study, section: section, zh: t('studyLocale') === 'zh', target: entry?.target }, section + '/' + (entry?.sequence ?? 0)) }) }), _jsx("div", { hidden: section !== 'mistakes', role: "tabpanel", id: "knowledge-sections-mistakes-panel", "aria-labelledby": "knowledge-sections-mistakes", children: opened.mistakes && renderSlot('student.knowledge.mistakes', { sessionId, active: section === 'mistakes', ...(entry?.section === 'mistakes' && entry.target?.mistakeId && { openMistakeId: entry.target.mistakeId }), mistakeStates: view.value?.mistakeStates }) }), _jsx("div", { hidden: section !== 'reading', role: "tabpanel", id: "knowledge-sections-reading-panel", "aria-labelledby": "knowledge-sections-reading", children: opened.reading && renderSlot('student.knowledge.reading', { sessionId, active: section === 'reading', learnerGrade: fields?.grade, chineseSummary: view.value?.cadence?.disciplines.chinese }) })] });
}
export { LearningSidebar } from "./workbench.js";
//# sourceMappingURL=learning-content.js.map