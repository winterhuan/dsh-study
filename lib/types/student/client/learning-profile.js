import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Dossier presentation keeps judgments, original evidence and parent observations distinct. */
import { WeeklyReview } from "./weekly-review.js";
import { WritingPortfolio } from "./writing-portfolio.js";
import { useEffect, useRef, useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { buildWeeklyDioramaHighlight } from "./weekly-review-explainer.js";
import css from './workbench.module.css';
const statusKeys = { unknown: 'wbUnknown', weak: 'wbWeak', assisted: 'wbAssisted', uncertain: 'wbUncertain', progress: 'wbProgressState', stable: 'wbStable', review: 'wbReview' };
/** Map a descriptive learning status to its localized label. */
export function statusLabel(status, t) { return t(statusKeys[status]); }
const ACTIVITY_LABELS = {
    listening: 'wbActListening',
    recitation: 'wbActRecitation',
    roleplay: 'wbActRoleplay',
    writing: 'wbActWriting',
    vocabulary: 'wbActVocabulary',
    'chinese-wordbook': 'wbActChineseWordbook',
    'math-notebook': 'wbActMathNotebook',
};
/** Map a specialized activity stream kind to its localized badge label. */
export function activityLabel(kind, t) { return t(ACTIVITY_LABELS[kind]); }
const FOCUS_STATUSES = new Set(['weak', 'assisted', 'review', 'uncertain']);
function statusTone(status) {
    if (status === 'weak')
        return 'error';
    if (status === 'assisted' || status === 'review' || status === 'uncertain')
        return 'warn';
    if (status === 'progress')
        return 'info';
    if (status === 'stable')
        return 'success';
    return 'neutral';
}
function outcomeTone(outcome) {
    if (outcome === 'correct')
        return 'success';
    if (outcome === 'incorrect')
        return 'error';
    return 'neutral';
}
function badgeClass(tone) {
    if (tone === 'success')
        return `${css.badge} ${css.badgeSuccess}`;
    if (tone === 'warn')
        return `${css.badge} ${css.badgeWarn}`;
    if (tone === 'error')
        return `${css.badge} ${css.badgeError}`;
    if (tone === 'info')
        return `${css.badge} ${css.badgeInfo}`;
    return css.badge;
}
function subjectName(subject, t) {
    if (subject === 'chinese' || subject === 'math' || subject === 'english' || subject === 'other')
        return t(subject);
    return subject;
}
export function LearningProfile({ sessionId, data, available, actions, topicId, courseId = '', evidenceId = '', selectTopic, page, setPage, setFilters, recordsEntry, practice, openCourse, openExamAttempt, openExams, openMistakes, openManageBooks, openKnowledgeLesson, openRewards, synthesizeSpeech, exportExplainerMp4, notify, t }) {
    const [tab, setTab] = useState('knowledge');
    const [subject, setSubject] = useState('all');
    const [stateFilter, setStateFilter] = useState('all');
    const [sourceFilter, setSourceFilter] = useState('all');
    const [outcomeFilter, setOutcomeFilter] = useState('all');
    useEffect(() => {
        if (recordsEntry) {
            setTab('records');
            setSourceFilter('all');
            setOutcomeFilter('all');
        }
    }, [recordsEntry]);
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
    const dirty = !!draft && ['name', 'grade', 'progress', 'goal'].some(key => draft.fields[key] !== profile.fields[key]);
    const focusCount = data.topics.filter(row => FOCUS_STATUSES.has(row.status)).length;
    const stableCount = data.topics.filter(row => row.status === 'stable').length;
    const filteredTopics = data.topics.filter(row => {
        if (subject !== 'all' && row.subject !== subject)
            return false;
        if (stateFilter === 'focus' && !FOCUS_STATUSES.has(row.status))
            return false;
        if (stateFilter === 'good' && row.status !== 'progress' && row.status !== 'stable')
            return false;
        return true;
    });
    const isScopedEvidence = !!(topicId || courseId || evidenceId);
    function filter(source, outcome) {
        setSourceFilter(source);
        setOutcomeFilter(outcome);
        setPage(0);
        setFilters?.({ ...(source !== 'all' ? { source } : {}), ...(outcome === 'unassessed' ? { unassessedOnly: true } : outcome !== 'all' ? { outcome } : {}) });
    }
    const hasFilter = !isScopedEvidence && (sourceFilter !== 'all' || outcomeFilter !== 'all');
    const needsAssessment = (row) => row.source === 'conversation' && !!row.selection && row.assessed === false;
    const filteredEvidence = isScopedEvidence ? data.evidence : data.evidence.filter(row => {
        if (sourceFilter !== 'all' && row.source !== sourceFilter)
            return false;
        if (outcomeFilter === 'unassessed')
            return needsAssessment(row);
        if (outcomeFilter === 'unknown' && needsAssessment(row))
            return false;
        if (outcomeFilter !== 'all' && row.outcome !== outcomeFilter)
            return false;
        return true;
    });
    async function recoverAssessment(row) {
        const attemptId = row.id.startsWith(row.sessionId + '/') ? row.id.slice(row.sessionId.length + 1) : row.id;
        await actions.recoverAssessment?.(row.sessionId, t('wbRecoverAssessmentPrompt').replace('{id}', attemptId));
    }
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
    return _jsxs("div", { className: css.stack, children: [_jsxs("section", { className: css.profileHero, "aria-label": t('wbProfile'), children: [_jsxs("div", { className: css.between, children: [_jsxs("div", { children: [_jsx("h2", { children: profile.fields.name || t('wbLearner') }), profile.fields.grade && _jsx("small", { children: profile.fields.grade })] }), profile.fields.progress && _jsxs("span", { className: css.badge, children: [profile.fields.progress.slice(0, 28), profile.fields.progress.length > 28 ? '…' : ''] })] }), profile.fields.goal && _jsxs("p", { className: css.profileGoal, children: [t('wbGoal'), ": ", profile.fields.goal] }), _jsxs("div", { className: css.statGrid, children: [_jsxs("div", { className: css.statTile, children: [_jsx("strong", { children: focusCount }), _jsx("small", { children: t('wbStatFocus') })] }), _jsxs("div", { className: css.statTile, children: [_jsx("strong", { children: stableCount }), _jsx("small", { children: t('wbStatStable') })] }), _jsxs("div", { className: css.statTile, children: [_jsx("strong", { children: data.allEvidenceTotal ?? data.total }), _jsx("small", { children: t('wbStatTotal') })] })] })] }), _jsx(SegmentedControl, { id: "learning-profile-tabs", label: t('wbProfile'), value: courseId || evidenceId ? 'records' : topicId ? 'knowledge' : tab, onChange: value => { setTab(value); selectTopic(''); setPage(0); }, options: [
                    { value: 'knowledge', label: t('wbTopics') },
                    { value: 'records', label: t('wbRecords') },
                    { value: 'weekly', label: t('wkTab') },
                    { value: 'parent', label: t('wbParentTab') },
                    { value: 'basic', label: t('wbBasic') },
                ] }), error && _jsx("p", { role: "alert", children: error }), tab === 'parent' && !isScopedEvidence && (() => {
                const overview = data.parentOverview;
                const awaitingExams = data.examSummary?.awaitingReview ?? [];
                const hasAnyTodo = !!overview && (overview.awaitingExams > 0 || overview.openMistakeBatches > 0 || overview.unconfirmedMistakes > 0 || overview.pendingTextbookPages > 0 || overview.pendingAudioTranscripts > 0 || overview.unassessedAttempts > 0);
                return _jsxs("section", { className: css.stack, "aria-label": t('wbParentOverviewTitle'), children: [_jsxs("article", { className: css.card, children: [_jsx("h3", { children: t('wbParentOverviewTitle') }), _jsx("p", { className: css.muted, children: t('wbParentOverviewHelp') }), !hasAnyTodo && _jsx("p", { className: css.notice, children: t('wbParentAllClear') }), overview && overview.awaitingExams > 0 && _jsxs("div", { className: css.section, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('wbParentExams').replace('{n}', String(overview.awaitingExams)) }), openExams && _jsx(Button, { size: "sm", variant: "outline", onClick: openExams, children: t('wbParentGoExams') })] }), awaitingExams.map(item => _jsxs("div", { className: css.between, children: [_jsxs("small", { children: [item.title, " \u00B7 ", item.code] }), openExamAttempt && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openExamAttempt(item.sourceSessionId, item.attemptId), children: t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview') })] }, item.attemptId))] }), overview && (overview.openMistakeBatches > 0 || overview.unconfirmedMistakes > 0) && _jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('wbParentMistakes').replace('{b}', String(overview.openMistakeBatches)).replace('{q}', String(overview.unconfirmedMistakes)) }), openMistakes && _jsx(Button, { size: "sm", variant: "outline", onClick: openMistakes, children: t('wbParentGoMistakes') })] }), overview && overview.pendingTextbookPages > 0 && _jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('wbParentPages').replace('{n}', String(overview.pendingTextbookPages)) }), openManageBooks && _jsx(Button, { size: "sm", variant: "outline", onClick: openManageBooks, children: t('wbParentGoBooks') })] }), overview && overview.pendingAudioTranscripts > 0 && _jsxs("div", { className: css.section, children: [_jsx("strong", { children: t('wbParentAudio').replace('{n}', String(overview.pendingAudioTranscripts)) }), overview.pendingAudio.slice(0, 5).map(item => _jsxs("div", { className: css.between, children: [_jsxs("small", { children: [item.bookTitle, " \u00B7 ", item.lessonTitle, " \u00B7 ", item.title] }), openKnowledgeLesson && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openKnowledgeLesson(sessionId, item.bookId, item.lessonId, item.audioId), children: t('wbParentGoAudio') })] }, `${item.bookId}:${item.audioId}`))] }), overview && overview.unassessedAttempts > 0 && _jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('wbParentUnassessed').replace('{n}', String(overview.unassessedAttempts)) }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { selectTopic(''); filter('all', 'unassessed'); setTab('records'); }, children: t('wbParentGoRecords') })] })] }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: () => setTab('weekly'), children: t('wbParentGoWeekly') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => setTab('basic'), children: t('wbNotes') }), openRewards && _jsx(Button, { size: "sm", variant: "outline", onClick: openRewards, children: t('wbParentGoRewards') })] })] });
            })(), tab === 'weekly' && !isScopedEvidence && data.weekly && (_jsx(WeeklyReview, { review: data.weekly, learnerName: profile.fields.name, partial: data.partial, available: available && !busy, rewards: data.rewards, diorama: buildWeeklyDioramaHighlight(data.rewards, { from: data.weekly.from, to: data.weekly.to }), t: t, synthesizeSpeech: synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined, exportMp4: exportExplainerMp4 ? (request, signal) => exportExplainerMp4(sessionId, request, signal) : undefined, practice: selected => { void run(() => practice(selected)); }, open: row => row.exam && openExamAttempt ? openExamAttempt(row.sessionId, row.exam.attemptId) : row.courseId ? openCourse(row.courseId) : void run(() => actions.openSession(row.sessionId)) })), tab === 'basic' && !isScopedEvidence ? _jsxs(_Fragment, { children: [_jsx("p", { className: css.notice, children: t('wbParentNotice') }), _jsxs("form", { className: css.form, onSubmit: event => {
                            event.preventDefault();
                            void run(async () => {
                                const result = await actions.update(sessionId, { action: 'save', revision: draft?.revision ?? profile.revision, fields });
                                setSaved(result);
                                setDraft(undefined);
                                notify(t('wbSaved'), true);
                            });
                        }, children: [_jsxs("label", { children: [t('wbName'), _jsx("input", { className: css.input, name: "name", maxLength: 40, value: fields.name, disabled: busy, onChange: event => setDraft({ revision: draft?.revision ?? profile.revision, fields: { ...fields, name: event.target.value } }) })] }), _jsxs("label", { children: [t('wbGrade'), _jsx("input", { className: css.input, name: "grade", maxLength: 40, value: fields.grade, disabled: busy, onChange: event => setDraft({ revision: draft?.revision ?? profile.revision, fields: { ...fields, grade: event.target.value } }) })] }), ['progress', 'goal'].map(name => _jsxs("label", { children: [t(name === 'progress' ? 'wbProgress' : 'wbGoal'), _jsx("textarea", { name: name, rows: 3, maxLength: 500, value: fields[name], disabled: busy, onChange: event => setDraft({ revision: draft?.revision ?? profile.revision, fields: { ...fields, [name]: event.target.value } }) })] }, name)), conflict && _jsxs("div", { className: css.notice, role: "alert", children: [_jsx("p", { children: t('wbConflict') }), _jsx(Button, { variant: "outline", size: "sm", onClick: () => setDraft({ fields, revision: profile.revision }), children: t('wbRebase') })] }), _jsxs("div", { className: css.between, children: [_jsx(Button, { variant: "primary", type: "submit", disabled: !available || busy || !!conflict, children: t('wbSave') }), dirty && _jsx(Button, { type: "button", size: "sm", variant: "ghost", disabled: busy, onClick: () => setDraft(undefined), children: t('wbDiscardChanges') })] })] }), _jsxs("section", { className: css.stack, children: [_jsxs("div", { className: css.between, children: [_jsx("h3", { children: t('wbNotes') }), _jsx("small", { children: t('wbNotesCount').replace('{n}', String(profile.notes.length)) })] }), _jsxs("form", { className: css.form, onSubmit: event => {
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
                                }, children: [_jsx("textarea", { "aria-label": t('wbNotes'), rows: 3, maxLength: 1000, required: true, disabled: busy, placeholder: t('wbNotePlaceholder'), value: note, onChange: event => setNote(event.target.value) }), _jsx(Button, { variant: "primary", type: "submit", disabled: !available || busy || !note.trim(), children: t('wbAddNote') })] }), [...profile.notes].reverse().map(row => _jsxs("article", { className: css.card, children: [_jsx("p", { children: row.text }), _jsxs("small", { children: [t('wbParentNote'), " \u00B7 ", row.at === null ? t('wbTimeUnknown') : new Date(row.at).toLocaleString()] })] }, row.id))] })] }) : _jsxs(_Fragment, { children: [tab === 'knowledge' && !isScopedEvidence && _jsxs(_Fragment, { children: [_jsxs("div", { className: css.section, children: [_jsx("div", { className: css.filters, role: "group", "aria-label": t('wbFilters'), children: ['all', 'chinese', 'math', 'english'].map(value => _jsx(Button, { size: "sm", variant: subject === value ? 'primary' : 'ghost', "aria-pressed": subject === value, onClick: () => setSubject(value), children: t(value === 'all' ? 'wbAll' : value) }, value)) }), data.topics.length > 0 && _jsx("div", { className: css.filters, role: "group", "aria-label": t('wbTopics'), children: ['all', 'focus', 'good'].map(value => _jsx(Button, { size: "sm", variant: stateFilter === value ? 'outline' : 'ghost', "aria-pressed": stateFilter === value, onClick: () => setStateFilter(value), children: t(value === 'all' ? 'wbStateAll' : value === 'focus' ? 'wbStateFocus' : 'wbStateGood') }, value)) })] }), data.english && (subject === 'all' || subject === 'english') && (_jsxs("article", { className: css.card, "aria-label": t('wbEnglish'), children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('wbEnglish') }), _jsx("span", { className: badgeClass('info'), children: t('english') })] }), _jsx("small", { children: t('wbEnglishListening').replace('{n}', String(data.english.listeningAttempts)).replace('{m}', String(data.english.listeningLessons)) }), data.english.practiceAttempts !== undefined && _jsx("small", { children: t('wbEnglishPractice').replace('{n}', String(data.english.practiceAttempts)).replace('{m}', String(data.english.practiceLessons ?? 0)) }), ((data.english.roleplayAttempts ?? 0) > 0 || (data.english.vocabularyAttempts ?? 0) > 0) && _jsx("small", { children: t('wbEnglishActivity').replace('{r}', String(data.english.roleplayAttempts ?? 0)).replace('{v}', String(data.english.vocabularyAttempts ?? 0)) }), _jsx("small", { children: t('wbEnglishWords').replace('{n}', String(data.english.vocabulary)) }), data.english.mistakeTags && Object.keys(data.english.mistakeTags).length > 0 && _jsxs("small", { children: [t('wbEnglishMistakes'), "\uFF1A", Object.entries(data.english.mistakeTags).map(([tag, count]) => `${t(tag === 'spelling' ? 'tagSpelling' : tag === 'grammar' ? 'tagGrammar' : tag === 'vocabulary' ? 'tagVocabulary' : tag === 'comprehension' ? 'tagComprehension' : 'tagListening')} ${count}`).join(' · ')] }), !!data.english.writingPortfolio?.length && _jsx(WritingPortfolio, { subject: "english", entries: data.english.writingPortfolio, openSession: id => { void run(() => actions.openSession(id)); }, t: t })] })), data.chinese && (subject === 'all' || subject === 'chinese') && (_jsxs("article", { className: css.card, "aria-label": t('wbChinese'), children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('wbChinese') }), _jsx("span", { className: badgeClass('info'), children: t('chinese') })] }), _jsx("small", { children: t('wbChineseReading').replace('{n}', String(data.chinese.readingAttempts)).replace('{m}', String(data.chinese.readingLessons)) }), _jsxs("small", { children: [t('wbChineseWords').replace('{n}', String(data.chinese.wordbook)), data.chinese.wordbook > 0 && `（${['char-read', 'char-write', 'word', 'polyphone', 'sentence'].filter(cat => data.chinese.wordbookByCategory[cat] > 0).map(cat => `${t(cat === 'char-read' ? 'zhCatCharRead' : cat === 'char-write' ? 'zhCatCharWrite' : cat === 'word' ? 'zhCatWord' : cat === 'polyphone' ? 'zhCatPolyphone' : 'zhCatSentence')} ${data.chinese.wordbookByCategory[cat]}`).join(' · ')}）`] }), Object.keys(data.chinese.mistakeTags).length > 0 && _jsxs("small", { children: [t('wbChineseMistakes'), "\uFF1A", Object.entries(data.chinese.mistakeTags).map(([tag, count]) => `${t(tag === 'pinyin' ? 'tagPinyin' : tag === 'typo' ? 'tagTypo' : tag === 'polyphone' ? 'tagPolyphone' : tag === 'word-usage' ? 'tagWordUsage' : tag === 'recitation' ? 'tagRecitation' : tag === 'sentence' ? 'tagSentence' : 'tagReading')} ${count}`).join(' · ')] }), !!data.chinese.writingPortfolio?.length && _jsx(WritingPortfolio, { entries: data.chinese.writingPortfolio, openSession: id => { void run(() => actions.openSession(id)); }, t: t })] })), data.math && (subject === 'all' || subject === 'math') && (_jsxs("article", { className: css.card, "aria-label": t('wbMath'), children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('wbMath') }), _jsx("span", { className: badgeClass('info'), children: t('math') })] }), _jsx("small", { children: t('wbMathPractice').replace('{n}', String(data.math.practiceAttempts)).replace('{m}', String(data.math.practiceLessons)) }), _jsxs("small", { children: [t('wbMathNotebook').replace('{n}', String(data.math.notebook)), data.math.notebook > 0 && `（${['formula', 'unit', 'method', 'pitfall'].filter(cat => data.math.notebookByCategory[cat] > 0).map(cat => `${t(cat === 'formula' ? 'mathCatFormula' : cat === 'unit' ? 'mathCatUnit' : cat === 'method' ? 'mathCatMethod' : 'mathCatPitfall')} ${data.math.notebookByCategory[cat]}`).join(' · ')}）`] }), Object.keys(data.math.mistakeTags).length > 0 && _jsxs("small", { children: [t('wbMathMistakes'), "\uFF1A", Object.entries(data.math.mistakeTags).map(([tag, count]) => `${t(tag === 'calculation' ? 'tagCalculation' : tag === 'concept' ? 'tagConcept' : tag === 'reading-condition' ? 'tagReadingCondition' : tag === 'modeling' ? 'tagModeling' : tag === 'unit-format' ? 'tagUnitFormat' : tag === 'geometry-visual' ? 'tagGeometryVisual' : 'tagVerification')} ${count}`).join(' · ')] })] })), filteredTopics.map(row => {
                                const tone = statusTone(row.status);
                                return _jsxs("article", { className: css.topicCard, "data-tone": tone, children: [_jsxs("button", { type: "button", className: css.topicTrigger, onClick: () => { selectTopic(row.id); setPage(0); }, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: row.title }), _jsx("span", { className: badgeClass(tone), children: statusLabel(row.status, t) })] }), _jsx("small", { children: [subjectName(row.subject, t), row.activityKind ? activityLabel(row.activityKind, t) : '', row.lessonTitle, t('wbCount').replace('{n}', String(row.evidenceCount))].filter(Boolean).join(' · ') }), row.latestAt !== null && _jsxs("small", { children: [t('wbLatestAt'), " \u00B7 ", new Date(row.latestAt).toLocaleDateString()] })] }), row.prerequisites && row.prerequisites.length > 0 && _jsxs("div", { className: css.section, children: [_jsxs("small", { children: [t('wbPrereqTitle'), "\uFF1A", row.prerequisites.map(pre => `${pre.title}（${statusLabel(pre.status, t)}）`).join(' · ')] }), _jsx("div", { className: css.filters, children: row.prerequisites.filter(pre => pre.selectable).map(pre => {
                                                        const target = data.topics.find(item => item.id === pre.topicId);
                                                        return target ? _jsxs(Button, { size: "sm", variant: "ghost", disabled: !available || busy, onClick: () => void run(() => practice(target)), children: [t('wbPrereqPractice'), "\uFF1A", pre.title] }, pre.topicId) : null;
                                                    }) })] }), row.selection && _jsxs("div", { className: css.between, children: [_jsx(Button, { size: "sm", variant: FOCUS_STATUSES.has(row.status) ? 'outline' : 'ghost', disabled: !available || busy, onClick: () => void run(() => practice(row)), children: t('wbPractice') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => { selectTopic(row.id); setPage(0); }, children: t('wbEvidence') })] })] }, row.id);
                            }), !data.topics.length && _jsx("p", { className: css.notice, children: t('wbNoEvidence') }), data.topics.length > 0 && !filteredTopics.length && _jsxs("div", { className: css.notice, children: [_jsx("p", { children: t('wbFilterEmpty') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { setSubject('all'); setStateFilter('all'); }, children: t('wbClearFilter') })] }), _jsx("p", { className: css.muted, children: t('wbTopicScope') })] }), (isScopedEvidence || tab === 'records') && _jsxs(_Fragment, { children: [topicId && topic && _jsxs("article", { className: css.card, "data-tone": statusTone(topic.status), children: [_jsxs("div", { className: css.between, children: [_jsx("h3", { children: topic.title }), _jsx("span", { className: badgeClass(statusTone(topic.status)), children: statusLabel(topic.status, t) })] }), _jsx("small", { children: [subjectName(topic.subject, t), topic.activityKind ? activityLabel(topic.activityKind, t) : '', topic.lessonTitle, t('wbCount').replace('{n}', String(topic.evidenceCount))].filter(Boolean).join(' · ') }), topic.selection ? _jsxs("div", { className: css.filters, children: [_jsx(Button, { variant: "primary", size: "sm", disabled: !available || busy, onClick: () => void run(() => practice(topic)), children: t('wbPractice') }), _jsx(Button, { variant: "ghost", size: "sm", onClick: () => { selectTopic(''); filter('all', 'all'); setTab('records'); }, children: t('wbShowAllRecords') })] }) : _jsx("p", { className: css.muted, children: t('wbSourceChanged') })] }), (courseId || evidenceId) && !topicId && _jsxs("div", { className: css.filterBanner, children: [_jsx("span", { children: t('wbFilterContext') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => { selectTopic(''); filter('all', 'all'); setTab('records'); }, children: t('wbShowAllRecords') })] }), !isScopedEvidence && tab === 'records' && _jsxs("div", { className: css.section, children: [(data.unassessedCount ?? 0) > 0 && _jsx("p", { className: css.notice, role: "status", children: t('wbUnassessedNotice').replace('{n}', String(data.unassessedCount)) }), _jsxs("div", { className: css.between, children: [_jsx("small", { children: t('wbLoaded').replace('{n}', String(filteredEvidence.length)) }), _jsx("small", { children: t('wbCount').replace('{n}', String(data.total)) })] }), (data.evidence.length > 0 || hasFilter) && _jsxs("div", { className: css.filters, children: [_jsxs("select", { "aria-label": t('wbRecords'), value: sourceFilter, onChange: event => filter(event.target.value, outcomeFilter), children: [_jsx("option", { value: "all", children: t('wbSourceAll') }), _jsx("option", { value: "conversation", children: t('wbInteractive') }), _jsx("option", { value: "classroom", children: t('wbOfficial') }), _jsx("option", { value: "exam", children: t('wbExam') }), _jsx("option", { value: "workbook", children: t('wbWorkbooks') }), _jsx("option", { value: "practice", children: t('wbQuickPractice') })] }), _jsxs("select", { "aria-label": t('wbTopics'), value: outcomeFilter, onChange: event => filter(sourceFilter, event.target.value), children: [_jsx("option", { value: "all", children: t('wbOutcomeAll') }), _jsx("option", { value: "correct", children: t('wbCorrect') }), _jsx("option", { value: "incorrect", children: t('wbIncorrect') }), _jsx("option", { value: "unknown", children: t('wbVerifiedUnknown') }), _jsx("option", { value: "unassessed", children: t('wbFilterUnassessed') })] })] })] }), !data.evidence.length && !hasFilter && _jsx("p", { className: css.notice, children: t(evidenceId ? 'rwMissing' : 'wbNoEvidence') }), hasFilter && !filteredEvidence.length && _jsxs("div", { className: css.notice, children: [_jsx("p", { children: t('wbFilterEmpty') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => filter('all', 'all'), children: t('wbClearFilter') })] }), filteredEvidence.map(row => {
                                const unsaved = needsAssessment(row);
                                const tone = unsaved ? 'warn' : outcomeTone(row.outcome);
                                const outcomeText = row.outcome === 'correct'
                                    ? t('wbCorrect')
                                    : row.outcome === 'incorrect'
                                        ? t('wbIncorrect')
                                        : unsaved
                                            ? t('wbUnassessedPending')
                                            : t('wbVerifiedUnknown');
                                return _jsxs("article", { className: css.evidenceCard, "data-tone": tone, children: [_jsxs("div", { className: css.between, children: [_jsx("small", { children: row.at === null ? t('wbTimeUnknown') : new Date(row.at).toLocaleString() }), _jsx("span", { className: badgeClass(tone), children: outcomeText })] }), _jsx("h3", { children: row.question || row.title }), _jsxs("p", { className: css.evidenceAnswer, children: [t('contentAnswer'), ": ", row.answer] }), _jsxs("div", { className: css.evidenceMeta, children: [_jsx("span", { className: css.badge, children: t(row.source === 'classroom' ? 'wbOfficial' : row.source === 'exam' ? 'wbExam' : row.source === 'workbook' ? 'wbWorkbooks' : row.source === 'practice' ? 'wbQuickPractice' : 'wbInteractive') }), _jsx("span", { className: css.badge, children: t(row.hint === 'independent' ? 'wbIndependent' : row.hint === 'assisted' ? 'wbHelped' : 'wbHintUnknown') }), row.grade !== undefined && _jsxs("span", { className: css.badge, children: [t(row.source === 'exam' ? 'wbExamScore' : 'contentScore'), ": ", row.grade ?? t('contentPending'), row.exam ? ` / ${row.exam.maxPoints}` : ''] })] }), row.exam && _jsxs("small", { children: [row.exam.code, " \u00B7 v", row.exam.versionId.slice(0, 8), " \u00B7 ", row.grade ?? 0, " / ", row.exam.maxPoints] }), row.feedback && _jsxs("details", { children: [_jsx("summary", { children: t(row.source === 'classroom' ? 'wbOfficial' : unsaved ? 'recentFeedback' : 'wbTutor') }), _jsx("p", { children: row.feedback })] }), row.recording && _jsx("small", { children: t('recentRecording') }), _jsxs("div", { className: css.between, children: [row.exam
                                                    ? _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openExamAttempt?.(row.sessionId, row.exam.attemptId), children: t('wbOriginal') })
                                                    : _jsx(Button, { size: "sm", variant: "ghost", onClick: () => row.courseId ? openCourse(row.courseId) : void run(() => actions.openSession(row.sessionId)), children: t('wbOriginal') }), unsaved && actions.recoverAssessment && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(() => recoverAssessment(row)), children: t('wbRecoverAssessment') })] })] }, row.id);
                            }), data.total > 30 && _jsxs("div", { className: css.between, children: [_jsx(Button, { size: "sm", variant: "ghost", disabled: page === 0 || !available, onClick: () => setPage(page - 1), children: t('wbPrevious') }), _jsx("small", { children: t('wbPage').replace('{n}', String(page + 1)) }), _jsx(Button, { size: "sm", variant: "ghost", disabled: (page + 1) * 30 >= data.total || !available, onClick: () => setPage(page + 1), children: t('wbNext') })] })] })] })] });
}
//# sourceMappingURL=learning-profile.js.map