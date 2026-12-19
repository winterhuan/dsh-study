import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { MistakeSuggestions } from "./mistake-suggestions.js";
/** Human confirmation is the only path from recognition candidates to the notebook. */
import { useEffect, useRef, useState } from 'react';
import { Button, MarkdownText, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { CHINESE_ERROR_TAGS, ENGLISH_ERROR_TAGS, MATH_ERROR_TAGS } from "../mistakes/schema.js";
import { mistakeAddress } from "./mistakes-resource.js";
import { MistakePreview, MistakeSources } from "./mistakes-source.js";
import { knowledgeLinks } from "../knowledge/links.js";
import { knowledgeAddress } from "./resource.js";
import { splitPageAnnotations } from "./knowledge/annotations.js";
import css from './mistakes.module.css';
const ERROR_TAG_KEYS = {
    spelling: 'tag_spelling', grammar: 'tag_grammar', vocabulary: 'tag_vocabulary', comprehension: 'tag_comprehension', listening: 'tag_listening',
    pinyin: 'tag_pinyin', typo: 'tag_typo', polyphone: 'tag_polyphone', 'word-usage': 'tag_word-usage', recitation: 'tag_recitation', sentence: 'tag_sentence', reading: 'tag_reading',
    calculation: 'tag_calculation', concept: 'tag_concept', 'reading-condition': 'tag_reading-condition', modeling: 'tag_modeling', 'unit-format': 'tag_unit-format', 'geometry-visual': 'tag_geometry-visual', verification: 'tag_verification',
};
function mistakeStage(status) {
    if (!status || status === 'unknown')
        return 'redo';
    if (status === 'stable')
        return 'consolidated';
    if (status === 'progress' || status === 'review')
        return 'check';
    return 'correct';
}
const STAGE_LABELS = {
    redo: 'stageRedo',
    correct: 'stageCorrect',
    check: 'stageCheck',
    consolidated: 'stageConsolidated',
};
const question = (row) => row.value !== null && row.key.startsWith('question/');
const capture = (row) => row.value !== null && row.key.startsWith('batch/');
const recognitionKeys = { received: 'received', running: 'recognizing', ready: 'recognized', failed: 'recognitionFailed' };
const notebooks = ['math', 'chinese', 'english', 'other'];
const sameLink = (a, b) => ['bookId', 'pageId', 'lessonId', 'conceptId', 'indexSha256', 'contentSha256', 'label'].every(k => a[k] === b[k]);
function Text({ text, t }) { return _jsx(MarkdownText, { text: text, omitHtml: true, labels: { code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('original') }, pathImages: { resolve: () => undefined } }); }
function LinkedPage({ session, link, active, useResource, t }) {
    const [open, setOpen] = useState(false);
    const catalog = useResource(active && open ? knowledgeAddress(session, { kind: 'catalog' }) : '');
    const page = catalog.value?.kind === 'catalog' ? catalog.value.books.find(b => b.book.id === link.bookId)?.pages.find(p => p.id === link.pageId) : undefined;
    const resource = useResource(active && open && page ? knowledgeAddress(session, { kind: 'page', bookId: link.bookId, pageId: page.id, revision: page.revision }) : '');
    const value = resource.value?.kind === 'page' ? resource.value : undefined;
    const body = splitPageAnnotations(value?.markdown ?? '');
    const labels = { code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('original') };
    const images = { resolve: (path) => value?.images?.[path] };
    return _jsxs("details", { onToggle: event => setOpen(event.currentTarget.open), children: [_jsxs("summary", { children: [t('openBook'), " \u00B7 ", link.label] }), open && (value ? _jsxs(_Fragment, { children: [_jsx(MarkdownText, { text: body.text, omitHtml: true, labels: labels, pathImages: images }), body.annotation && _jsxs("details", { children: [_jsx("summary", { children: t('pronunciation') }), _jsx(MarkdownText, { text: body.annotation, omitHtml: true, labels: labels, pathImages: images })] })] }) : _jsx("p", { children: resource.failure?.message ?? t('noText') }))] });
}
/** Subject browsing remains mounted behind intake and question dialogs. */
export function MistakePanel(props) { return _jsx(MistakeNotebook, { ...props }, props.sessionId); }
function MistakeNotebook({ active = true, sessionId, bookId, pageIds, mistakeStates, useResource, t, mistakeActions }) {
    const [refresh, setRefresh] = useState(0), [mode, setMode] = useState('notebook');
    const [query, setQuery] = useState(''), [subject, setSubject] = useState(undefined), [id, setId] = useState(undefined);
    const [edit, setEdit] = useState(undefined), [search, setSearch] = useState('');
    const [error, setError] = useState(''), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(undefined);
    const [leaving, setLeaving] = useState(undefined), [saved, setSaved] = useState(undefined);
    const [focusField, setFocusField] = useState(undefined);
    const [step, setStep] = useState(1), [linkReason, setLinkReason] = useState(''), [checkedPhotos, setCheckedPhotos] = useState(false);
    const [queue, setQueue] = useState([]), [intakeId, setIntakeId] = useState(undefined);
    const [selectedIds, setSelectedIds] = useState([]);
    const [filter, setFilter] = useState('all'), [tagFilter, setTagFilter] = useState(''), [stageFilter, setStageFilter] = useState('');
    const [group, setGroup] = useState(''), [practiceIds, setPracticeIds] = useState([]);
    const groupRequest = useRef(undefined);
    const examPaperRequest = useRef(undefined);
    const [last, setLast] = useState(undefined);
    const practiceRequest = useRef(undefined);
    const inFlight = useRef(false), form = useRef(null);
    useEffect(() => {
        if (!focusField)
            return;
        form.current?.querySelector(`[data-field="${focusField}"]`)?.focus();
        setFocusField(undefined);
    }, [focusField]);
    const resource = useResource(active ? mistakeAddress(sessionId, refresh) : '');
    useEffect(() => { if (resource.value)
        setLast(resource.value); }, [resource.value]);
    const value = resource.value ?? last;
    const catalog = useResource(active ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '');
    const rows = value?.rows ?? [], links = catalog.value?.kind === 'catalog' ? knowledgeLinks(catalog.value.books) : [];
    const catalogReady = catalog.value?.kind === 'catalog' && !catalog.failure;
    const batches = rows.filter(capture), questions = rows.filter(question);
    const selected = questions.find(r => r.value.id === id);
    const batch = batches.find(r => r.value.id === (edit?.q.batchId ?? saved?.batchId ?? selected?.value.batchId ?? id));
    const linkSubject = batch?.value.subject ?? subject;
    const subjectLinks = links.filter(link => catalog.value?.kind === 'catalog' && catalog.value.books.some(book => book.book.id === link.bookId && book.book.subject === linkSubject));
    const dirty = !!edit && (JSON.stringify(edit.q) !== edit.original || !!linkReason);
    useEffect(() => {
        if (!dirty)
            return;
        const warn = (event) => { event.preventDefault(); event.returnValue = ''; };
        window.addEventListener('beforeunload', warn);
        return () => window.removeEventListener('beforeunload', warn);
    }, [dirty]);
    const api = mistakeActions(sessionId);
    const retry = () => setRefresh(n => n + 1);
    async function run(action) {
        if (inFlight.current)
            return;
        inFlight.current = true;
        setBusy(true);
        setError('');
        try {
            await action();
            retry();
        }
        catch (e) {
            const message = e instanceof Error ? e.message : t('failed');
            setError(message);
            api.notify?.(message, false);
            retry();
        }
        finally {
            inFlight.current = false;
            setBusy(false);
        }
    }
    function clearEditor() { setEdit(undefined); setSaved(undefined); setError(''); setLinkReason(''); }
    function close() { if (busy)
        return; if (dirty) {
        setLeaving('close');
        return;
    } ; clearEditor(); setId(undefined); setQueue([]); setIntakeId(undefined); }
    function start(q, revision) { setId(q.id); setEdit({ q: structuredClone(q), revision, original: JSON.stringify(q) }); setSearch(''); setSaved(undefined); setStep(1); setLinkReason(''); setError(''); }
    function openQuestion(q, revision, editing) { setQueue([]); setIntakeId(undefined); if (editing)
        start(q, revision);
    else {
        clearEditor();
        setId(q.id);
    } }
    function create(source, pageId) { setIntakeId(source.id); start({ id: crypto.randomUUID(), batchId: source.id, number: '', stem: '', answer: '', reference: '', note: '', judgment: 'unknown', errorTags: [], grading: 'parent', confirmed: false, links: [], regions: [{ pageId, x: 0, y: 0, width: 1, height: 1 }] }, 0); }
    const changed = edit && (selected ? selected.revision !== edit.revision : edit.revision !== 0);
    const update = (next) => edit && setEdit({ ...edit, q: { ...edit.q, ...next } });
    function invalid(message, field) { setError(message); setFocusField(field); }
    function validate(confirmed) {
        if (!edit)
            return false;
        if (confirmed && !edit.q.stem.trim()) {
            setStep(1);
            invalid(t('validationStem'), 'stem');
            return false;
        }
        if (confirmed && edit.q.judgment === 'unknown') {
            setStep(1);
            invalid(t('validationJudgment'), 'judgment');
            return false;
        }
        if (!edit.q.regions.length && !edit.q.examSource || edit.q.regions.some(r => r.width <= 0 || r.height <= 0 || r.x < 0 || r.y < 0 || r.x + r.width > 1.001 || r.y + r.height > 1.001)) {
            setStep(1);
            invalid(t('validationSource'), 'regions');
            return false;
        }
        return true;
    }
    function save(confirmed) {
        if (!edit || changed || !validate(confirmed))
            return;
        if (confirmed && catalogReady && edit.q.links.some(link => !links.some(current => sameLink(current, link)))) {
            setError(t('staleResolve'));
            return;
        }
        if (confirmed && !edit.q.links.length && !linkReason && !edit.q.note.includes(t('reasonNote'))) {
            invalid(t('validationReason'), 'reason');
            return;
        }
        const q = { ...edit.q, confirmed: confirmed || edit.q.confirmed };
        if (confirmed && !q.links.length && linkReason)
            q.note = [q.note, t('reasonNote') + linkReason].filter(Boolean).join('\n');
        if (q.note.length > 8000) {
            setStep(1);
            invalid(t('validationNote'), 'note');
            return;
        }
        void run(async () => {
            await api.command({ action: 'save', question: q, revision: edit.revision, operationId: crypto.randomUUID() });
            setEdit(undefined);
            setSaved(q);
            setSelectedIds(ids => ids.filter(value => value !== q.id));
            api.notify?.(t(q.confirmed ? 'saved' : 'savedDraft'), true);
        });
    }
    function returnIntake() { const target = intakeId ?? batch?.value.id; clearEditor(); setId(target); setQueue([]); }
    const confirmed = questions.filter(q => q.value.confirmed), awaiting = questions.filter(q => !q.value.confirmed), openBatches = batches.filter(b => !b.value.closed);
    const stale = (q) => catalogReady && q.links.some(link => !links.some(current => sameLink(current, link)));
    const groupKey = (link) => JSON.stringify([link.bookId, link.lessonId, link.conceptId ?? '']);
    const practiceLinks = links.filter(link => catalog.value?.kind === 'catalog' && catalog.value.books.some(book => book.book.id === link.bookId && book.book.enabled !== false));
    const linkedQuestions = confirmed.filter(row => !subject || batches.some(batch => batch.value.id === row.value.batchId && batch.value.subject === subject)).flatMap(row => row.value.links).filter(link => practiceLinks.some(current => sameLink(link, current)));
    const groups = [...new Map(practiceLinks.filter(link => link.lessonId && linkedQuestions.some(value => value.bookId === link.bookId && value.lessonId === link.lessonId && (!link.conceptId || value.conceptId === link.conceptId))).map(link => [groupKey(link), link])).entries()];
    const groupLink = groups.find(([key]) => key === group)?.[1];
    const availableTags = subject === 'math' ? MATH_ERROR_TAGS : subject === 'chinese' ? CHINESE_ERROR_TAGS : subject === 'english' ? ENGLISH_ERROR_TAGS : [];
    const filtered = questions.filter(r => r.value.confirmed && (!groupLink || r.value.links.some(link => link.bookId === groupLink.bookId && link.lessonId === groupLink.lessonId && (!groupLink.conceptId || link.conceptId === groupLink.conceptId) && practiceLinks.some(current => sameLink(link, current)))) && (filter === 'all' || (filter === 'unlinked' ? !r.value.links.length : filter === 'staleFilter' ? stale(r.value) : r.value.judgment === 'partial')) && (!tagFilter || r.value.errorTags.includes(tagFilter)) && (!stageFilter || mistakeStage(mistakeStates?.[r.value.id]) === stageFilter) && (!bookId || r.value.links.some(l => l.bookId === bookId && (!pageIds?.length || pageIds.includes(l.pageId)))) && (!subject || batches.find(b => b.value.id === r.value.batchId)?.value.subject === subject) && (r.value.stem + r.value.answer + batches.find(b => b.value.id === r.value.batchId)?.value.title).toLocaleLowerCase().includes(query.toLocaleLowerCase()));
    const pending = openBatches.filter(b => (!subject || b.value.subject === subject) && b.value.title.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
    const candidates = questions.filter(q => q.value.batchId === batch?.value.id && !q.value.confirmed && (!saved?.confirmed || q.value.id !== saved.id));
    const next = questions.find(q => queue.includes(q.value.id) && q.value.id !== saved?.id && !q.value.confirmed && q.value.batchId === intakeId);
    function selectSubject(value) { setSubject(value); setQuery(''); setFilter('all'); setTagFilter(''); setStageFilter(''); setGroup(''); setPracticeIds([]); setMode('notebook'); }
    function confirmAction(request) { setCheckedPhotos(false); setConfirm(request); }
    async function mutate() {
        if (!confirm)
            return;
        const request = confirm;
        await run(async () => {
            await api.command(request);
            setConfirm(undefined);
            clearEditor();
            setId(request.action === 'delete' ? intakeId : undefined);
            api.notify?.(t(request.action === 'delete' ? 'removed' : 'finished'), true);
        });
    }
    const confirmBatch = confirm?.action === 'finish' || confirm?.action === 'clean-empty' ? batches.find(row => row.value.id === confirm.id)?.value : undefined;
    const emptyBatch = confirmBatch && !confirmBatch.pages.length && !questions.some(q => q.value.batchId === confirmBatch.id);
    const finishBlocked = confirmBatch && questions.some(q => q.value.batchId === confirmBatch.id && !q.value.confirmed);
    const dialogFooter = saved ? _jsxs("div", { className: css.toolbar, children: [intakeId && (next ? _jsx(Button, { disabled: busy, onClick: () => start(next.value, next.revision), children: t('reviewNext') }) : _jsx(Button, { onClick: returnIntake, children: t(candidates.length ? 'returnIntake' : 'finishNow') })), _jsx(Button, { variant: "outline", onClick: close, children: t('returnNotebook') }), intakeId && _jsx(Button, { variant: "outline", onClick: returnIntake, children: t('returnIntake') })] }) : edit ? _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { variant: "outline", disabled: busy, onClick: () => { if (dirty)
                    setLeaving('cancel');
                else
                    setEdit(undefined); }, children: t('cancel') }), step === 2 && _jsx(Button, { variant: "outline", disabled: busy, onClick: () => setStep(1), children: t('previousStep') }), !edit.q.confirmed && _jsx(Button, { variant: "outline", disabled: busy || !!changed, onClick: () => save(false), children: t('draft') }), _jsx(Button, { disabled: busy || !!changed, onClick: () => { if (step === 1) {
                    if (validate(true)) {
                        setError('');
                        setStep(2);
                    }
                }
                else
                    save(true); }, children: t(step === 1 ? 'nextStep' : edit.q.confirmed ? 'save' : edit.q.links.length ? 'confirmLinked' : 'confirmUnlinked') })] }) : undefined;
    return _jsxs("section", { className: css.root, "aria-label": t(bookId ? 'related' : 'shelf'), children: [_jsxs("div", { className: css.shelfHeader, children: [_jsxs("div", { children: [_jsx("h2", { children: t(bookId ? 'related' : 'subjectNotebook') }), !bookId && _jsx("p", { className: css.notice, children: t('shelfHint') })] }), _jsxs("span", { children: [t('allScope'), " \u00B7 ", value ? confirmed.length : '—', " ", t('collected')] }), _jsx(Button, { variant: "outline", size: "sm", disabled: busy, onClick: retry, children: t('refresh') })] }), resource.failure && _jsxs("div", { className: css.readNotice, role: "alert", children: [resource.failure.message || t('readFailed'), " ", _jsx(Button, { variant: "outline", size: "sm", onClick: retry, children: t('refresh') })] }), !value ? !resource.failure && _jsx("div", { role: "status", "aria-label": t('loading'), children: [0, 1, 2, 3].map(n => _jsx("div", { className: css.skeleton }, n)) }) : _jsxs(_Fragment, { children: [!bookId && !!openBatches.length && _jsxs("div", { className: css.intakeReminder, children: [_jsxs("span", { children: [openBatches.length, " ", t('batchesUnit'), " \u00B7 ", awaiting.length, " ", t('awaiting')] }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => setMode(mode === 'pending' ? 'notebook' : 'pending'), children: t(mode === 'pending' ? 'returnNotebook' : 'continueIntake') })] }), _jsxs("div", { className: !bookId ? css.workspace : undefined, children: [!bookId && _jsxs("nav", { className: css.subjects, "aria-label": t('subjectNotebook'), children: [_jsxs("button", { "aria-current": !subject, onClick: () => selectSubject(), children: [_jsx("span", { children: t('allQuestions') }), _jsx("span", { className: css.subjectCount, children: confirmed.length })] }), notebooks.filter(s => s !== 'other' || batches.some(b => b.value.subject === s)).map(s => {
                                        const count = confirmed.filter(q => batches.some(b => b.value.id === q.value.batchId && b.value.subject === s)).length;
                                        return _jsxs("button", { "aria-current": subject === s, "aria-label": `${t(`${s}Notebook`)} ${count} ${t('collected')}`, onClick: () => selectSubject(s), children: [_jsx("span", { className: css.subjectBook, "data-subject": s, "aria-hidden": "true" }), _jsx("span", { children: t(s) }), _jsx("span", { className: css.subjectCount, children: count })] }, s);
                                    })] }), _jsxs("div", { className: css.panel, children: [_jsxs("div", { className: css.filterCard, children: [_jsxs("div", { className: css.panelHead, children: [_jsx("h3", { children: t(mode === 'pending' ? 'pendingIntake' : subject ? `${subject}Notebook` : 'allQuestions') }), _jsx("span", { className: css.notice, children: mode === 'notebook' ? `${filtered.length} ${t('matches')}` : `${pending.length} ${t('batchesUnit')}` })] }), _jsxs("div", { className: css.searchRow, children: [_jsx("input", { "aria-label": t('search'), placeholder: t('search'), value: query, onChange: e => setQuery(e.target.value) }), mode === 'notebook' && api.practiceGroup && _jsxs("label", { className: css.groupSelect, children: [_jsx("span", { children: t('practiceGroup') }), _jsxs("select", { "aria-label": t('practiceGroup'), value: groupLink ? group : '', disabled: busy || !catalogReady, onChange: event => { setGroup(event.target.value); setPracticeIds([]); }, children: [_jsx("option", { value: "", children: t('allQuestions') }), groups.map(([key, link]) => _jsx("option", { value: key, children: link.label }, key))] })] })] }), mode === 'notebook' && _jsxs("div", { className: css.toolbar, children: [['all', 'unlinked', 'partial', 'staleFilter'].map(key => _jsx(Button, { size: "sm", variant: filter === key ? 'primary' : 'outline', disabled: key === 'staleFilter' && !catalogReady, onClick: () => setFilter(key), children: t(key === 'all' ? 'allQuestions' : key) }, key)), availableTags.length > 0 && _jsxs("select", { "aria-label": t('errorTagFilter'), value: tagFilter, onChange: e => { setTagFilter(e.target.value); setPracticeIds([]); }, children: [_jsx("option", { value: "", children: t('allTags') }), availableTags.map(tag => _jsx("option", { value: tag, children: t(ERROR_TAG_KEYS[tag]) }, tag))] }), mistakeStates !== undefined && _jsxs("select", { "aria-label": t('stageFilter'), value: stageFilter, onChange: e => { setStageFilter(e.target.value); setPracticeIds([]); }, children: [_jsx("option", { value: "", children: t('stageAll') }), ['redo', 'correct', 'check', 'consolidated'].map(stage => _jsx("option", { value: stage, children: t(STAGE_LABELS[stage]) }, stage))] }), groupLink && api.practiceGroup && _jsx(Button, { size: "sm", disabled: busy || !practiceIds.some(id => filtered.some(row => row.value.id === id)), onClick: () => void run(async () => {
                                                            const selection = { kind: 'mistakes', group: { bookId: groupLink.bookId, lessonId: groupLink.lessonId, ...(groupLink.conceptId ? { conceptId: groupLink.conceptId } : {}) }, questions: filtered.filter(row => practiceIds.includes(row.value.id)).map(row => ({ mistakeId: row.value.id, revision: row.revision })) };
                                                            const key = JSON.stringify(selection);
                                                            if (groupRequest.current?.key !== key)
                                                                groupRequest.current = { key, id: crypto.randomUUID() };
                                                            await api.practiceGroup(selection, groupRequest.current.id);
                                                            groupRequest.current = undefined;
                                                            setPracticeIds([]);
                                                        }), children: t('practiceSelected') }), (subject === 'math' || subject === 'english') && api.createMistakeExam && _jsx(_Fragment, { children: ['redo', 'variant'].map(examMode => _jsx(Button, { size: "sm", variant: examMode === 'redo' ? 'outline' : 'ghost', disabled: busy || !practiceIds.some(id => filtered.some(row => row.value.id === id)), onClick: () => void run(async () => {
                                                                const chosenIds = filtered.filter(row => practiceIds.includes(row.value.id)).map(row => row.value.id).slice(0, 20);
                                                                if (!chosenIds.length)
                                                                    return;
                                                                const title = `${t(subject === 'english' ? 'englishNotebook' : 'mathNotebook')} · ${tagFilter ? t(ERROR_TAG_KEYS[tagFilter]) : t(examMode === 'redo' ? 'mathExamRedo' : 'mathExamVariant')}`;
                                                                const reqKey = JSON.stringify({ examMode, chosenIds, title });
                                                                if (examPaperRequest.current?.key !== reqKey)
                                                                    examPaperRequest.current = { key: reqKey, requestId: crypto.randomUUID(), paperId: crypto.randomUUID() };
                                                                await api.createMistakeExam({
                                                                    requestId: examPaperRequest.current.requestId, paperId: examPaperRequest.current.paperId,
                                                                    title, mode: examMode, firstMode: 'paper',
                                                                    rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
                                                                    mistakeIds: chosenIds, pointsPerQuestion: 10,
                                                                });
                                                                examPaperRequest.current = undefined;
                                                                setPracticeIds([]);
                                                                api.notify?.(t('mathExamCreated'), true);
                                                            }), children: t(examMode === 'redo' ? 'mathExamRedo' : 'mathExamVariant') }, examMode)) })] })] }), mode === 'pending' ? pending.length ? pending.map(row => _jsxs("article", { className: css.row, children: [_jsx("h3", { children: row.value.title }), _jsxs("span", { children: [row.value.pages.length, " ", t('photo'), " \u00B7 ", questions.filter(q => q.value.batchId === row.value.id && !q.value.confirmed).length, " ", t('awaiting')] }), _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { variant: "outline", onClick: () => { clearEditor(); setId(row.value.id); setSelectedIds([]); }, children: t('reviewIntake') }), !row.value.pages.length && !questions.some(q => q.value.batchId === row.value.id) && _jsx(Button, { variant: "outline", onClick: () => confirmAction({ action: 'clean-empty', id: row.value.id, revision: row.revision, operationId: crypto.randomUUID() }), children: t('cleanEmpty') })] })] }, row.key)) : _jsx("p", { children: t('noPending') }) : filtered.length ? _jsx("div", { className: css.questionList, children: filtered.map(row => {
                                            const source = batches.find(b => b.value.id === row.value.batchId)?.value;
                                            const stage = mistakeStates !== undefined ? mistakeStage(mistakeStates[row.value.id]) : undefined;
                                            const judgmentTone = row.value.judgment === 'wrong' ? 'error' : row.value.judgment === 'partial' ? 'warn' : undefined;
                                            const stageTone = stage === 'consolidated' ? 'success' : stage === 'check' ? 'info' : undefined;
                                            return _jsxs("article", { className: css.questionRow, children: [_jsx("button", { className: css.previewButton, "aria-label": `${t('viewQuestion')} · ${row.value.number || t('noNumber')}`, onClick: () => openQuestion(row.value, row.revision, false), children: source && _jsx(MistakePreview, { active, t, session: sessionId, batch: source, q: row.value, useResource: (useResource) }) }), _jsxs("div", { className: css.questionBody, children: [(groupLink || ((subject === 'math' || subject === 'english') && api.createMistakeExam)) && _jsxs("label", { className: css.practiceChoice, children: [_jsx("input", { type: "checkbox", checked: practiceIds.includes(row.value.id), disabled: busy || (!practiceIds.includes(row.value.id) && practiceIds.length >= (groupLink ? 5 : 20)), onChange: event => setPracticeIds(ids => event.target.checked ? [...ids, row.value.id] : ids.filter(id => id !== row.value.id)) }), t(groupLink ? 'selectPractice' : 'mathExamSelect')] }), _jsx("div", { className: css.stemExcerpt, children: _jsx(Text, { text: row.value.stem.slice(0, 500), t: t }) }), _jsxs("small", { children: [source?.title, " \u00B7 ", row.value.number || t('noNumber'), row.value.regions.length > 1 && ` · ${row.value.regions.length} ${t('sourceRegion')}`] }), _jsxs("div", { className: css.metadata, children: [_jsx("span", { "data-tone": judgmentTone, children: t(row.value.judgment) }), stage && _jsx("span", { "data-tone": stageTone, children: t(STAGE_LABELS[stage]) }), _jsx("span", { children: t(!row.value.links.length ? 'unlinked' : !catalogReady ? 'catalogUnknown' : stale(row.value) ? 'stale' : 'linkedCount') }), row.value.errorTags.map(tag => _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) }, tag))] })] }), _jsxs("div", { className: css.rowActions, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: () => openQuestion(row.value, row.revision, false), children: t('viewQuestion') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openQuestion(row.value, row.revision, true), children: t('edit') })] })] }, row.key);
                                        }) }) : _jsxs("div", { className: css.empty, children: [_jsx("p", { children: t(query || filter !== 'all' || tagFilter || stageFilter ? 'noMatches' : 'empty') }), (query || filter !== 'all' || tagFilter || stageFilter) && _jsx(Button, { variant: "outline", onClick: () => { setQuery(''); setFilter('all'); setTagFilter(''); setStageFilter(''); }, children: t('clearFilters') })] })] })] })] }), _jsx(Modal, { open: active && !!id, title: t(saved ? 'saved' : edit ? 'edit' : selected ? 'viewQuestion' : 'pendingIntake'), closeLabel: t('close'), onClose: close, className: css.dialog, contentClassName: css.dialogContent, footer: dialogFooter, children: _jsxs("div", { className: css.root, ref: form, children: [error && _jsx("p", { role: "alert", children: error }), saved ? _jsxs("div", { className: css.success, role: "status", children: [_jsx("h3", { children: saved.confirmed ? `${t('collectedInto')} ${t(`${batch?.value.subject ?? subject ?? 'other'}Notebook`)}` : t('savedDraft') }), _jsx("p", { children: t(saved.confirmed ? 'savedHint' : 'draftOutside') }), intakeId && _jsx("p", { children: t(candidates.length ? 'intakeBlocked' : 'intakeComplete') }), !saved.links.length && _jsx("p", { children: saved.note || t('unlinked') })] }) : edit ? _jsxs(_Fragment, { children: [_jsxs("div", { className: css.steps, children: [_jsx("strong", { "aria-current": step === 1 ? 'step' : undefined, children: t('reviewStep') }), _jsx("span", { "aria-hidden": "true", children: "\u2192" }), _jsx("strong", { "aria-current": step === 2 ? 'step' : undefined, children: t('linkStep') })] }), changed && _jsxs("div", { role: "alert", children: [_jsx("p", { children: t('changed') }), selected && _jsxs("details", { open: true, children: [_jsx("summary", { children: t('useCurrent') }), ['stem', 'answer', 'reference', 'note'].map(field => _jsxs("section", { children: [_jsx("h3", { children: t(field) }), _jsx(Text, { text: selected.value[field], t: t })] }, field))] }), _jsx(Button, { variant: "outline", onClick: () => setEdit(undefined), children: t('useCurrent') }), selected && _jsx(Button, { variant: "outline", onClick: () => setEdit({ ...edit, revision: selected.revision }), children: t('useDraft') })] }), _jsxs("div", { className: css.compare, children: [edit.q.examSource ? _jsxs("div", { className: css.notice, children: [t('examQuestionSource'), " \u00B7 ", edit.q.examSource.paperId, " \u00B7 ", t('number'), " ", edit.q.number, _jsx(Button, { size: "sm", variant: "ghost", onClick: () => api.openExamAttempt?.(edit.q.examSource.attemptId), children: t('openSourceAttempt') }), _jsx(MistakeSources, { session: sessionId, batch: batch?.value ?? { id: edit.q.batchId, title: edit.q.examSource.paperId, subject: 'other', date: '', closed: true, pages: [] }, regions: edit.q.regions, examSource: edit.q.examSource, useResource: (useResource), active, t }, edit.q.id)] }) : batch && _jsx(MistakeSources, { session: sessionId, batch: batch.value, regions: edit.q.regions, onRegion: step === 1 ? (index, region) => update({ regions: edit.q.regions.map((r, n) => n === index ? region : r) }) : undefined, useResource: (useResource), active, t }, edit.q.id), _jsx("div", { className: css.fields, children: step === 1 ? _jsxs(_Fragment, { children: [['number', 'stem', 'answer', 'reference', 'note'].map(field => _jsxs("label", { children: [t(field), _jsx("textarea", { "data-field": field, rows: field === 'stem' ? 5 : 2, maxLength: field === 'number' ? 40 : 8000, value: edit.q[field], onChange: e => update({ [field]: e.target.value }) })] }, field)), _jsxs("label", { children: [t('judgment'), _jsx("select", { "data-field": "judgment", value: edit.q.judgment, onChange: e => update({ judgment: e.target.value }), children: ['unknown', 'wrong', 'partial'].map(k => _jsx("option", { value: k, children: t(k) }, k)) })] }), _jsxs("label", { children: [t('reviewer'), _jsx("select", { value: edit.q.grading, onChange: e => update({ grading: e.target.value }), children: ['teacher', 'parent', 'self'].map(k => _jsx("option", { value: k, children: t(k) }, k)) })] }), (batch?.value.subject === 'math' || batch?.value.subject === 'chinese' || batch?.value.subject === 'english') && _jsxs("fieldset", { children: [_jsx("legend", { children: t('errorTags') }), (batch.value.subject === 'math' ? MATH_ERROR_TAGS : batch.value.subject === 'chinese' ? CHINESE_ERROR_TAGS : ENGLISH_ERROR_TAGS).map((tag) => _jsx("label", { children: _jsxs("span", { children: [_jsx("input", { type: "checkbox", checked: edit.q.errorTags.includes(tag), disabled: !edit.q.errorTags.includes(tag) && edit.q.errorTags.length >= 5, onChange: e => update({ errorTags: e.target.checked ? [...edit.q.errorTags, tag] : edit.q.errorTags.filter(item => item !== tag) }) }), " ", t(ERROR_TAG_KEYS[tag])] }) }, tag))] }), _jsxs("fieldset", { "data-field": "regions", tabIndex: -1, children: [_jsx("legend", { children: t('regions') }), batch?.value.pages.map((page, index) => _jsx("label", { children: _jsxs("span", { children: [_jsx("input", { type: "checkbox", checked: edit.q.regions.some(r => r.pageId === page.id), onChange: e => update({ regions: e.target.checked ? [...edit.q.regions, { pageId: page.id, x: 0, y: 0, width: 1, height: 1 }] : edit.q.regions.filter(r => r.pageId !== page.id) }) }), " ", t('photo'), " ", index + 1] }) }, page.id))] }), _jsxs("details", { children: [_jsx("summary", { children: t('preciseCrop') }), edit.q.regions.map((region, index) => _jsxs("fieldset", { children: [_jsxs("legend", { children: [t('sourceRegion'), " ", index + 1] }), ['x', 'y', 'width', 'height'].map(axis => _jsxs("label", { children: [t(axis), _jsx("input", { type: "number", min: axis === 'width' || axis === 'height' ? .001 : 0, max: 1, step: .01, value: region[axis], onChange: e => update({ regions: edit.q.regions.map((r, n) => n === index ? { ...r, [axis]: Number(e.target.value) } : r) }) })] }, axis))] }, `${region.pageId}:${index}`))] })] }) : _jsxs(_Fragment, { children: [_jsx("p", { children: t('linkHint') }), api.suggest && catalogReady && _jsx(MistakeSuggestions, { question: edit.q, revision: edit.revision, suggest: api.suggest, choose: link => update({ links: [...edit.q.links, link] }), preview: link => _jsx(LinkedPage, { session: sessionId, link: link, useResource: (useResource), active, t }), t: t }, JSON.stringify([edit.q.id, edit.q.stem, edit.revision])), !catalogReady && _jsx("p", { role: "status", children: t(catalog.failure ? 'linkUnavailable' : 'loading') }), edit.q.links.map((link, index) => _jsxs("div", { children: [_jsxs("span", { children: [link.label, " ", catalogReady && !links.some(l => sameLink(l, link)) && t('stale')] }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => update({ links: edit.q.links.filter((_, n) => n !== index) }), children: t('remove') })] }, `${link.bookId}:${link.pageId}:${link.lessonId}:${link.conceptId ?? ''}:${index}`)), !edit.q.links.length && _jsxs("label", { children: [t('linkReason'), _jsxs("select", { "data-field": "reason", value: linkReason, onChange: e => setLinkReason(e.target.value), children: [_jsx("option", { value: "", children: t('chooseReason') }), ['reasonMissing', 'reasonEdition', 'reasonUnavailable', 'reasonLater'].map(reason => _jsx("option", { value: t(reason), children: t(reason) }, reason))] })] }), _jsxs("label", { children: [t('linkSearch'), _jsx("input", { value: search, onChange: e => setSearch(e.target.value) })] }), (search ? subjectLinks.filter(link => link.label.toLocaleLowerCase().includes(search.toLocaleLowerCase())) : subjectLinks).slice(0, 30).map((link, index) => _jsxs("div", { className: css.linkChoice, children: [_jsx(LinkedPage, { session: sessionId, link: link, useResource: (useResource), active, t }), _jsx(Button, { variant: "outline", size: "sm", disabled: !catalogReady || edit.q.links.some(l => sameLink(l, link)) || edit.q.links.length >= 20, onClick: () => update({ links: [...edit.q.links, link] }), children: t('link') })] }, `${link.bookId}:${link.pageId}:${link.lessonId}:${link.conceptId ?? ''}:${index}`))] }) })] })] }) : selected ? _jsxs(_Fragment, { children: [_jsxs("h3", { children: [batch?.value.title, " \u00B7 ", selected.value.number || t('noNumber')] }), _jsxs("div", { className: css.toolbar, children: [selected.value.confirmed && api.practice && _jsx(Button, { disabled: busy, onClick: () => void run(async () => {
                                                if (practiceRequest.current?.id !== selected.value.id)
                                                    practiceRequest.current = { id: selected.value.id, request: crypto.randomUUID() };
                                                await api.practice(selected.value.id, selected.revision, practiceRequest.current.request);
                                                practiceRequest.current = undefined;
                                                close();
                                            }), children: t('practice') }), selected.value.confirmed && api.explainMistake && _jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(async () => {
                                                await api.explainMistake(selected.value.id, selected.revision, crypto.randomUUID());
                                                close();
                                            }), children: t('explainAnimated') }), selected.value.confirmed && batch?.value.subject === 'math' && api.addMathPitfall && _jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(async () => {
                                                const validLink = selected.value.links.find(link => link.lessonId && practiceLinks.some(current => sameLink(current, link))) ?? selected.value.links.find(link => !!link.lessonId);
                                                if (!validLink)
                                                    throw new Error(t('mathPitfallNeedLink'));
                                                await api.addMathPitfall(selected.value, validLink);
                                                api.notify?.(t('mathPitfallAdded'), true);
                                            }), children: t('mathPitfallAdd') }), _jsx(Button, { onClick: () => start(selected.value, selected.revision), children: t('edit') }), _jsx(Button, { variant: "outline", onClick: () => confirmAction({ action: 'delete', id: selected.value.id, revision: selected.revision, operationId: crypto.randomUUID() }), children: t('remove') })] }), _jsxs("div", { className: css.compare, children: [selected.value.examSource ? _jsxs("section", { className: css.notice, children: [t('examQuestionSource'), " \u00B7 ", selected.value.examSource.paperId, " \u00B7 ", t('number'), " ", selected.value.number, _jsx(Button, { size: "sm", variant: "ghost", onClick: () => api.openExamAttempt?.(selected.value.examSource.attemptId), children: t('openSourceAttempt') }), _jsx(MistakeSources, { session: sessionId, batch: batch?.value ?? { id: selected.value.batchId, title: selected.value.examSource.paperId, subject: 'other', date: '', closed: true, pages: [] }, regions: selected.value.regions, examSource: selected.value.examSource, useResource: (useResource), active, t }, selected.value.id)] }) : batch && _jsx(MistakeSources, { session: sessionId, batch: batch.value, regions: selected.value.regions, useResource: (useResource), active, t }, selected.value.id), _jsxs("div", { className: css.fields, children: [!!selected.value.errorTags.length && _jsx("div", { className: css.metadata, children: selected.value.errorTags.map(tag => _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) }, tag)) }), ['stem', 'answer', 'reference', 'note'].filter(field => selected.value[field] || field === 'stem' || field === 'answer').map(field => _jsxs("section", { children: [_jsx("h3", { children: t(field) }), _jsx(Text, { text: selected.value[field], t: t })] }, field)), !selected.value.links.length && _jsx("p", { children: t('unlinked') }), selected.value.links.map((link, index) => _jsxs("div", { children: [catalogReady && !links.some(l => sameLink(l, link)) && _jsx("p", { children: t('stale') }), _jsx(LinkedPage, { session: sessionId, link: link, useResource: (useResource), active, t })] }, `${link.bookId}:${link.pageId}:${link.lessonId}:${link.conceptId ?? ''}:${index}`))] })] })] }) : batch ? _jsxs(_Fragment, { children: [_jsx("h3", { children: batch.value.title }), _jsx("p", { className: css.notice, children: t('intakeFlow') }), !batch.value.pages.length && _jsx("p", { children: t('emptyIntake') }), !batch.value.closed && _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { variant: "outline", disabled: busy || !!candidates.length || batch.value.pages.some(page => page.state === 'running'), onClick: () => confirmAction({ action: !batch.value.pages.length ? 'clean-empty' : 'finish', id: batch.value.id, revision: batch.revision, operationId: crypto.randomUUID() }), children: t(!batch.value.pages.length ? 'cleanEmpty' : 'finish') }), _jsx(Button, { disabled: busy || !batch.value.pages.length || batch.value.pages.some(page => page.state === 'running') || questions.some(q => q.value.batchId === batch.value.id && (q.value.confirmed || !batch.value.pages.some(p => p.requestId === q.operationId))), onClick: () => void run(async () => { await api.command({ action: 'recognize-paper', id: batch.value.id, pageIds: batch.value.pages.map(page => page.id), revision: batch.revision, operationId: crypto.randomUUID() }); }), children: t('retry') })] }), !!candidates.length && _jsx("p", { children: t('intakeBlocked') }), questions.some(q => q.value.batchId === batch.value.id && (q.value.confirmed || !batch.value.pages.some(p => p.requestId === q.operationId))) && _jsx("p", { className: css.notice, children: t('recognitionEdited') }), _jsx("p", { children: t('paperHint') }), batch.value.pages.map((page, index) => _jsxs("div", { className: css.row, children: [_jsx(SourceDisclosure, { session: sessionId, batch: batch.value, pageId: page.id, index: index, useResource: (useResource), active, t }), _jsxs("p", { role: "status", children: [t(recognitionKeys[page.state]), page.startedAt && _jsxs(_Fragment, { children: [" \u00B7 ", t('started'), " ", _jsx("time", { dateTime: new Date(page.startedAt).toISOString(), children: new Date(page.startedAt).toLocaleTimeString() })] })] }), page.error && _jsx("p", { role: "alert", children: page.error }), _jsxs("div", { className: css.toolbar, children: [page.sessionId ? _jsx(Button, { variant: "outline", onClick: () => void run(() => api.openSession(page.sessionId)), children: t('openSession') }) : page.state !== 'received' && _jsx("span", { children: t('legacySession') }), !batch.value.closed && _jsx(Button, { variant: "outline", onClick: () => create(batch.value, page.id), children: t('manual') })] })] }, page.id)), _jsxs("fieldset", { children: [_jsx("legend", { children: t('selectCandidates') }), questions.filter(q => q.value.batchId === batch.value.id).map(q => _jsxs("div", { className: css.candidate, children: [!q.value.confirmed && _jsx("input", { type: "checkbox", "aria-label": `${t('selectCandidates')} · ${q.value.number || t('noNumber')}`, checked: selectedIds.includes(q.value.id), onChange: e => setSelectedIds(ids => e.target.checked ? [...ids, q.value.id] : ids.filter(id => id !== q.value.id)) }), _jsxs(Button, { variant: "outline", onClick: () => { setIntakeId(batch.value.id); setId(q.value.id); }, children: [q.value.number || t('noNumber'), " \u00B7 ", q.value.stem.slice(0, 100), " \u00B7 ", t(q.value.confirmed ? 'title' : 'unknown')] })] }, q.key))] }), _jsxs(Button, { disabled: busy || !candidates.some(q => selectedIds.includes(q.value.id)), onClick: () => { const selected = candidates.filter(q => selectedIds.includes(q.value.id)); if (selected[0]) {
                                        setQueue(selected.map(q => q.value.id));
                                        setIntakeId(batch.value.id);
                                        start(selected[0].value, selected[0].revision);
                                    } }, children: [t('reviewSelected'), " \u00B7 ", selectedIds.length] })] }) : _jsx("p", { children: t('removed') })] }) }), _jsx(Modal, { open: active && !!leaving, title: t('discardPrompt'), closeLabel: t('continueEdit'), onClose: () => setLeaving(undefined), footer: _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { variant: "outline", onClick: () => { clearEditor(); if (leaving === 'close') {
                                setId(undefined);
                                setQueue([]);
                                setIntakeId(undefined);
                            } ; setLeaving(undefined); }, children: t('discard') }), _jsx(Button, { onClick: () => setLeaving(undefined), children: t('continueEdit') })] }) }), _jsx(Modal, { open: active && !!confirm, title: t(confirmBatch ? emptyBatch ? 'cleanEmpty' : 'finish' : 'remove'), closeLabel: t('cancel'), onClose: () => { if (!busy)
                    setConfirm(undefined); }, footer: _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { disabled: busy || !!finishBlocked || (!!confirmBatch && !checkedPhotos), onClick: () => void mutate(), children: t(confirmBatch ? emptyBatch ? 'cleanEmpty' : 'finish' : 'remove') }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => setConfirm(undefined), children: t('cancel') })] }), children: _jsxs("div", { className: css.root, children: [_jsx("p", { children: t(confirmBatch ? emptyBatch ? 'cleanEmptyPrompt' : 'finishPrompt' : 'deletePrompt') }), confirmBatch && _jsx("label", { children: _jsxs("span", { children: [_jsx("input", { type: "checkbox", checked: checkedPhotos, onChange: e => setCheckedPhotos(e.target.checked) }), " ", t('checkPhotos')] }) }), finishBlocked && _jsx("p", { role: "alert", children: t('intakeBlocked') }), error && _jsx("p", { role: "alert", children: error })] }) })] });
}
function SourceDisclosure({ session, batch, pageId, index, active, useResource, t }) {
    const [open, setOpen] = useState(false);
    return _jsxs("details", { onToggle: event => setOpen(event.currentTarget.open), children: [_jsxs("summary", { children: [t('original'), " \u00B7 ", index + 1] }), open && _jsx(MistakeSources, { session: session, batch: batch, regions: [{ pageId, x: 0, y: 0, width: 1, height: 1 }], active, useResource, t })] });
}
//# sourceMappingURL=mistakes-view.js.map