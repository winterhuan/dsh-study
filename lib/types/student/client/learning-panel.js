import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Sidebar material selection defers the learning-mode decision until a lesson is chosen. */
import { useEffect, useRef, useState } from 'react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { audioBelongsToLesson } from "../knowledge/audio-schema.js";
import { knowledgeAddress } from "./resource.js";
import { mistakeAddress } from "./mistakes-resource.js";
import { requestKnowledgeSection } from "./knowledge-intent.js";
import { matchesListeningResume } from "./listening-recovery.js";
import { readListeningResume, removeListeningResume } from "./listening-resume.js";
import css from './workbench.module.css';
const choices = { passage: 'learningPassage', audio: 'learningAudio', mistake: 'learningMistake' };
function transcriptLabel(summary, t) {
    if (!summary || summary.state === 'none')
        return t('listeningTranscriptMissing');
    if (summary.state === 'draft')
        return t('listeningTranscriptDraft');
    if (summary.state === 'stale')
        return t('listeningTranscriptStale');
    return t('listeningTranscriptReady').replace('{n}', String(summary.segments));
}
export function LearningPanel({ sessionId, workspace, visible, useResource, startTutoring, submitCourse, openKnowledge, openCourse, openKnowledgeLesson, done, notify, working, t }) {
    const [kind, setKind] = useState('passage');
    const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState(''), [generation, setGeneration] = useState(false);
    const [query, setQuery] = useState(''), [subject, setSubject] = useState('all');
    const [drafts, setDrafts] = useState({});
    const [refresh, setRefresh] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const lock = useRef(false), request = useRef(undefined);
    const catalog = useResource(visible && kind !== 'mistake' ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '');
    const mistakes = useResource(visible && kind === 'mistake' ? mistakeAddress(sessionId, refresh) : '');
    const books = catalog.value?.kind === 'catalog' ? catalog.value.books.filter(item => item.book.enabled !== false) : [];
    const book = books.find(item => item.book.id === bookId);
    const lesson = book?.index?.lessons.find(item => item.id === lessonId);
    const resource = kind === 'mistake' ? mistakes : catalog;
    const disabled = busy || working || resource.status !== 'live';
    const valid = book?.indexState === 'current' && !!lesson && lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent));
    const selection = book?.index && lesson ? { bookId, lessonId, indexSha256: book.index.review.candidateSha256 } : undefined;
    const key = JSON.stringify([bookId, lessonId]);
    const search = query.trim().toLocaleLowerCase();
    const matches = (text, value) => (subject === 'all' || subject === value) && text.toLocaleLowerCase().includes(search);
    async function start(value) {
        if (lock.current)
            return;
        lock.current = true;
        setBusy(true);
        setError('');
        const signature = JSON.stringify(value);
        if (request.current?.key !== signature)
            request.current = { key: signature, id: crypto.randomUUID() };
        try {
            if (!('kind' in value))
                await submitCourse(sessionId, value, request.current.id);
            else
                await startTutoring(sessionId, value, request.current.id);
            request.current = undefined;
            notify(t('wbSent'), true);
            done();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('menuUnavailable'));
        }
        finally {
            lock.current = false;
            setBusy(false);
        }
    }
    const resume = readListeningResume(sessionId, workspace);
    const audio = (kind === 'audio' || resume) ? books.flatMap(item => item.indexState === 'current' ? (item.audio ?? []).flatMap(recording => {
        const summary = item.transcripts?.[recording.id];
        return item.index.lessons.filter(row => row.pageIds.every(id => item.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent)) && audioBelongsToLesson(recording, row)).map(row => ({
            recording, row, book: item, summary,
            resume: resume && summary?.state === 'reviewed' && matchesListeningResume(resume, {
                bookId: item.book.id, lessonId: row.id, indexSha256: item.index.review.candidateSha256,
                audioId: recording.id, sha256: recording.sha256, revision: summary.revision, total: summary.segments,
            }) ? resume : undefined,
        }));
    }) : []) : [];
    useEffect(() => {
        if (resume && catalog.status === 'live' && catalog.value?.kind === 'catalog' && !audio.some(item => item.resume))
            removeListeningResume(resume);
    }, [catalog.value, catalog.status, resume?.updatedAt]);
    const mistakeRows = mistakes.value?.rows ?? [];
    const batchSubjectById = new Map();
    if (kind === 'mistake') {
        for (const row of mistakeRows) {
            if (row.value && 'subject' in row.value)
                batchSubjectById.set(row.value.id, row.value.subject);
        }
    }
    const questions = kind === 'mistake'
        ? mistakeRows
            .flatMap(row => row.value && 'stem' in row.value && row.value.confirmed ? [{ question: row.value, revision: row.revision }] : [])
            .filter(({ question }) => matches(question.number + ' ' + question.stem, batchSubjectById.get(question.batchId) ?? ''))
            .sort((a, b) => b.revision - a.revision)
        : [];
    return _jsxs("div", { className: css.stack, children: [_jsxs("header", { className: css.between, children: [_jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => {
                            setError('');
                            if (generation)
                                setGeneration(false);
                            else if (lessonId)
                                setLessonId('');
                            else if (bookId)
                                setBookId('');
                            else
                                done();
                        }, children: t('wbBack') }), _jsx("h2", { children: t(generation ? 'wbGenerate' : lesson ? 'wbMode' : book ? 'wbSelectLesson' : 'wbSelf') })] }), error && _jsx("p", { role: "alert", children: error }), resource.failure && _jsx("p", { role: "alert", children: resource.failure.message }), resource.status !== 'live' && resource.status !== 'failed' && _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('menuLoading'), children: _jsx("span", {}) }), !bookId && _jsxs(_Fragment, { children: [_jsx(SegmentedControl, { id: "workbench-materials", label: t('wbMaterials'), value: kind, onChange: value => { setKind(value); setQuery(''); setSubject('all'); setError(''); }, options: Object.entries(choices).map(([value, label]) => ({ value: value, label: t(label) })) }), _jsx("input", { type: "search", className: css.input, "aria-label": t('learningFilter'), placeholder: t('learningFilter'), value: query, onChange: event => setQuery(event.target.value) }), _jsx("div", { className: css.filters, role: "group", "aria-label": t('wbFilters'), children: ['all', 'chinese', 'math', 'english'].map(value => _jsx(Button, { size: "sm", variant: subject === value ? 'primary' : 'ghost', "aria-pressed": subject === value, onClick: () => setSubject(value), children: t(value === 'all' ? 'wbAll' : value) }, value)) }), kind === 'passage' && books.filter(item => matches(item.book.title + ' ' + item.index?.lessons.map(row => row.title).join(' '), item.book.subject)).map(item => _jsxs(Button, { variant: "outline", className: css.choice, onClick: () => setBookId(item.book.id), children: [_jsx("strong", { children: item.book.title }), item.indexState !== 'current' && _jsx("small", { children: t('wbStale') })] }, item.book.id)), kind === 'audio' && audio.some(item => !item.summary || item.summary.state !== 'reviewed') && _jsx("p", { className: css.notice, role: "status", children: t('listeningPendingBanner').replace('{n}', String(audio.filter(item => !item.summary || item.summary.state !== 'reviewed').length)) }), kind === 'audio' && audio.filter(item => matches(item.book.book.title + item.row.title + item.recording.title, item.book.book.subject)).map(({ book: item, row, recording, summary, resume }) => _jsxs("article", { className: css.card, children: [_jsx("h3", { children: recording.title }), _jsxs("p", { children: [item.book.title, " \u00B7 ", row.title, " \u00B7 ", t(item.book.subject)] }), _jsxs("small", { className: css.muted, children: [transcriptLabel(summary, t), resume ? ' · ' + t('listeningResume').replace('{n}', String(resume.index + 1)) : ''] }), (!summary || summary.state !== 'reviewed') && _jsx("small", { className: css.muted, children: t('listeningWhole') }), _jsxs("div", { className: css.between, children: [_jsx(Button, { size: "sm", disabled: disabled, onClick: () => void start({ kind: 'audio', bookId: item.book.id, lessonId: row.id, indexSha256: item.index.review.candidateSha256, audioId: recording.id, sha256: recording.sha256 }), children: t('listeningStart') }), openKnowledgeLesson && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openKnowledgeLesson(sessionId, item.book.id, row.id, recording.id), children: t('listeningReviewSentences') })] })] }, recording.id + row.id)), kind === 'mistake' && questions.map(({ question, revision }) => _jsxs("article", { className: css.card, children: [_jsx("h3", { children: question.number }), _jsx("p", { children: question.stem }), _jsx(Button, { size: "sm", disabled: disabled, onClick: () => void start({ kind: 'mistake', mistakeId: question.id, revision }), children: t('learningMistake') })] }, question.id)), resource.status === 'live' && (kind === 'passage' ? !books.some(item => matches(item.book.title + ' ' + item.index?.lessons.map(row => row.title).join(' '), item.book.subject)) : kind === 'audio' ? !audio.some(item => matches(item.book.book.title + item.row.title + item.recording.title, item.book.book.subject)) : !questions.length) && _jsxs("div", { className: css.section, children: [_jsx("p", { children: t(search ? 'learningNoMatch' : 'learningEmpty') }), !search && _jsx(Button, { size: "sm", variant: "primary", onClick: () => { if (kind === 'passage')
                                    requestKnowledgeSection('manage');
                                else if (kind === 'mistake')
                                    requestKnowledgeSection('mistakes');
                                else
                                    requestKnowledgeSection('shelf'); openKnowledge(); }, children: t(kind === 'passage' ? 'listeningOpenManage' : 'wbManage') })] })] }), bookId && !lessonId && _jsxs(_Fragment, { children: [_jsx("h3", { children: book?.book.title }), book?.indexState === 'current' ? book.index.lessons.filter(row => !row.supplemental).map(row => _jsx(Button, { variant: "outline", className: css.choice, onClick: () => setLessonId(row.id), children: row.title }, row.id)) : _jsx("p", { role: "status", children: t('wbStale') })] }), lessonId && _jsxs(_Fragment, { children: [_jsx("p", { className: css.muted, children: book?.book.title }), _jsx("h3", { children: lesson?.title }), !valid && _jsx("p", { role: "status", children: t('wbStale') }), generation ? _jsxs("form", { className: css.form, onSubmit: event => { event.preventDefault(); if (valid && selection)
                            void start({ bookId, indexSha256: selection.indexSha256, target: { lessonId }, mode: 'course', ...(drafts[key]?.trim() ? { requirement: drafts[key].trim() } : {}) }); }, children: [_jsxs("label", { children: [t('teachingRequest'), _jsx("textarea", { maxLength: 2000, value: drafts[key] ?? '', onChange: event => setDrafts(previous => ({ ...previous, [key]: event.target.value })) })] }), _jsx(Button, { variant: "primary", type: "submit", disabled: disabled || !valid, children: t('wbSubmitCourse') })] }) : _jsxs("div", { className: css.stack, children: [_jsxs(Button, { className: css.choice + ' ' + css.choiceRecommended, variant: "outline", disabled: disabled || !valid, onClick: () => { if (selection)
                                    void start({ kind: 'passage', ...selection }); }, children: [_jsx("span", { className: css.badge, children: t('wbRecommended') }), _jsx("strong", { children: t('wbInteractive') }), _jsx("small", { children: t('wbInteractiveHelpDetail') })] }), (book?.book.subject === 'english' || book?.book.subject === 'chinese') && valid && lesson && !lesson.supplemental && lesson.pageIds.length > 0 && lesson.pageIds.length <= 20 && _jsxs("section", { "aria-label": t(book.book.subject === 'chinese' ? 'chineseRoleplay' : 'roleplay'), children: [_jsx("h3", { children: t(book.book.subject === 'chinese' ? 'chineseRoleplay' : 'roleplay') }), ['script', 'blind'].map(mode => _jsx(Button, { variant: "outline", disabled: disabled, onClick: () => { if (selection)
                                            void start({ kind: 'roleplay', mode, ...selection }); }, children: t(book.book.subject === 'chinese' ? (mode === 'script' ? 'chineseRoleplayScript' : 'chineseRoleplayBlind') : (mode === 'script' ? 'roleplayScript' : 'roleplayBlind')) }, mode))] }), book?.book.subject === 'english' && valid && lesson && !lesson.supplemental && lesson.pageIds.length > 0 && lesson.pageIds.length <= 20 && _jsxs("div", { className: css.filters, children: [_jsx(Button, { variant: "outline", disabled: disabled, onClick: () => { if (selection)
                                            void start({ kind: 'recitation', ...selection }); }, children: t('englishReciteAction') }), _jsx(Button, { variant: "outline", disabled: disabled, onClick: () => { if (selection)
                                            void start({ kind: 'writing', ...selection }); }, children: t('englishWritingAction') })] }), book?.book.subject === 'chinese' && valid && lesson && !lesson.supplemental && lesson.pageIds.length > 0 && lesson.pageIds.length <= 20 && _jsxs("div", { className: css.filters, children: [_jsx(Button, { variant: "outline", disabled: disabled, onClick: () => { if (selection)
                                            void start({ kind: 'recitation', ...selection }); }, children: t('chineseReciteAction') }), _jsx(Button, { variant: "outline", disabled: disabled, onClick: () => { if (selection)
                                            void start({ kind: 'writing', ...selection }); }, children: t('chineseWritingAction') })] }), book?.book.subject === 'math' && valid && lesson && !lesson.supplemental && lesson.pageIds.length > 0 && lesson.pageIds.length <= 20 && _jsxs("div", { className: css.filters, children: [_jsx(Button, { variant: "outline", disabled: disabled, onClick: () => { if (selection)
                                            void start({ kind: 'math-example', ...selection }); }, children: t('mathExampleAction') }), _jsx(Button, { variant: "outline", disabled: disabled, onClick: () => { if (selection)
                                            void start({ kind: 'math-variant', ...selection }); }, children: t('mathVariantAction') })] }), _jsxs(Button, { className: css.choice, variant: "outline", disabled: disabled || !valid, onClick: () => setGeneration(true), children: [_jsx("strong", { children: t('wbGenerate') }), _jsx("small", { children: t('wbGenerateHelpDetail') })] })] }), !!book?.courses?.some(course => course.chapterId === lessonId) && _jsxs("section", { className: css.stack, children: [_jsx("h3", { children: t('wbExisting') }), book.courses.filter(course => course.chapterId === lessonId).map(course => _jsx(Button, { variant: "ghost", onClick: () => openCourse(course.id), children: course.title }, course.id))] })] }), _jsxs("footer", { className: css.between, children: [_jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => { setRefresh(value => value + 1); setError(''); }, children: t('wbRefresh') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: openKnowledge, children: t('wbManage') })] })] });
}
//# sourceMappingURL=learning-panel.js.map