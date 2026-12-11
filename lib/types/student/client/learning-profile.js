import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Dossier presentation keeps judgments, original evidence and parent observations distinct. */
import { WeeklyReview } from "./weekly-review.js";
import { useRef, useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './workbench.module.css';
const statusKeys = { unknown: 'wbUnknown', weak: 'wbWeak', assisted: 'wbAssisted', uncertain: 'wbUncertain', progress: 'wbProgressState', stable: 'wbStable', review: 'wbReview' };
export function statusLabel(status, t) { return t(statusKeys[status]); }
export function LearningProfile({ sessionId, data, available, actions, topicId, courseId = '', evidenceId = '', selectTopic, page, setPage, practice, openCourse, openExamAttempt, notify, t }) {
    const [tab, setTab] = useState('knowledge'), [subject, setSubject] = useState('all');
    const [draft, setDraft] = useState(undefined);
    const [saved, setSaved] = useState(undefined), [note, setNote] = useState('');
    const noteRequest = useRef(undefined);
    const [busy, setBusy] = useState(false), [error, setError] = useState(''), lock = useRef(false);
    if (!data)
        return _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('wbProfile'), children: _jsx("span", {}) });
    const profile = saved && saved.revision > data.profile.revision ? saved : data.profile;
    const fields = draft?.fields ?? profile.fields;
    const topic = data.topics.find(item => item.id === topicId);
    const conflict = draft && draft.revision !== profile.revision;
    async function run(action) {
        if (lock.current)
            return;
        lock.current = true;
        setBusy(true);
        setError('');
        try {
            await action();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('wbProfileFailed'));
        }
        finally {
            lock.current = false;
            setBusy(false);
        }
    }
    return _jsxs("div", { className: css.stack, children: [_jsx(SegmentedControl, { id: "learning-profile-tabs", label: t('wbProfile'), value: courseId || evidenceId ? 'records' : topicId ? 'knowledge' : tab, onChange: value => { setTab(value); selectTopic(''); setPage(0); }, options: [{ value: 'knowledge', label: t('wbTopics') }, { value: 'records', label: t('wbRecords') }, { value: 'basic', label: t('wbBasic') }, { value: 'weekly', label: t('wkTab') }] }), error && _jsx("p", { role: "alert", children: error }), tab === 'weekly' && !topicId && !courseId && !evidenceId && data.weekly && _jsx(WeeklyReview, { review: data.weekly, partial: data.partial, available: available && !busy, t: t, practice: topic => { void run(() => practice(topic)); }, open: row => row.courseId ? openCourse(row.courseId) : void run(() => actions.openSession(row.sessionId)) }), tab === 'basic' && !topicId && !courseId && !evidenceId ? _jsxs(_Fragment, { children: [_jsxs("form", { className: css.form, onSubmit: event => {
                            event.preventDefault();
                            void run(async () => {
                                const result = await actions.update(sessionId, { action: 'save', revision: draft?.revision ?? profile.revision, fields });
                                setSaved(result);
                                setDraft(undefined);
                                notify(t('wbSaved'), true);
                            });
                        }, children: [['name', 'grade', 'progress', 'goal'].map(name => _jsxs("label", { children: [t({ name: 'wbName', grade: 'wbGrade', progress: 'wbProgress', goal: 'wbGoal' }[name]), _jsx("textarea", { name: name, rows: name === 'goal' || name === 'progress' ? 3 : 1, maxLength: name === 'name' || name === 'grade' ? 40 : 500, value: fields[name], disabled: busy, onChange: event => setDraft({ revision: draft?.revision ?? profile.revision, fields: { ...fields, [name]: event.target.value } }) })] }, name)), conflict && _jsxs("div", { className: css.notice, role: "alert", children: [_jsx("p", { children: t('wbConflict') }), _jsx(Button, { variant: "outline", size: "sm", onClick: () => setDraft({ fields, revision: profile.revision }), children: t('wbRebase') })] }), _jsx(Button, { type: "submit", disabled: !available || busy || !!conflict, children: t('wbSave') })] }), _jsxs("section", { className: css.stack, children: [_jsx("h3", { children: t('wbNotes') }), [...profile.notes].reverse().map(row => _jsxs("article", { className: css.card, children: [_jsx("p", { children: row.text }), _jsxs("small", { children: [t('wbParentNote'), " \u00B7 ", row.at === null ? t('wbTimeUnknown') : new Date(row.at).toLocaleString()] })] }, row.id)), _jsxs("form", { className: css.form, onSubmit: event => {
                                    event.preventDefault();
                                    void run(async () => {
                                        const text = note.trim();
                                        if (!text)
                                            return;
                                        if (noteRequest.current?.text !== text)
                                            noteRequest.current = { text, id: crypto.randomUUID() };
                                        setSaved(await actions.update(sessionId, { action: 'note', ...noteRequest.current }));
                                        noteRequest.current = undefined;
                                        setNote('');
                                        notify(t('wbNoteSaved'), true);
                                    });
                                }, children: [_jsxs("label", { children: [t('wbNotes'), _jsx("textarea", { maxLength: 1000, required: true, disabled: busy, value: note, onChange: event => setNote(event.target.value) })] }), _jsx(Button, { type: "submit", disabled: !available || busy || !note.trim(), children: t('wbAddNote') })] })] })] }) : _jsxs(_Fragment, { children: [tab === 'knowledge' && !topicId && !courseId && !evidenceId && _jsxs(_Fragment, { children: [_jsx("div", { className: css.filters, role: "group", "aria-label": t('wbFilters'), children: ['all', 'chinese', 'math', 'english'].map(value => _jsx(Button, { size: "sm", variant: subject === value ? 'primary' : 'ghost', "aria-pressed": subject === value, onClick: () => setSubject(value), children: t(value === 'all' ? 'wbAll' : value) }, value)) }), data.english && (subject === 'all' || subject === 'english') && _jsxs("article", { className: css.card, "aria-label": t('wbEnglish'), children: [_jsx("strong", { children: t('wbEnglish') }), _jsx("small", { children: t('wbEnglishListening').replace('{n}', String(data.english.listeningAttempts)).replace('{m}', String(data.english.listeningLessons)) }), _jsx("small", { children: t('wbEnglishWords').replace('{n}', String(data.english.vocabulary)) })] }), data.topics.filter(row => subject === 'all' || row.subject === subject).map(row => _jsxs(Button, { variant: "outline", className: css.choice, onClick: () => { selectTopic(row.id); setPage(0); }, children: [_jsx("strong", { children: row.title }), _jsxs("small", { children: [row.lessonTitle, " \u00B7 ", statusLabel(row.status, t)] }), _jsx("small", { children: t('wbCount').replace('{n}', String(row.evidenceCount)) })] }, row.id)), !data.topics.length && _jsx("p", { children: t('wbNoEvidence') }), _jsx("p", { className: css.muted, children: t('wbTopicScope') })] }), (topicId || courseId || evidenceId || tab === 'records') && _jsxs(_Fragment, { children: [topicId && _jsxs(_Fragment, { children: [_jsx(Button, { variant: "ghost", size: "sm", onClick: () => { selectTopic(''); setPage(0); }, children: t('wbBack') }), _jsx("h3", { children: topic?.title }), topic && _jsxs("p", { children: [statusLabel(topic.status, t), " \u00B7 ", t('wbCount').replace('{n}', String(topic.evidenceCount))] }), topic?.selection ? _jsx(Button, { disabled: !available || busy, onClick: () => void run(() => practice(topic)), children: t('wbPractice') }) : _jsx("p", { children: t('wbSourceChanged') })] }), !data.evidence.length && _jsx("p", { children: t(evidenceId ? 'rwMissing' : 'wbNoEvidence') }), data.evidence.map(row => _jsxs("article", { className: css.evidence, children: [_jsxs("div", { className: css.between, children: [_jsx("small", { children: row.at === null ? t('wbTimeUnknown') : new Date(row.at).toLocaleString() }), _jsx("span", { className: css.badge, children: t(row.outcome === 'correct' ? 'wbCorrect' : row.outcome === 'incorrect' ? 'wbIncorrect' : 'wbUnassessed') })] }), _jsx("small", { children: t(row.source === 'classroom' ? 'wbOfficial' : row.source === 'exam' ? 'wbExam' : 'wbInteractive') }), _jsx("h3", { children: row.question || row.title }), _jsxs("p", { children: [t('contentAnswer'), ": ", row.answer] }), row.exam && _jsxs("small", { children: [row.exam.code, " \u00B7 v", row.exam.versionId.slice(0, 8), " \u00B7 ", row.grade ?? 0, " / ", row.exam.maxPoints] }), _jsx("small", { children: t(row.hint === 'independent' ? 'wbIndependent' : row.hint === 'assisted' ? 'wbHelped' : 'wbHintUnknown') }), row.grade !== undefined && _jsxs("p", { children: [t(row.source === 'exam' ? 'wbExamScore' : 'contentScore'), ": ", row.grade ?? t('contentPending'), row.exam ? ` / ${row.exam.maxPoints}` : ''] }), row.feedback && _jsxs("details", { children: [_jsx("summary", { children: t(row.source === 'classroom' ? 'wbOfficial' : row.outcome === 'unknown' ? 'recentFeedback' : 'wbTutor') }), _jsx("p", { children: row.feedback })] }), row.recording && _jsx("small", { children: t('recentRecording') }), row.exam ? _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openExamAttempt?.(row.sessionId, row.exam.attemptId), children: t('wbOriginal') }) : _jsx(Button, { size: "sm", variant: "ghost", onClick: () => row.courseId ? openCourse(row.courseId) : void run(() => actions.openSession(row.sessionId)), children: t('wbOriginal') })] }, row.id)), _jsxs("div", { className: css.between, children: [_jsx(Button, { size: "sm", variant: "ghost", disabled: page === 0 || !available, onClick: () => setPage(page - 1), children: t('wbPrevious') }), _jsx("small", { children: t('wbPage').replace('{n}', String(page + 1)) }), _jsx(Button, { size: "sm", variant: "ghost", disabled: (page + 1) * 30 >= data.total || !available, onClick: () => setPage(page + 1), children: t('wbNext') })] })] })] })] });
}
//# sourceMappingURL=learning-profile.js.map