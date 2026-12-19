import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Interactive courses generated from the knowledge library, with no daily-plan state. */
import { z } from 'zod';
import { useEffect, useRef, useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { profileAddress } from "./profile-resource.js";
import { clearKnowledgeSectionIntent, readKnowledgeSectionIntent, subscribeKnowledgeIntent } from "./knowledge-intent.js";
import { useLibraryWorkspace } from "./library-workspace.js";
import css from './learning-content.module.css';
import { tutoringPrompt } from "./prompts.js";
const statusKeys = { planned: 'courseDraft', unknown: 'openmaicUnknown', generating: 'openmaicGenerating', ready: 'openmaicReady', failed: 'openmaicFailed' };
export function LearningContentView({ sessionId, data, available, working, t, openLesson, prepareLesson, readResult, draftTutoring, notify, showEvidence }) {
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
                            return _jsxs("article", { children: [_jsx("h3", { children: lesson.title }), _jsx("p", { children: [t(statusKeys[lesson.status]), lesson.subject ? t(lesson.subject) : '', lesson.audioTitles?.length ? t('wbCourseAudio').replace('{n}', String(lesson.audioTitles.length)) : ''].filter(Boolean).join(' · ') }), lesson.warning && _jsx("p", { role: "status", children: lesson.warning }), lesson.error && _jsx("p", { role: "alert", children: lesson.error }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { disabled: !available || busy || (lesson.status === 'failed' && lesson.retryable === false), onClick: () => void run(async () => {
                                                    if (!ready) {
                                                        await prepareLesson(sessionId, lesson.id, lesson.status === 'failed' && lesson.retryable === true);
                                                        return;
                                                    }
                                                    const opened = await openLesson(sessionId, lesson.id);
                                                    if (opened.status !== 'opened')
                                                        throw new Error(t('classroomUnavailable'));
                                                    notify(t('menuPlaying'), true);
                                                }), children: t(ready ? 'contentOpenCourse' : lesson.retryable && lesson.status === 'failed' ? 'contentRetryStep' : lesson.status === 'generating' ? 'openmaicQuery' : 'contentPrepare') }), ready && readResult && _jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(async () => {
                                                    const value = await readResult(sessionId, lesson.id);
                                                    const { answers, cached } = answersSchema.parse(value);
                                                    setResults(previous => ({ ...previous, [lesson.id]: answers }));
                                                    if (cached)
                                                        setMessage(t('contentCached'));
                                                }), children: t('contentAnswers') }), _jsx(Button, { variant: "outline", disabled: !available || busy, onClick: () => draftTutoring(sessionId, tutoringPrompt(t, lesson)), children: t('tutorCourseAction') })] }), results[lesson.id] && showEvidence && _jsx(Button, { variant: "ghost", size: "sm", onClick: () => showEvidence(lesson.id), children: t('wbEvidence') }), results[lesson.id]?.length === 0 && _jsx("p", { children: t('contentNoResults') }), results[lesson.id]?.map(answer => _jsxs("div", { children: [_jsx("p", { children: answer.question }), _jsxs("p", { children: [t('contentAnswer'), ": ", Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer] }), _jsxs("p", { children: [t('contentScore'), ": ", answer.grade ?? t('contentPending'), answer.feedback && ' · ' + answer.feedback] }), _jsx(Button, { variant: "outline", size: "sm", disabled: !available || busy, onClick: () => draftTutoring(sessionId, tutoringPrompt(t, lesson, answer)), children: t('tutorQuestionAction') })] }, answer.id))] }, lesson.id);
                        }) })] }), !!lessons.length && !visible.length && _jsx("p", { children: t('contentEmpty') })] });
}
const answersSchema = z.object({ cached: z.boolean().optional(), answers: z.array(z.object({ id: z.string(), question: z.string(), answer: z.union([z.string(), z.array(z.string())]), grade: z.number().nullable(), feedback: z.string() })) });
/** Browse textbooks, subject notebooks, extracurricular reading and textbook management in the knowledge library. */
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
    const [section, setSection] = useState(() => readKnowledgeSectionIntent()?.section ?? 'shelf');
    const [mistakesOpened, setMistakesOpened] = useState(() => readKnowledgeSectionIntent()?.section === 'mistakes');
    const [readingOpened, setReadingOpened] = useState(() => readKnowledgeSectionIntent()?.section === 'reading');
    useEffect(() => {
        const sync = () => {
            const intent = readKnowledgeSectionIntent();
            if (!intent)
                return;
            setSection(intent.section);
            if (intent.section === 'mistakes')
                setMistakesOpened(true);
            if (intent.section === 'reading')
                setReadingOpened(true);
            clearKnowledgeSectionIntent(intent);
        };
        sync();
        return subscribeKnowledgeIntent(sync);
    }, []);
    const view = useResource(profileAddress(sessionId, {}));
    const fields = view.value?.profile?.fields;
    const summary = fields ? [fields.name, fields.grade].filter(Boolean).join(' · ') : '';
    return _jsxs(_Fragment, { children: [_jsxs("div", { className: css.libraryNavigation, children: [_jsx(SegmentedControl, { id: "knowledge-sections", className: css.libraryMenu, label: t('menuLibrary'), value: section, onChange: next => {
                            setSection(next);
                            if (next === 'mistakes')
                                setMistakesOpened(true);
                            if (next === 'reading')
                                setReadingOpened(true);
                        }, options: [{ value: 'shelf', label: t('menuShelf') }, { value: 'mistakes', label: t('menuMistakeShelf') }, { value: 'manage', label: t('menuManageBooks') }, { value: 'reading', label: t('menuReadingShelf') }] }), summary && _jsx("p", { className: css.profile, children: summary })] }), _jsx("div", { hidden: section !== 'shelf' && section !== 'manage', role: "tabpanel", id: `knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}-panel`, "aria-labelledby": `knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}`, children: renderSlot('student.knowledge.textbooks', { maintenance: section === 'manage', workspaceSessionId: sessionId }) }), _jsx("div", { hidden: section !== 'mistakes', role: "tabpanel", id: "knowledge-sections-mistakes-panel", "aria-labelledby": "knowledge-sections-mistakes", children: mistakesOpened && renderSlot('student.knowledge.mistakes', { sessionId, active: section === 'mistakes', mistakeStates: view.value?.mistakeStates }) }), _jsx("div", { hidden: section !== 'reading', role: "tabpanel", id: "knowledge-sections-reading-panel", "aria-labelledby": "knowledge-sections-reading", children: readingOpened && renderSlot('student.knowledge.reading', { sessionId, active: section === 'reading', learnerGrade: fields?.grade, chineseSummary: view.value?.cadence?.disciplines.chinese }) })] });
}
export { LearningSidebar } from "./workbench.js";
//# sourceMappingURL=learning-content.js.map