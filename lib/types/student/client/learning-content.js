import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { RecentLearning } from "./recent-learning.js";
import { LearningPanel } from "./learning-panel.js";
/** Interactive courses generated from the knowledge library, with no daily-plan state. */
import { z } from 'zod';
import { useRef, useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives';
import { studentResourceAddress } from "./resource.js";
import { useLibraryWorkspace } from "./knowledge/library.js";
import css from './learning-content.module.css';
import { tutoringPrompt } from "./prompts.js";
const statusKeys = { planned: 'courseDraft', unknown: 'openmaicUnknown', generating: 'openmaicGenerating', ready: 'openmaicReady', failed: 'openmaicFailed' };
function contentValue(value) {
    return !!value && typeof value === 'object' && 'catalog' in value && 'learnerId' in value && 'termId' in value;
}
/** Display saved interactive courses through the existing authorized resource stream. */
export function LearningSidebar({ sessionId, visible, running, pending, useResource, ...props }) {
    const view = useResource(visible ? studentResourceAddress(sessionId, { kind: 'learning-content' }) : '');
    const data = contentValue(view.value?.data) ? view.value.data : undefined;
    const available = view.status === 'live' && !!data && !data.catalog.error;
    return _jsxs("section", { className: css.sidebar, "aria-label": props.t('contentTitle'), children: [props.startTutoring && _jsx(LearningPanel, { sessionId, visible, useResource, startTutoring: props.startTutoring, openKnowledge: props.openKnowledge, t: props.t }, sessionId), props.recentActions && _jsx(RecentLearning, { sessionId: sessionId, active: visible, actions: props.recentActions, t: props.t }, sessionId), _jsx(LearningContentView, { ...props, sessionId, data, available, working: running || pending }, JSON.stringify([sessionId, data?.learnerId, data?.termId])), view.status === 'failed' && _jsx("p", { role: "alert", children: props.t(view.failure?.code === 'student/invalid-records' ? 'contentInvalid' : 'menuUnavailable') }), !data && view.status === 'live' && _jsx("p", { role: "alert", children: props.t(view.value?.status === 'missing' ? 'setupFirst' : 'contentInvalid') }), !data && view.status !== 'live' && view.status !== 'failed' && !running && !pending && _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": props.t('menuLoading'), children: _jsx("span", {}) }), data?.catalog.error && _jsx("p", { role: "alert", children: data.catalog.error })] });
}
function LearningContentView({ sessionId, data, available, working, t, openLesson, prepareLesson, readResult, openKnowledge, draftTutoring }) {
    const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('');
    const lock = useRef(false);
    const [results, setResults] = useState({});
    const lessons = data?.catalog.lessons.filter(lesson => lesson.learnerId === data.learnerId && lesson.termId === data.termId) ?? [];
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
    return _jsxs("div", { className: css.menu, children: [_jsxs("header", { children: [_jsx("h2", { children: t('contentTitle') }), _jsx(Button, { size: "sm", onClick: openKnowledge, children: t('contentChoose') })] }), working && _jsx("p", { role: "status", children: t('contentPreparing') }), error && _jsx("p", { role: "alert", children: error }), message && _jsx("p", { role: "status", children: message }), !lessons.length && data && !working && _jsx("p", { children: t('contentEmpty') }), !!lessons.length && _jsxs("section", { children: [_jsx("h3", { children: t('contentCourses') }), _jsx("div", { className: css.catalog, children: lessons.map(lesson => {
                            const ready = lesson.status === 'ready';
                            return _jsxs("article", { children: [_jsx("h3", { children: lesson.title }), _jsx("p", { children: t(statusKeys[lesson.status]) }), lesson.warning && _jsx("p", { role: "status", children: lesson.warning }), lesson.error && _jsx("p", { role: "alert", children: lesson.error }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { disabled: !available || busy || (lesson.status === 'failed' && lesson.retryable === false), onClick: () => void run(async () => {
                                                    if (!ready) {
                                                        await prepareLesson(sessionId, lesson.id, lesson.status === 'failed' && lesson.retryable === true);
                                                        return;
                                                    }
                                                    const opened = await openLesson(sessionId, lesson.id);
                                                    if (opened.status !== 'opened')
                                                        throw new Error(t('classroomUnavailable'));
                                                    setMessage(t('menuPlaying'));
                                                }), children: t(ready ? 'contentOpenCourse' : lesson.retryable && lesson.status === 'failed' ? 'contentRetryStep' : lesson.status === 'generating' ? 'openmaicQuery' : 'contentPrepare') }), ready && readResult && _jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(async () => {
                                                    const value = await readResult(sessionId, lesson.id);
                                                    const { answers, cached } = answersSchema.parse(value);
                                                    setResults(previous => ({ ...previous, [lesson.id]: answers }));
                                                    if (cached)
                                                        setMessage(t('contentCached'));
                                                }), children: t('contentAnswers') }), _jsx(Button, { variant: "outline", disabled: !available || busy, onClick: () => draftTutoring(sessionId, tutoringPrompt(t, lesson)), children: t('tutorCourseAction') })] }), results[lesson.id]?.length === 0 && _jsx("p", { children: t('contentNoResults') }), results[lesson.id]?.map(answer => _jsxs("div", { children: [_jsx("p", { children: answer.question }), _jsxs("p", { children: [t('contentAnswer'), ": ", Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer] }), _jsxs("p", { children: [t('contentScore'), ": ", answer.grade ?? t('contentPending'), answer.feedback && ' · ' + answer.feedback] }), _jsx(Button, { variant: "outline", size: "sm", disabled: !available || busy, onClick: () => draftTutoring(sessionId, tutoringPrompt(t, lesson, answer)), children: t('tutorQuestionAction') })] }, answer.id))] }, lesson.id);
                        }) })] })] });
}
const answersSchema = z.object({ cached: z.boolean().optional(), answers: z.array(z.object({ id: z.string(), question: z.string(), answer: z.union([z.string(), z.array(z.string())]), grade: z.number().nullable(), feedback: z.string() })) });
/** Browse textbooks, subject notebooks and textbook management in the knowledge library. */
export function KnowledgeHome({ t, useSessions, useResource, renderSlot }) {
    const sessions = useSessions(state => state.ids.map(id => state.byId[id]).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && (!item.projectionValues?.agentPreset || item.projectionValues.agentPreset === 'student')), (a, b) => a.length === b.length && a.every((item, i) => item === b[i]));
    const phase = useSessions(state => state.phase);
    const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions);
    return _jsx("main", { className: css.root, "data-learner-library": true, "aria-label": t('menuLibrary'), children: _jsxs("div", { className: css.page, children: [_jsxs("header", { children: [_jsx("h1", { children: t('menuLibrary') }), workspaces.length > 1 && _jsx("select", { "aria-label": t('menuWorkspace'), value: session?.cwd, onChange: event => selectWorkspace(event.target.value), children: workspaces.map(item => _jsx("option", { value: item.cwd, children: item.cwd }, item.cwd)) })] }), session
                    ? _jsx(LibrarySections, { sessionId: session.id, t: t, useResource: (useResource), renderSlot: renderSlot }, session.id)
                    : phase === 'pending' ? _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('menuLoading'), children: _jsx("span", {}) })
                        : _jsx("p", { children: t('menuNoSession') })] }) });
}
function LibrarySections({ sessionId, t, useResource, renderSlot }) {
    const [section, setSection] = useState('shelf');
    const [mistakesOpened, setMistakesOpened] = useState(false);
    const view = useResource(studentResourceAddress(sessionId, { kind: 'settings' }));
    const data = view.value?.data;
    const profile = settingsValue(data) ? data.profile : undefined;
    const grade = profile && (profile.grade === 2 ? t('gradeTwo') : profile.grade === 1 ? t('gradeOne') : t('menuGrade').replace('{n}', String(profile.grade)));
    return _jsxs(_Fragment, { children: [profile && grade && _jsx("p", { className: css.profile, children: [profile.region, t(profile.schoolSystem), t('menuVolume').replace('{grade}', grade).replace('{term}', t(profile.term))].join(' · ') }), _jsxs("div", { className: css.libraryNavigation, children: [_jsx(SegmentedControl, { id: "knowledge-sections", className: css.libraryMenu, label: t('menuLibrary'), value: section, onChange: next => { setSection(next); if (next === 'mistakes')
                            setMistakesOpened(true); }, options: [{ value: 'shelf', label: t('menuShelf') }, { value: 'mistakes', label: t('menuMistakeShelf') }, { value: 'manage', label: t('menuManageBooks') }] }), section !== 'manage' && _jsx(Button, { size: "sm", onClick: () => setSection('manage'), children: t('menuManageBooks') })] }), _jsx("div", { hidden: section === 'mistakes', role: "tabpanel", id: `knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}-panel`, "aria-labelledby": `knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}`, children: renderSlot('student.knowledge.textbooks', { maintenance: section === 'manage', workspaceSessionId: sessionId }) }), _jsx("div", { hidden: section !== 'mistakes', role: "tabpanel", id: "knowledge-sections-mistakes-panel", "aria-labelledby": "knowledge-sections-mistakes", children: mistakesOpened && renderSlot('student.knowledge.mistakes', { sessionId, active: section === 'mistakes' }) })] });
}
function settingsValue(value) {
    return !!value && typeof value === 'object' && 'profile' in value && 'termId' in value;
}
//# sourceMappingURL=learning-content.js.map