import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Human confirmation is the only path from recognition candidates to the notebook. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { HistoricalMistake } from "./mistake-intake.js";
import ConceptCheck, { WorkbookPoints } from "./concept-check.js";
import { Button, MarkdownText, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { CHINESE_ERROR_TAGS, ENGLISH_ERROR_TAGS, MATH_ERROR_TAGS, mistakeLinkKey } from "../mistakes/schema.js";
import { deriveWeakConcepts, mergeDiagnosisNote } from "../mistakes/diagnosis.js";
import { knowledgeLinks } from "../knowledge/links.js";
import { useBeforeUnloadGuard } from "./client-utils.js";
import { useProgressiveList } from "./use-progressive-list.js";
import { MistakeSuggestions } from "./mistake-suggestions.js";
import { mistakeAddress } from "./mistakes-resource.js";
import { MistakePreview, MistakeSources } from "./mistakes-source.js";
import { knowledgeAddress } from "./resource.js";
import { splitPageAnnotations } from "./knowledge/annotations.js";
import css from './mistakes.module.css';
const ERROR_TAG_KEYS = {
    spelling: 'tag_spelling', grammar: 'tag_grammar', vocabulary: 'tag_vocabulary', comprehension: 'tag_comprehension', listening: 'tag_listening',
    pinyin: 'tag_pinyin', typo: 'tag_typo', polyphone: 'tag_polyphone', 'word-usage': 'tag_word-usage', recitation: 'tag_recitation', sentence: 'tag_sentence', reading: 'tag_reading',
    calculation: 'tag_calculation', concept: 'tag_concept', 'reading-condition': 'tag_reading-condition', modeling: 'tag_modeling', 'unit-format': 'tag_unit-format', 'geometry-visual': 'tag_geometry-visual', verification: 'tag_verification',
};
import { requestKnowledgeSection } from "./knowledge-intent.js";
const mistakeStage = (s) => !s || s === 'unknown' ? 'redo' : s === 'stable' ? 'consolidated' : s === 'progress' || s === 'review' ? 'check' : 'correct';
const STAGE_LABELS = { redo: 'stageRedo', correct: 'stageCorrect', check: 'stageCheck', consolidated: 'stageConsolidated' };
const question = (row) => row.value !== null && row.key.startsWith('question/');
const capture = (row) => row.value !== null && row.key.startsWith('batch/');
const recognitionKeys = { received: 'received', running: 'recognizing', ready: 'recognized', failed: 'recognitionFailed' };
const notebooks = ['math', 'chinese', 'english', 'other'];
const PAGE_SIZE = 30;
const sameLink = (a, b) => mistakeLinkKey(a) === mistakeLinkKey(b);
const diagnosisFinished = (status) => status === 'completed' || status === 'stopped' || status === 'interrupted' || status === 'failed';
const linkItemKey = (link, index) => `${link.bookId}:${link.pageId}:${link.lessonId}:${link.conceptId ?? ''}:${index}`;
const hasRunningPage = (b) => b.pages.some(page => page.state === 'running');
const batchReadyToFinish = (b) => !b.closed && b.pages.length > 0 && !hasRunningPage(b);
const toggleList = (list, id, checked) => checked ? [...new Set([...list, id])] : list.filter(v => v !== id);
const buildMistakeExamRequest = (title, mode, mistakeIds, ids) => ({
    requestId: ids?.requestId ?? crypto.randomUUID(), paperId: ids?.paperId ?? crypto.randomUUID(),
    title, mode, firstMode: 'paper', rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true }, mistakeIds, pointsPerQuestion: 10,
});
const Text = ({ text, t }) => _jsx(MarkdownText, { text: text, omitHtml: true, labels: { code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('original') }, pathImages: { resolve: () => undefined } });
function LinkedPage({ session, link, active, useResource, t }) {
    const [open, setOpen] = useState(false);
    const catalog = useResource(active && open ? knowledgeAddress(session, { kind: 'catalog' }) : '');
    const page = catalog.value?.kind === 'catalog' ? catalog.value.books.find(b => b.book.id === link.bookId)?.pages.find(p => p.id === link.pageId) : undefined;
    const resource = useResource(active && open && page ? knowledgeAddress(session, { kind: 'page', bookId: link.bookId, pageId: page.id, revision: page.revision }) : '');
    const value = resource.value?.kind === 'page' ? resource.value : undefined, body = splitPageAnnotations(value?.markdown ?? '');
    const mdProps = { omitHtml: true, labels: { code: { copyLabel: t('copy'), copiedLabel: t('copied') }, footnotes: t('original') }, pathImages: { resolve: (path) => value?.images?.[path] } };
    return _jsxs("details", { onToggle: e => setOpen(e.currentTarget.open), children: [_jsxs("summary", { children: [t('openBook'), " \u00B7 ", link.label] }), open && (value ? _jsxs(_Fragment, { children: [_jsx(MarkdownText, { text: body.text, ...mdProps }), body.annotation && _jsxs("details", { children: [_jsx("summary", { children: t('pronunciation') }), _jsx(MarkdownText, { text: body.annotation, ...mdProps })] })] }) : _jsx("p", { children: resource.failure?.message ?? t('noText') }))] });
}
function QuestionSources({ q, batch, sessionId, active, useResource, onOpenAttempt, onRegions, t }) {
    if (q.examSource) {
        const fallback = batch ?? { id: q.batchId, title: q.examSource.paperId, subject: 'other', date: '', closed: true, pages: [] };
        return _jsxs("section", { className: css.notice, children: [t('examQuestionSource'), " \u00B7 ", q.examSource.paperId, " \u00B7 ", t('number'), " ", q.number, _jsx(Button, { size: "sm", variant: "ghost", onClick: () => onOpenAttempt?.(q.examSource.attemptId), children: t('openSourceAttempt') }), _jsx(MistakeSources, { session: sessionId, batch: fallback, regions: q.regions, examSource: q.examSource, useResource: useResource, active: active, t: t }, q.id)] });
    }
    return batch ? _jsx(MistakeSources, { session: sessionId, batch: batch, regions: q.regions, ...(onRegions && !q.schoolSource && !q.workbookSource ? { onRegions } : {}), useResource: useResource, active: active, t: t }, q.id) : null;
}
/** Subject browsing remains mounted behind intake and question dialogs. */
export function MistakePanel(props) { return _jsx(MistakeNotebook, { ...props }, props.sessionId); }
function MistakeNotebook({ active = true, openMistakeId, sessionId, bookId, pageIds, mistakeStates, useResource, t, mistakeActions }) {
    const [refresh, setRefresh] = useState(0), [mode, setMode] = useState('notebook');
    const [query, setQuery] = useState(''), [subject, setSubject] = useState(undefined), [id, setId] = useState(undefined);
    const [edit, setEdit] = useState(undefined), [search, setSearch] = useState('');
    const [error, setError] = useState(''), [busy, setBusy] = useState(false), [confirm, setConfirm] = useState(undefined);
    const [leaving, setLeaving] = useState(undefined), [saved, setSaved] = useState(undefined), [focusField, setFocusField] = useState(undefined);
    const [detailsOpen, setDetailsOpen] = useState(false), [linkOpen, setLinkOpen] = useState(false), [checkedPhotos, setCheckedPhotos] = useState(false);
    const [queue, setQueue] = useState([]), [intakeId, setIntakeId] = useState(undefined), [selectedIds, setSelectedIds] = useState([]);
    const [filter, setFilter] = useState('all'), [tagFilter, setTagFilter] = useState(''), [stageFilter, setStageFilter] = useState('');
    const [group, setGroup] = useState(''), [practiceIds, setPracticeIds] = useState([]), [showAllWeak, setShowAllWeak] = useState(false);
    const [diagnosisJob, setDiagnosisJob] = useState(undefined), [batchDiag, setBatchDiag] = useState(undefined), [batchDiagPicked, setBatchDiagPicked] = useState([]);
    const [last, setLast] = useState(undefined);
    const diagAbort = useRef(undefined), groupRequest = useRef(undefined);
    const examPaperRequest = useRef(undefined), practiceRequest = useRef(undefined);
    const inFlight = useRef(false), form = useRef(null);
    const api = mistakeActions(sessionId), retry = () => setRefresh(n => n + 1);
    useEffect(() => () => diagAbort.current?.abort(), []);
    const diagnosing = diagnosisJob?.status === 'running' || diagnosisJob?.status === 'stopping';
    function showDiagnosisResult(job) {
        setDiagnosisJob(job);
        if (!diagnosisFinished(job.status))
            return;
        setBatchDiag(job.items.length ? job.items : undefined);
        setBatchDiagPicked(job.items.map(item => item.mistakeId));
        if (!job.items.length && job.error)
            api.notify?.(job.error, false);
        else if (!job.items.length && job.failedChunks)
            api.notify?.(t('diagnosisPartial').replace('{n}', String(job.failedChunks)), false);
        else if (!job.items.length)
            api.notify?.(t('batchDiagnosisEmpty'), false);
    }
    async function followDiagnosis(signal) {
        while (!signal.aborted && api.diagnosisStatus) {
            await new Promise(resolve => {
                const finish = () => { clearTimeout(timer); signal.removeEventListener('abort', finish); resolve(); };
                const timer = setTimeout(finish, 1000);
                signal.addEventListener('abort', finish, { once: true });
            });
            if (signal.aborted)
                return;
            try {
                const job = await api.diagnosisStatus(signal);
                if (signal.aborted)
                    return;
                if (!job)
                    return;
                setDiagnosisJob(job);
                if (diagnosisFinished(job.status)) {
                    showDiagnosisResult(job);
                    return;
                }
            }
            catch (reason) {
                if (!signal.aborted)
                    api.notify?.(reason instanceof Error ? reason.message : t('failed'), false);
                return;
            }
        }
    }
    useEffect(() => {
        if (!api.diagnosisStatus)
            return;
        const ctl = new AbortController();
        diagAbort.current = ctl;
        void api.diagnosisStatus(ctl.signal).then(job => {
            if (ctl.signal.aborted || !job)
                return;
            setDiagnosisJob(job);
            if (diagnosisFinished(job.status))
                showDiagnosisResult(job);
            else
                void followDiagnosis(ctl.signal);
        }).catch(reason => { if (!ctl.signal.aborted)
            api.notify?.(reason instanceof Error ? reason.message : t('failed'), false); });
        return () => ctl.abort();
    }, [sessionId]);
    useEffect(() => { if (!focusField)
        return; form.current?.querySelector(`[data-field="${focusField}"]`)?.focus(); setFocusField(undefined); }, [focusField]);
    const resource = useResource(active ? mistakeAddress(sessionId, refresh) : '');
    useEffect(() => { if (resource.value)
        setLast(resource.value); }, [resource.value]);
    const value = resource.value ?? last;
    const catalog = useResource(active ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '');
    const rows = value?.rows ?? [], catalogBooks = catalog.value?.kind === 'catalog' ? catalog.value.books : undefined;
    const links = useMemo(() => catalogBooks ? knowledgeLinks(catalogBooks) : [], [catalogBooks]);
    const linkKeySet = useMemo(() => new Set(links.map(mistakeLinkKey)), [links]);
    const catalogReady = !!catalogBooks && !catalog.failure;
    const batches = rows.filter(capture), questions = rows.filter(question);
    const batchById = new Map(batches.map(row => [row.value.id, row.value]));
    const selected = id ? questions.find(r => r.value.id === id) : undefined;
    const sourceOwned = !!selected?.record && selected.record.source !== 'standalone';
    useEffect(() => {
        if (openMistakeId && active && !edit) {
            setMode('notebook');
            setId(openMistakeId);
            setIntakeId(undefined);
            setQueue([]);
        }
    }, [openMistakeId, active]);
    const batchTargetId = edit?.q.batchId ?? saved?.batchId ?? selected?.value.batchId ?? id;
    const batch = batchTargetId ? batches.find(r => r.value.id === batchTargetId) : undefined;
    const linkSubject = batch?.value.subject ?? subject;
    const subjectLinks = useMemo(() => {
        if (!catalogBooks)
            return [];
        const bookIds = new Set(catalogBooks.filter(book => book.book.subject === linkSubject).map(book => book.book.id));
        return links.filter(link => bookIds.has(link.bookId));
    }, [catalogBooks, links, linkSubject]);
    const dirty = !!edit && JSON.stringify(edit.q) !== edit.original;
    useBeforeUnloadGuard(dirty);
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
    const clearEditor = () => { setEdit(undefined); setSaved(undefined); setError(''); };
    const close = () => { if (busy)
        return; if (dirty) {
        setLeaving('close');
        return;
    } ; clearEditor(); setId(undefined); setQueue([]); setIntakeId(undefined); };
    const [checkedSource, setCheckedSource] = useState(false);
    const start = (q, revision) => { setCheckedSource(false); setId(q.id); setEdit({ q: structuredClone(q), revision, original: JSON.stringify(q) }); setSearch(''); setSaved(undefined); setDetailsOpen(false); setLinkOpen(q.links.length > 0); setError(''); };
    const openBatchManager = (batchId) => { clearEditor(); setIntakeId(batchId); setQueue([]); setId(batchId); setSelectedIds([]); };
    const openCandidateReview = (batchId, list, target) => { setIntakeId(batchId); setQueue(list.map(i => i.value.id)); start(target.value, target.revision); };
    const openQuestion = (q, revision, editing) => { setQueue([]); setIntakeId(undefined); if (editing)
        start(q, revision);
    else {
        clearEditor();
        setId(q.id);
    } };
    const batchCandidatesOf = (batchId) => questions.filter(q => q.value.batchId === batchId && !q.value.confirmed);
    const isBatchEmpty = (b) => !b.pages.length && !questions.some(q => q.value.batchId === b.id);
    const hasRecognitionEdits = (b) => questions.some(q => q.value.batchId === b.id && (q.value.confirmed || !b.pages.some(p => p.requestId === q.operationId)));
    const startBatchReview = (batchRow) => {
        const list = sortBatchCandidates(batchRow.value, batchCandidatesOf(batchRow.value.id));
        if (list.length) {
            setSelectedIds([]);
            openCandidateReview(batchRow.value.id, list, list[0]);
        }
        else
            openBatchManager(batchRow.value.id);
    };
    const finishBatchDirect = (batchRow) => void run(async () => {
        await api.command({ action: 'finish', id: batchRow.value.id, revision: batchRow.revision, operationId: crypto.randomUUID() });
        clearEditor();
        setId(undefined);
        setQueue([]);
        setIntakeId(undefined);
        api.notify?.(t('finished'), true);
    });
    const needsReview = (q) => !q.confirmed && q.regions.some(r => r.pageId !== q.regions[0]?.pageId || (r.width === 1 && r.height === 1));
    const canQuickCollect = (q) => Boolean(!needsReview(q) && q.stem.trim() && q.judgment !== 'unknown' && (q.regions.length > 0 || q.examSource) && (!catalogReady || q.links.every(link => linkKeySet.has(mistakeLinkKey(link)))));
    const latestBatchRevision = (reply, batchId, fallback) => reply?.rows?.find(row => row.key === `batch/${batchId}`)?.revision ?? fallback;
    async function maybeAutoFinishBatch(batchRow, batchRev, shouldFinish, fallbackKey) {
        if (shouldFinish) {
            await api.command({ action: 'finish', id: batchRow.value.id, revision: batchRev, operationId: crypto.randomUUID() });
            api.notify?.(t('autoFinished'), true);
            return true;
        }
        if (fallbackKey)
            api.notify?.(t(fallbackKey), true);
        return false;
    }
    function collectBatchAll(batchRow) {
        const all = batchCandidatesOf(batchRow.value.id), ready = all.filter(q => canQuickCollect(q.value));
        if (!ready.length)
            return;
        void run(async () => {
            let batchRev = batchRow.revision;
            for (const item of ready) {
                const reply = await api.command({ action: 'save', question: { ...item.value, confirmed: true }, revision: item.revision, operationId: crypto.randomUUID() });
                batchRev = latestBatchRevision(reply, batchRow.value.id, batchRev);
            }
            await maybeAutoFinishBatch(batchRow, batchRev, ready.length === all.length && batchReadyToFinish(batchRow.value), 'saved');
            setSelectedIds(ids => ids.filter(v => !ready.some(item => item.value.id === v)));
        });
    }
    function quickCollectOne(item, batchRow) {
        if (!canQuickCollect(item.value)) {
            setIntakeId(batchRow.value.id);
            start(item.value, item.revision);
            return;
        }
        const remaining = batchCandidatesOf(batchRow.value.id).filter(q => q.value.id !== item.value.id);
        void run(async () => {
            const reply = await api.command({ action: 'save', question: { ...item.value, confirmed: true }, revision: item.revision, operationId: crypto.randomUUID() });
            await maybeAutoFinishBatch(batchRow, latestBatchRevision(reply, batchRow.value.id, batchRow.revision), !remaining.length && batchReadyToFinish(batchRow.value), 'saved');
            setSelectedIds(ids => ids.filter(v => v !== item.value.id));
        });
    }
    function quickDismissOne(item, batchRow) {
        const remaining = batchCandidatesOf(batchRow.value.id).filter(q => q.value.id !== item.value.id);
        const hasConfirmed = questions.some(q => q.value.batchId === batchRow.value.id && q.value.confirmed);
        void run(async () => {
            const reply = await api.command({ action: 'delete', id: item.value.id, revision: item.revision, operationId: crypto.randomUUID() });
            await maybeAutoFinishBatch(batchRow, latestBatchRevision(reply, batchRow.value.id, batchRow.revision), !remaining.length && hasConfirmed && batchReadyToFinish(batchRow.value), 'removed');
            setSelectedIds(ids => ids.filter(v => v !== item.value.id));
        });
    }
    const create = (source, pageId) => { setIntakeId(source.id); start({ id: crypto.randomUUID(), batchId: source.id, number: '', stem: '', answer: '', reference: '', note: '', judgment: 'unknown', errorTags: [], grading: 'parent', confirmed: false, links: [], regions: [{ pageId, x: 0, y: 0, width: 1, height: 1 }] }, 0); };
    const changed = edit && (selected ? selected.revision !== edit.revision : edit.revision !== 0);
    const update = (next) => {
        if (next.regions)
            setCheckedSource(false);
        if (edit)
            setEdit({ ...edit, q: { ...edit.q, ...next } });
    };
    const invalid = (message, field) => { if (field === 'regions' || field === 'note' || field === 'number')
        setDetailsOpen(true); setError(message); setFocusField(field); };
    function validate(confirmed) {
        if (!edit)
            return false;
        if (confirmed && !edit.q.stem.trim()) {
            invalid(t('validationStem'), 'stem');
            return false;
        }
        if (confirmed && edit.q.judgment === 'unknown') {
            invalid(t('validationJudgment'), 'judgment');
            return false;
        }
        if (confirmed && needsReview(edit.q) && !checkedSource) {
            setError(t('checkRegions'));
            return false;
        }
        if (new Set(edit.q.regions.map(r => JSON.stringify(r))).size !== edit.q.regions.length) {
            invalid(t('duplicateRegion'), 'regions');
            return false;
        }
        if ((!selected?.record && !edit.q.regions.length && !edit.q.examSource && !edit.q.workbookSource) || edit.q.regions.some(r => r.width <= 0 || r.height <= 0 || r.x < 0 || r.y < 0 || r.x + r.width > 1.001 || r.y + r.height > 1.001)) {
            invalid(t('validationSource'), 'regions');
            return false;
        }
        return true;
    }
    const nextWhileEditing = edit && intakeId ? questions.find(q => queue.includes(q.value.id) && q.value.id !== edit.q.id && !q.value.confirmed && q.value.batchId === intakeId) : undefined;
    function save(confirmed) {
        if (!edit || changed || !validate(confirmed))
            return;
        if (confirmed && catalogReady && edit.q.links.some(link => !linkKeySet.has(mistakeLinkKey(link)))) {
            setLinkOpen(true);
            setError(t('staleResolve'));
            return;
        }
        const q = { ...edit.q, confirmed: confirmed || edit.q.confirmed };
        if (q.note.length > 8000) {
            invalid(t('validationNote'), 'note');
            return;
        }
        const nextItem = confirmed ? nextWhileEditing : undefined, wasConfirmed = edit.q.confirmed, currentIntake = intakeId, currentBatch = batch;
        const otherUnconfirmed = currentBatch ? batchCandidatesOf(currentBatch.value.id).filter(item => item.value.id !== q.id) : [];
        const canAutoFinish = Boolean(confirmed && currentIntake && currentBatch && !otherUnconfirmed.length && batchReadyToFinish(currentBatch.value));
        void run(async () => {
            const reply = await api.command({ action: 'save', question: q, revision: edit.revision, operationId: crypto.randomUUID() });
            setSelectedIds(ids => ids.filter(v => v !== q.id));
            if (nextItem) {
                api.notify?.(t('saved'), true);
                setQueue(items => items.filter(item => item !== q.id));
                start(nextItem.value, nextItem.revision);
            }
            else if (currentBatch && await maybeAutoFinishBatch(currentBatch, latestBatchRevision(reply, currentBatch.value.id, currentBatch.revision), canAutoFinish)) {
                clearEditor();
                setId(undefined);
                setQueue([]);
                setIntakeId(undefined);
            }
            else if (confirmed && wasConfirmed && !currentIntake) {
                api.notify?.(t('saved'), true);
                clearEditor();
            }
            else {
                api.notify?.(t(q.confirmed ? 'saved' : 'savedDraft'), true);
                setEdit(undefined);
                setSaved(q);
            }
        });
    }
    function dismissCandidate() {
        if (!edit || changed || edit.q.confirmed || edit.revision <= 0)
            return;
        const targetId = edit.q.id, targetRevision = edit.revision, nextItem = nextWhileEditing, currentIntake = intakeId;
        void run(async () => {
            await api.command({ action: 'delete', id: targetId, revision: targetRevision, operationId: crypto.randomUUID() });
            setSelectedIds(ids => ids.filter(v => v !== targetId));
            api.notify?.(t('removed'), true);
            if (nextItem) {
                setQueue(items => items.filter(item => item !== targetId));
                start(nextItem.value, nextItem.revision);
            }
            else if (currentIntake) {
                setEdit(undefined);
                setSaved({ ...edit.q, confirmed: true });
            }
            else {
                clearEditor();
                setId(undefined);
            }
        });
    }
    const returnIntake = () => { const target = intakeId ?? batch?.value.id; clearEditor(); setId(target); setQueue([]); };
    const confirmed = questions.filter(q => q.value.confirmed), subjectCounts = { math: 0, chinese: 0, english: 0, other: 0 };
    for (const q of confirmed) {
        const s = batchById.get(q.value.batchId)?.subject;
        if (s)
            subjectCounts[s] += 1;
    }
    const openBatches = batches.filter(b => !b.value.closed);
    const stale = (q) => catalogReady && q.links.some(link => !linkKeySet.has(mistakeLinkKey(link)));
    const groupKey = (link) => JSON.stringify([link.bookId, link.lessonId, link.conceptId ?? '']);
    const { practiceLinks, practiceLinkKeySet } = useMemo(() => {
        if (!catalogBooks)
            return { practiceLinks: [], practiceLinkKeySet: new Set() };
        const enabled = new Set(catalogBooks.filter(b => b.book.enabled !== false).map(b => b.book.id));
        const list = links.filter(link => enabled.has(link.bookId));
        return { practiceLinks: list, practiceLinkKeySet: new Set(list.map(mistakeLinkKey)) };
    }, [catalogBooks, links]);
    const linkedLessonKeys = new Set(), linkedConceptKeys = new Set();
    for (const row of confirmed) {
        if (subject && batchById.get(row.value.batchId)?.subject !== subject)
            continue;
        for (const link of row.value.links) {
            if (!link.lessonId || !practiceLinkKeySet.has(mistakeLinkKey(link)))
                continue;
            linkedLessonKeys.add(`${link.bookId}\0${link.lessonId}`);
            if (link.conceptId)
                linkedConceptKeys.add(`${link.bookId}\0${link.lessonId}\0${link.conceptId}`);
        }
    }
    const groupMap = new Map();
    for (const link of practiceLinks)
        if (link.lessonId && (link.conceptId ? linkedConceptKeys.has(`${link.bookId}\0${link.lessonId}\0${link.conceptId}`) : linkedLessonKeys.has(`${link.bookId}\0${link.lessonId}`)))
            groupMap.set(groupKey(link), link);
    const groups = [...groupMap.entries()], groupLink = groups.find(([key]) => key === group)?.[1];
    const availableTags = subject === 'math' ? MATH_ERROR_TAGS : subject === 'chinese' ? CHINESE_ERROR_TAGS : subject === 'english' ? ENGLISH_ERROR_TAGS : [];
    const weakReport = useMemo(() => catalogReady && catalogBooks ? deriveWeakConcepts({ questions: confirmed, batchById, books: catalogBooks, subject, mistakeStates }) : { concepts: [], attributedMistakeCount: 0, unattributedMistakeIds: [] }, [catalogReady, catalogBooks, confirmed, batchById, subject, mistakeStates]);
    const questionById = new Map(questions.map(row => [row.value.id, row]));
    function startBatchDiagnosis() {
        if (!api.diagnoseBatch || diagnosing || busy)
            return;
        const tried = new Set([...diagnosisJob?.items ?? [], ...diagnosisJob?.misses ?? []].filter(item => questionById.get(item.mistakeId)?.revision === item.revision).map(item => item.mistakeId));
        const targetIds = [...weakReport.unattributedMistakeIds].sort((a, b) => Number(tried.has(a)) - Number(tried.has(b))).slice(0, 20);
        if (!targetIds.length)
            return;
        diagAbort.current?.abort();
        const startSignal = new AbortController().signal, poll = new AbortController();
        diagAbort.current = poll;
        setError('');
        void api.diagnoseBatch(targetIds, startSignal)
            .then(job => {
            if (poll.signal.aborted)
                return;
            setDiagnosisJob(job);
            if (diagnosisFinished(job.status))
                showDiagnosisResult(job);
            else
                void followDiagnosis(poll.signal);
        })
            .catch(reason => { if (poll.signal.aborted)
            return; const msg = reason instanceof Error ? reason.message : t('failed'); setError(msg); api.notify?.(msg, false); });
    }
    function stopBatchDiagnosis() {
        if (!api.stopDiagnosis)
            return;
        const poll = diagAbort.current;
        void api.stopDiagnosis().then(job => { if (job && !poll?.signal.aborted)
            setDiagnosisJob(job); }).catch(reason => { if (!poll?.signal.aborted)
            api.notify?.(reason instanceof Error ? reason.message : t('failed'), false); });
    }
    function applyBatchDiagnosis() {
        applySuggestions(batchDiag?.filter(item => batchDiagPicked.includes(item.mistakeId)) ?? [], true);
    }
    function applySuggestions(chosen, batch) {
        if (!chosen.length)
            return;
        void run(async () => {
            let applied = 0, stale = 0;
            for (const item of chosen) {
                const current = questionById.get(item.mistakeId);
                if (!current)
                    continue;
                if (current.revision !== item.revision || item.links.some(link => !practiceLinkKeySet.has(mistakeLinkKey(link)))) {
                    stale += 1;
                    continue;
                }
                const mergedLinks = [...current.value.links], seenLinks = new Set(mergedLinks.map(mistakeLinkKey));
                for (const link of item.links) {
                    const k = mistakeLinkKey(link);
                    if (!seenLinks.has(k) && mergedLinks.length < 20) {
                        seenLinks.add(k);
                        mergedLinks.push(link);
                    }
                }
                await api.command({ action: 'save', revision: current.revision, operationId: crypto.randomUUID(), question: { ...current.value, links: mergedLinks, errorTags: [...new Set([...current.value.errorTags, ...item.errorTags])].slice(0, 5), note: item.diagnosis ? mergeDiagnosisNote(current.value.note, item.diagnosis) : current.value.note } });
                applied += 1;
            }
            if (batch) {
                setBatchDiag(undefined);
                setBatchDiagPicked([]);
            }
            if (applied)
                api.notify?.(t('batchDiagnosisApplied').replace('{n}', String(applied)), true);
            if (stale)
                api.notify?.(t('diagnosisStale'), false);
        });
    }
    const normalizedQuery = query.toLocaleLowerCase();
    const filtered = confirmed.filter(r => {
        if (groupLink && !r.value.links.some(link => link.bookId === groupLink.bookId && link.lessonId === groupLink.lessonId && (!groupLink.conceptId || link.conceptId === groupLink.conceptId) && practiceLinkKeySet.has(mistakeLinkKey(link))))
            return false;
        if ((filter === 'unlinked' && r.value.links.length) || (filter === 'partial' && r.value.judgment !== 'partial') || (filter === 'staleFilter' && !stale(r.value)))
            return false;
        if ((tagFilter && !r.value.errorTags.includes(tagFilter)) || (stageFilter && mistakeStage(mistakeStates?.[r.value.id]) !== stageFilter))
            return false;
        if (bookId && !r.value.links.some(l => l.bookId === bookId && (!pageIds?.length || pageIds.includes(l.pageId))))
            return false;
        const sourceBatch = batchById.get(r.value.batchId);
        return (!subject || sourceBatch?.subject === subject) && (!normalizedQuery || (r.value.stem + r.value.answer + (sourceBatch?.title ?? '')).toLocaleLowerCase().includes(normalizedQuery));
    }).sort((a, b) => b.revision - a.revision);
    function sortBatchCandidates(batchValue, list) {
        const pageOrder = new Map(batchValue.pages.map((page, index) => [page.id, index]));
        return [...list].sort((a, b) => {
            const ra = a.value.regions[0], rb = b.value.regions[0];
            const pa = ra ? (pageOrder.get(ra.pageId) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
            const pb = rb ? (pageOrder.get(rb.pageId) ?? Number.MAX_SAFE_INTEGER) : Number.MAX_SAFE_INTEGER;
            if (pa !== pb)
                return pa - pb;
            if (ra && rb && Math.abs(ra.y - rb.y) > 0.02)
                return ra.y - rb.y;
            if (ra && rb && ra.x !== rb.x)
                return ra.x - rb.x;
            return a.revision - b.revision;
        });
    }
    const paged = useProgressiveList(filtered, [subject, query, filter, tagFilter, stageFilter, group, bookId], PAGE_SIZE);
    const pending = openBatches.filter(b => (!subject || b.value.subject === subject) && b.value.title.toLocaleLowerCase().includes(normalizedQuery));
    const candidates = batch ? batchCandidatesOf(batch.value.id).filter(q => !saved?.confirmed || q.value.id !== saved.id) : [];
    const next = questions.find(q => queue.includes(q.value.id) && q.value.id !== saved?.id && !q.value.confirmed && q.value.batchId === intakeId);
    const selectSubject = (value) => { setSubject(value); setQuery(''); setFilter('all'); setTagFilter(''); setStageFilter(''); setGroup(''); setPracticeIds([]); setMode('notebook'); };
    const confirmAction = (request) => { setCheckedPhotos(false); setConfirm(request); };
    const mutate = async () => { if (!confirm)
        return; const req = confirm; await run(async () => { await api.command(req); setConfirm(undefined); clearEditor(); setId(req.action === 'delete' ? intakeId : undefined); api.notify?.(t(req.action === 'delete' ? 'removed' : 'finished'), true); }); };
    const confirmBatch = confirm?.action === 'finish' || confirm?.action === 'clean-empty' ? batches.find(row => row.value.id === confirm.id)?.value : undefined;
    const emptyBatch = confirmBatch && isBatchEmpty(confirmBatch), finishBlocked = confirmBatch && batchCandidatesOf(confirmBatch.id).length > 0;
    const visibleOpenBatches = openBatches.filter(b => !subject || b.value.subject === subject);
    const canDirectFinishSaved = Boolean(saved?.confirmed && intakeId && batch && !candidates.length && batchReadyToFinish(batch.value));
    const queueIndex = edit && queue.length > 1 ? queue.indexOf(edit.q.id) + 1 : 0;
    const dialogFooter = saved ? _jsxs("div", { className: css.toolbar, children: [intakeId && (next ? _jsx(Button, { disabled: busy, onClick: () => start(next.value, next.revision), children: t('reviewNext') }) : canDirectFinishSaved && batch ? _jsx(Button, { disabled: busy, onClick: () => finishBatchDirect(batch), children: t('finishIntakeDirect') }) : _jsx(Button, { onClick: returnIntake, children: t(candidates.length ? 'returnIntake' : 'finishNow') })), _jsx(Button, { variant: "outline", onClick: close, children: t('returnNotebook') }), intakeId && _jsx(Button, { variant: "outline", onClick: returnIntake, children: t('manageBatch') })] }) : edit ? _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { variant: "outline", disabled: busy, onClick: () => { if (dirty)
                    setLeaving('cancel');
                else
                    setEdit(undefined); }, children: t('cancel') }), !edit.q.confirmed && edit.revision > 0 && _jsx(Button, { variant: "ghost", disabled: busy || !!changed, onClick: dismissCandidate, children: t('notMistakeDelete') }), !edit.q.confirmed && _jsx(Button, { variant: "outline", disabled: busy || !!changed, onClick: () => save(false), children: t('draft') }), _jsx("span", { className: css.footerSpacer }), _jsx(Button, { disabled: busy || !!changed, onClick: () => save(true), children: edit.q.confirmed ? t('save') : nextWhileEditing ? `${t('confirmAndNext')}${queueIndex > 0 ? ` (${queueIndex}/${queue.length})` : ''}` : t('confirmAndFinish') })] }) : undefined;
    return _jsxs("section", { className: `${css.root} study-surface`, "aria-label": t(bookId ? 'related' : 'shelf'), children: [_jsxs("div", { className: css.shelfHeader, children: [_jsxs("div", { children: [_jsx("h2", { children: t(bookId ? 'related' : 'subjectNotebook') }), !bookId && _jsx("p", { className: css.notice, children: t('shelfHint') })] }), _jsxs("span", { children: [t('allScope'), " \u00B7 ", value ? confirmed.length : '—', " ", t('collected')] }), !bookId && value && _jsx(HistoricalMistake, { subject: subject, busy: busy, t: t, save: (command, done) => void run(async () => {
                            const { saved } = await api.command(command);
                            if (!saved?.value || !('stem' in saved.value))
                                throw new Error(t('failed'));
                            selectSubject(command.subject);
                            done();
                            api.notify?.(t('saved'), true);
                            setId(saved.value.id);
                        }) }, sessionId), _jsx(Button, { variant: "outline", size: "sm", disabled: busy, onClick: retry, children: t('refresh') })] }), resource.failure && _jsxs("div", { className: css.readNotice, role: "alert", children: [resource.failure.message || t('readFailed'), " ", _jsx(Button, { variant: "outline", size: "sm", onClick: retry, children: t('refresh') })] }), !value ? !resource.failure && _jsx("div", { role: "status", "aria-label": t('loading'), children: [0, 1, 2, 3].map(n => _jsx("div", { className: css.skeleton }, n)) }) : _jsxs(_Fragment, { children: [!bookId && !!visibleOpenBatches.length && _jsx("section", { className: css.inlineReviewSection, "aria-label": t('pendingSection'), children: visibleOpenBatches.map(row => {
                            const batchCandidates = sortBatchCandidates(row.value, batchCandidatesOf(row.value.id)), readyCount = batchCandidates.filter(q => canQuickCollect(q.value)).length, batchModel = row.value.pages.find(page => page.model)?.model;
                            return _jsxs("article", { className: css.inlineBatchCard, children: [_jsxs("div", { className: css.inlineBatchHead, children: [_jsxs("div", { className: css.inlineBatchTitle, children: [_jsxs("h3", { children: [t('pendingSection'), " \u00B7 ", row.value.title] }), _jsxs("span", { className: css.notice, children: [t(row.value.subject), " \u00B7 ", row.value.pages.length, " ", t('photo'), " \u00B7 ", batchCandidates.length, " ", t('awaiting'), batchModel ? ` · ${batchModel.provider} / ${batchModel.model}` : ''] })] }), _jsxs("div", { className: css.toolbar, children: [readyCount > 0 && _jsxs(Button, { size: "sm", disabled: busy, onClick: () => collectBatchAll(row), children: [t('collectAll'), " \u00B7 ", readyCount] }), !batchCandidates.length && !hasRunningPage(row.value) && row.value.pages.length > 0 && _jsx(Button, { size: "sm", disabled: busy, onClick: () => finishBatchDirect(row), children: t('finishIntakeDirect') }), isBatchEmpty(row.value) && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => confirmAction({ action: 'clean-empty', id: row.value.id, revision: row.revision, operationId: crypto.randomUUID() }), children: t('cleanEmpty') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => openBatchManager(row.value.id), children: t('manageBatch') })] })] }), !!batchCandidates.length && _jsx("div", { className: css.inlineCandidateList, children: batchCandidates.map(qRow => {
                                            const ok = canQuickCollect(qRow.value), judgmentTone = qRow.value.judgment === 'wrong' ? 'error' : qRow.value.judgment === 'partial' ? 'warn' : undefined;
                                            return _jsxs("div", { className: css.inlineCandidateRow, children: [_jsx("button", { className: css.previewButton, "aria-label": `${t('edit')} · ${qRow.value.number || t('noNumber')}`, onClick: () => openCandidateReview(row.value.id, batchCandidates, qRow), children: _jsx(MistakePreview, { active, t, session: sessionId, batch: row.value, q: qRow.value, useResource: (useResource) }) }), _jsxs("div", { className: css.questionBody, children: [_jsx("div", { className: css.stemExcerpt, children: _jsx(Text, { text: qRow.value.stem.slice(0, 300), t: t }) }), qRow.value.answer && _jsxs("div", { className: css.inlineAnswer, children: [t('answer'), " \u00B7 ", qRow.value.answer.slice(0, 140)] }), qRow.value.note && _jsx("div", { className: css.inlineAnswer, children: qRow.value.note.slice(0, 160) }), _jsxs("div", { className: css.metadata, children: [qRow.value.number && _jsx("span", { children: qRow.value.number }), _jsx("span", { "data-tone": judgmentTone, children: t(qRow.value.judgment) }), qRow.value.links.filter(l => l.conceptId).map((link, idx) => _jsx("span", { "data-tone": "info", children: link.label.split(' · ').at(-1) }, `${link.conceptId}:${idx}`)), qRow.value.errorTags.map(tag => _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) }, tag)), !ok && _jsx("span", { "data-tone": "warn", children: t(needsReview(qRow.value) ? 'checkRegions' : 'needsFixHint') })] })] }), _jsxs("div", { className: css.rowActions, children: [_jsx(Button, { size: "sm", disabled: busy, onClick: () => quickCollectOne(qRow, row), children: t(ok ? 'collectOne' : 'edit') }), ok && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => openCandidateReview(row.value.id, batchCandidates, qRow), children: t('edit') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => quickDismissOne(qRow, row), children: t('dismissShort') })] })] }, qRow.key);
                                        }) })] }, row.key);
                        }) }), _jsxs("div", { className: !bookId ? css.workspace : undefined, children: [!bookId && _jsxs("nav", { className: css.subjects, "aria-label": t('subjectNotebook'), children: [_jsxs("button", { "aria-current": !subject, onClick: () => selectSubject(), children: [_jsx("span", { children: t('allQuestions') }), _jsx("span", { className: css.subjectCount, children: confirmed.length })] }), notebooks.filter(s => s !== 'other' || batches.some(b => b.value.subject === s)).map(s => _jsxs("button", { "aria-current": subject === s, "aria-label": `${t(`${s}Notebook`)} ${subjectCounts[s]} ${t('collected')}`, onClick: () => selectSubject(s), children: [_jsx("span", { className: css.subjectBook, "data-subject": s, "aria-hidden": "true" }), _jsx("span", { children: t(s) }), _jsx("span", { className: css.subjectCount, children: subjectCounts[s] })] }, s))] }), _jsxs("div", { className: css.panel, children: [!bookId && mode === 'notebook' && catalogReady && confirmed.length > 0 && (weakReport.concepts.length > 0 || (weakReport.unattributedMistakeIds.length > 0 && !!api.diagnoseBatch)) && _jsxs("section", { className: css.weakCard, "aria-label": t('weakConceptsTitle'), children: [_jsxs("div", { className: css.panelHead, children: [_jsxs("div", { children: [_jsx("h3", { children: t('weakConceptsTitle') }), _jsxs("span", { className: css.notice, children: [weakReport.concepts.length > 0 ? t('weakConceptsSummary').replace('{n}', String(weakReport.concepts.length)) : t('weakConceptsEmpty'), weakReport.unattributedMistakeIds.length > 0 ? ` · ${t('weakUnattributed').replace('{n}', String(weakReport.unattributedMistakeIds.length))}` : ''] })] }), api.diagnoseBatch && weakReport.unattributedMistakeIds.length > 0 && _jsx("div", { className: css.toolbar, children: diagnosing ? _jsx(Button, { size: "sm", variant: "outline", disabled: diagnosisJob?.status === 'stopping', onClick: stopBatchDiagnosis, children: t(diagnosisJob?.status === 'stopping' ? 'diagnosisStopping' : 'diagnosisStop') }) : _jsxs(Button, { size: "sm", variant: weakReport.concepts.length ? 'outline' : 'primary', disabled: busy, onClick: startBatchDiagnosis, children: [t(diagnosisJob?.status === 'interrupted' || diagnosisJob?.status === 'stopped' ? 'diagnosisContinue' : 'diagnoseBatch'), " \u00B7 ", Math.min(20, weakReport.unattributedMistakeIds.length)] }) })] }), diagnosing && diagnosisJob && _jsxs("p", { className: css.notice, role: "status", children: [t(diagnosisJob.status === 'stopping' ? 'diagnosisStopping' : 'diagnosingBatch'), " \u00B7 ", diagnosisJob.completedChunks, "/", diagnosisJob.totalChunks] }), diagnosisJob?.status === 'stopped' && _jsx("p", { className: css.readNotice, role: "status", children: t('diagnosisStopped') }), diagnosisJob?.status === 'interrupted' && _jsx("p", { className: css.readNotice, role: "status", children: t('diagnosisInterrupted') }), diagnosisJob?.failedChunks ? _jsx("p", { className: css.readNotice, role: "status", children: t('diagnosisPartial').replace('{n}', String(diagnosisJob.failedChunks)) }) : null, catalogBooks && weakReport.unattributedMistakeIds.length > 0 && _jsx(ConceptCheck, { t: t, books: catalogBooks, job: diagnosisJob, disabled: busy || diagnosing, apply: item => applySuggestions([item], false), rows: weakReport.unattributedMistakeIds.map(id => {
                                                    const { value: q, revision } = questionById.get(id);
                                                    return { q, revision, subject: batchById.get(q.batchId)?.subject ?? 'other', stale: stale(q) };
                                                }) }), batchDiag && batchDiag.length > 0 && _jsxs("div", { className: css.diagReviewBox, children: [_jsxs("div", { className: css.panelHead, children: [_jsx("strong", { children: t('diagnoseBatchTitle') }), _jsxs("div", { className: css.toolbar, children: [_jsxs(Button, { size: "sm", disabled: busy || !batchDiagPicked.length, onClick: applyBatchDiagnosis, children: [t('applyBatchDiagnosis'), " \u00B7 ", batchDiagPicked.length] }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => { setBatchDiag(undefined); setBatchDiagPicked([]); }, children: t('cancel') })] })] }), batchDiag.map(item => { const current = questionById.get(item.mistakeId), q = current?.value, stale = !current || current.revision !== item.revision; return _jsxs("label", { className: css.diagReviewRow, children: [_jsx("input", { type: "checkbox", checked: batchDiagPicked.includes(item.mistakeId), disabled: busy || stale, onChange: e => setBatchDiagPicked(ids => toggleList(ids, item.mistakeId, e.target.checked)) }), _jsxs("div", { className: css.weakInfo, children: [_jsx("strong", { children: q ? `${q.number ? `${q.number} · ` : ''}${q.stem.slice(0, 72)}` : item.mistakeId }), stale && _jsx("span", { className: css.readNotice, children: t('diagnosisStale') }), item.diagnosis && _jsx("span", { className: css.notice, children: item.diagnosis }), _jsxs("div", { className: css.metadata, children: [item.links.map((link, idx) => _jsx("span", { "data-tone": "info", children: link.label.split(' · ').at(-1) }, `${link.conceptId ?? link.pageId}:${idx}`)), item.errorTags.map(tag => _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) }, tag))] })] })] }, item.mistakeId); })] }), weakReport.concepts.length > 0 && _jsxs("div", { className: css.weakList, children: [(showAllWeak ? weakReport.concepts : weakReport.concepts.slice(0, 5)).map(item => {
                                                        const activeGroup = group === item.groupKey;
                                                        return _jsxs("div", { className: css.weakRow, "data-active": activeGroup ? 'true' : undefined, children: [_jsxs("div", { className: css.weakInfo, children: [_jsxs("div", { className: css.weakTitleRow, children: [_jsx("strong", { children: item.conceptName }), _jsxs("span", { className: css.notice, children: [item.bookTitle, item.lessonTitle ? ` · ${item.lessonTitle}` : ''] })] }), _jsxs("div", { className: css.metadata, children: [_jsxs("span", { "data-tone": item.unconsolidatedCount > 0 ? 'error' : 'success', children: [item.mistakeCount, " ", t('questionsUnit')] }), mistakeStates !== undefined && item.unconsolidatedCount > 0 && _jsx("span", { "data-tone": "warn", children: t('weakUnconsolidated').replace('{n}', String(item.unconsolidatedCount)) }), item.topErrorTags.map(entry => _jsxs("span", { children: [t(ERROR_TAG_KEYS[entry.tag]), " \u00B7 ", entry.count] }, entry.tag)), item.prerequisites.length > 0 && _jsxs("span", { "data-tone": "info", children: [t('weakPrereqPrefix'), " \u00B7 ", item.prerequisites.map(p => p.name).join(' / ')] })] }), item.sampleDiagnosis && _jsx("span", { className: css.notice, children: item.sampleDiagnosis })] }), _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { size: "sm", variant: activeGroup ? 'primary' : 'outline', onClick: () => { setGroup(activeGroup ? '' : item.groupKey); setPracticeIds([]); }, children: t(activeGroup ? 'weakClearConcept' : 'weakFilterConcept') }), api.practiceGroup && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(() => api.practiceGroup({ kind: 'mistakes', group: { bookId: item.bookId, lessonId: item.lessonId, conceptId: item.conceptId }, questions: item.mistakes.slice(0, 5) }, crypto.randomUUID())), children: t('weakPracticeConcept') }), (item.subject === 'math' || item.subject === 'english') && api.createMistakeExam && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void run(async () => { await api.createMistakeExam(buildMistakeExamRequest(`${item.conceptName} · ${t('weakExamConcept')}`, 'redo', item.mistakes.slice(0, 20).map(m => m.mistakeId))); api.notify?.(t('mathExamCreated'), true); }), children: t('weakExamConcept') })] })] }, item.key);
                                                    }), weakReport.concepts.length > 5 && _jsx("div", { className: css.toolbar, children: _jsx(Button, { size: "sm", variant: "ghost", onClick: () => setShowAllWeak(v => !v), children: showAllWeak ? t('close') : `${t('showAll')} · ${weakReport.concepts.length}` }) })] })] }), _jsxs("div", { className: css.filterCard, children: [_jsxs("div", { className: css.panelHead, children: [_jsx("h3", { children: t(mode === 'pending' ? 'pendingIntake' : subject ? `${subject}Notebook` : 'allQuestions') }), _jsx("span", { className: css.notice, children: mode === 'notebook' ? `${filtered.length} ${t('matches')}` : `${pending.length} ${t('batchesUnit')}` })] }), _jsxs("div", { className: css.searchRow, children: [_jsx("input", { "aria-label": t('search'), placeholder: t('search'), value: query, onChange: e => setQuery(e.target.value) }), mode === 'notebook' && api.practiceGroup && _jsxs("label", { className: css.groupSelect, children: [_jsx("span", { children: t('practiceGroup') }), _jsxs("select", { "aria-label": t('practiceGroup'), value: groupLink ? group : '', disabled: busy || !catalogReady, onChange: e => { setGroup(e.target.value); setPracticeIds([]); }, children: [_jsx("option", { value: "", children: t('allQuestions') }), groups.map(([key, link]) => _jsx("option", { value: key, children: link.label }, key))] })] })] }), mode === 'notebook' && _jsxs("div", { className: css.toolbar, children: [['all', 'unlinked', 'partial', 'staleFilter'].map(key => _jsx(Button, { size: "sm", variant: filter === key ? 'primary' : 'outline', disabled: key === 'staleFilter' && !catalogReady, onClick: () => setFilter(key), children: t(key === 'all' ? 'allQuestions' : key) }, key)), availableTags.length > 0 && _jsxs("select", { "aria-label": t('errorTagFilter'), value: tagFilter, onChange: e => { setTagFilter(e.target.value); setPracticeIds([]); }, children: [_jsx("option", { value: "", children: t('allTags') }), availableTags.map(tag => _jsx("option", { value: tag, children: t(ERROR_TAG_KEYS[tag]) }, tag))] }), mistakeStates !== undefined && _jsxs("select", { "aria-label": t('stageFilter'), value: stageFilter, onChange: e => { setStageFilter(e.target.value); setPracticeIds([]); }, children: [_jsx("option", { value: "", children: t('stageAll') }), ['redo', 'correct', 'check', 'consolidated'].map(stage => _jsx("option", { value: stage, children: t(STAGE_LABELS[stage]) }, stage))] }), groupLink && api.practiceGroup && _jsx(Button, { size: "sm", disabled: busy || !practiceIds.some(id => filtered.some(row => row.value.id === id)), onClick: () => void run(async () => {
                                                            const selection = { kind: 'mistakes', group: { bookId: groupLink.bookId, lessonId: groupLink.lessonId, ...(groupLink.conceptId ? { conceptId: groupLink.conceptId } : {}) }, questions: filtered.filter(row => practiceIds.includes(row.value.id)).map(row => ({ mistakeId: row.value.id, revision: row.revision })) };
                                                            const key = JSON.stringify(selection);
                                                            if (groupRequest.current?.key !== key)
                                                                groupRequest.current = { key, id: crypto.randomUUID() };
                                                            await api.practiceGroup(selection, groupRequest.current.id);
                                                            groupRequest.current = undefined;
                                                            setPracticeIds([]);
                                                        }), children: t('practiceSelected') }), (subject === 'math' || subject === 'english') && api.createMistakeExam && ['redo', 'variant'].map(examMode => _jsx(Button, { size: "sm", variant: examMode === 'redo' ? 'outline' : 'ghost', disabled: busy || !practiceIds.some(id => filtered.some(row => row.value.id === id)), onClick: () => void run(async () => {
                                                            const chosenIds = filtered.filter(row => practiceIds.includes(row.value.id)).map(row => row.value.id).slice(0, 20);
                                                            if (!chosenIds.length)
                                                                return;
                                                            const title = `${t(subject === 'english' ? 'englishNotebook' : 'mathNotebook')} · ${tagFilter ? t(ERROR_TAG_KEYS[tagFilter]) : t(examMode === 'redo' ? 'mathExamRedo' : 'mathExamVariant')}`;
                                                            const reqKey = JSON.stringify({ examMode, chosenIds, title });
                                                            if (examPaperRequest.current?.key !== reqKey)
                                                                examPaperRequest.current = { key: reqKey, requestId: crypto.randomUUID(), paperId: crypto.randomUUID() };
                                                            await api.createMistakeExam(buildMistakeExamRequest(title, examMode, chosenIds, examPaperRequest.current));
                                                            examPaperRequest.current = undefined;
                                                            setPracticeIds([]);
                                                            api.notify?.(t('mathExamCreated'), true);
                                                        }), children: t(examMode === 'redo' ? 'mathExamRedo' : 'mathExamVariant') }, examMode))] })] }), mode === 'pending' ? pending.length ? pending.map(row => {
                                        const batchCandidates = batchCandidatesOf(row.value.id);
                                        return _jsxs("article", { className: css.row, children: [_jsx("h3", { children: row.value.title }), _jsxs("span", { children: [row.value.pages.length, " ", t('photo'), " \u00B7 ", batchCandidates.length, " ", t('awaiting')] }), _jsxs("div", { className: css.toolbar, children: [batchCandidates.length > 0 && _jsxs(Button, { onClick: () => startBatchReview(row), children: [t('startReview'), " \u00B7 ", batchCandidates.length] }), !batchCandidates.length && !hasRunningPage(row.value) && row.value.pages.length > 0 && _jsx(Button, { disabled: busy, onClick: () => finishBatchDirect(row), children: t('finishIntakeDirect') }), _jsx(Button, { variant: "outline", onClick: () => openBatchManager(row.value.id), children: t('manageBatch') }), isBatchEmpty(row.value) && _jsx(Button, { variant: "outline", onClick: () => confirmAction({ action: 'clean-empty', id: row.value.id, revision: row.revision, operationId: crypto.randomUUID() }), children: t('cleanEmpty') })] })] }, row.key);
                                    }) : _jsx("p", { children: t('noPending') }) : filtered.length ? _jsxs("div", { className: css.questionList, children: [paged.visible.map(row => {
                                                const source = batchById.get(row.value.batchId), stage = mistakeStates !== undefined ? mistakeStage(mistakeStates[row.value.id]) : undefined;
                                                const judgmentTone = row.value.judgment === 'wrong' ? 'error' : row.value.judgment === 'partial' ? 'warn' : undefined;
                                                const stageTone = stage === 'consolidated' ? 'success' : stage === 'check' ? 'info' : undefined;
                                                return _jsxs("article", { className: css.questionRow, children: [_jsx("button", { className: css.previewButton, "aria-label": `${t('viewQuestion')} · ${row.value.number || t('noNumber')}`, onClick: () => openQuestion(row.value, row.revision, false), children: source && _jsx(MistakePreview, { active, t, session: sessionId, batch: source, q: row.value, useResource: (useResource) }) }), _jsxs("div", { className: css.questionBody, children: [(groupLink || ((subject === 'math' || subject === 'english') && api.createMistakeExam)) && _jsxs("label", { className: css.practiceChoice, children: [_jsx("input", { type: "checkbox", checked: practiceIds.includes(row.value.id), disabled: busy || (!practiceIds.includes(row.value.id) && practiceIds.length >= (groupLink ? 5 : 20)), onChange: e => setPracticeIds(ids => toggleList(ids, row.value.id, e.target.checked)) }), t(groupLink ? 'selectPractice' : 'mathExamSelect')] }), _jsx("div", { className: css.stemExcerpt, children: _jsx(Text, { text: row.value.stem.slice(0, 500), t: t }) }), _jsxs("small", { children: [source?.title, " \u00B7 ", row.value.number || t('noNumber'), row.value.regions.length > 1 && ` · ${row.value.regions.length} ${t('sourceRegion')}`] }), _jsxs("div", { className: css.metadata, children: [_jsx("span", { "data-tone": judgmentTone, children: t(row.value.judgment) }), stage && _jsx("span", { "data-tone": stageTone, children: t(STAGE_LABELS[stage]) }), _jsx("span", { children: t(!row.value.links.length ? 'unlinked' : !catalogReady ? 'catalogUnknown' : stale(row.value) ? 'stale' : 'linkedCount') }), row.value.errorTags.map(tag => _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) }, tag))] })] }), _jsxs("div", { className: css.rowActions, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: () => openQuestion(row.value, row.revision, false), children: t('viewQuestion') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openQuestion(row.value, row.revision, true), children: t('edit') })] })] }, row.key);
                                            }), paged.hasMore && _jsxs("div", { className: css.toolbar, children: [_jsxs(Button, { variant: "outline", size: "sm", onClick: paged.showMore, children: [t('showMore'), " \u00B7 ", paged.visibleCount, "/", paged.total] }), _jsx(Button, { variant: "ghost", size: "sm", onClick: paged.showAll, children: t('showAll') })] })] }) : _jsxs("div", { className: css.empty, children: [_jsx("p", { children: t(query || filter !== 'all' || tagFilter || stageFilter ? 'noMatches' : 'empty') }), (query || filter !== 'all' || tagFilter || stageFilter) && _jsx(Button, { variant: "outline", onClick: () => { setQuery(''); setFilter('all'); setTagFilter(''); setStageFilter(''); }, children: t('clearFilters') })] })] })] })] }), _jsx(Modal, { open: active && !!id, title: t(saved ? 'saved' : edit ? 'edit' : selected ? 'viewQuestion' : 'pendingIntake'), closeLabel: t('close'), onClose: close, className: css.dialog, contentClassName: css.dialogContent, footer: dialogFooter, children: _jsxs("div", { className: `${css.root} study-surface`, ref: form, children: [error && _jsx("p", { role: "alert", children: error }), saved ? _jsxs("div", { className: css.success, role: "status", children: [_jsx("h3", { children: canDirectFinishSaved ? t('intakeAllReviewed') : saved.confirmed ? `${t('collectedInto')} ${t(`${batch?.value.subject ?? subject ?? 'other'}Notebook`)}` : t('savedDraft') }), _jsx("p", { children: t(saved.confirmed ? 'savedHint' : 'draftOutside') }), intakeId && _jsx("p", { children: t(candidates.length ? 'intakeBlocked' : 'intakeComplete') })] }) : edit ? _jsxs(_Fragment, { children: [batch && _jsxs("div", { className: css.reviewHeader, children: [_jsxs("strong", { children: [batch.value.title, edit.q.number ? ` · ${edit.q.number}` : ''] }), queueIndex > 0 && _jsxs("span", { className: css.reviewProgress, children: [queueIndex, " / ", queue.length] })] }), changed && _jsxs("div", { role: "alert", children: [_jsx("p", { children: t('changed') }), selected && _jsxs("details", { open: true, children: [_jsx("summary", { children: t('useCurrent') }), ['stem', 'answer', 'reference', 'note'].map(field => _jsxs("section", { children: [_jsx("h3", { children: t(field) }), _jsx(Text, { text: selected.value[field], t: t })] }, field))] }), _jsx(Button, { variant: "outline", onClick: () => setEdit(undefined), children: t('useCurrent') }), selected && _jsx(Button, { variant: "outline", onClick: () => setEdit({ ...edit, revision: selected.revision }), children: t('useDraft') })] }), _jsxs("div", { className: css.compare, children: [_jsx(QuestionSources, { q: edit.q, ...(batch ? { batch: batch.value } : {}), sessionId: sessionId, active: active, useResource: (useResource), ...(api.openExamAttempt ? { onOpenAttempt: api.openExamAttempt } : {}), onRegions: regions => update({ regions }), t: t }), _jsxs("div", { className: css.fields, children: [needsReview(edit.q) && _jsx("label", { children: _jsxs("span", { children: [_jsx("input", { type: "checkbox", checked: checkedSource, onChange: e => setCheckedSource(e.target.checked) }), " ", t('checkedSource')] }) }), sourceOwned && _jsx("p", { className: css.notice, children: t('sourceReadOnly') }), _jsxs("label", { children: [t('stem'), _jsx("textarea", { readOnly: sourceOwned, "data-field": "stem", rows: 4, maxLength: 8000, value: edit.q.stem, onChange: e => update({ stem: e.target.value }) })] }), _jsxs("label", { children: [t('answer'), _jsx("textarea", { readOnly: sourceOwned, "data-field": "answer", rows: 2, maxLength: 8000, value: edit.q.answer, onChange: e => update({ answer: e.target.value }) })] }), edit.q.responseEvidence && _jsxs("section", { className: css.notice, children: [_jsx("h3", { children: t('firstResponse') }), edit.q.responseEvidence.firstResponseStatus === 'visible' ? _jsx(Text, { text: edit.q.responseEvidence.firstResponse ?? '', t: t }) : _jsx("p", { children: t('responseUnknown') }), edit.q.responseEvidence.correctedResponse && _jsxs(_Fragment, { children: [_jsx("h3", { children: t('correctedResponse') }), _jsx(Text, { text: edit.q.responseEvidence.correctedResponse, t: t })] })] }), _jsx("div", { className: css.compactRow, children: _jsxs("label", { children: [t('judgment'), _jsx("select", { disabled: sourceOwned, "data-field": "judgment", value: edit.q.judgment, onChange: e => update({ judgment: e.target.value }), children: ['unknown', 'wrong', 'partial'].map(k => _jsx("option", { value: k, children: t(k) }, k)) })] }) }), (batch?.value.subject === 'math' || batch?.value.subject === 'chinese' || batch?.value.subject === 'english') && _jsxs("fieldset", { children: [_jsx("legend", { children: t('errorTags') }), _jsx("div", { className: css.tagGrid, children: (batch.value.subject === 'math' ? MATH_ERROR_TAGS : batch.value.subject === 'chinese' ? CHINESE_ERROR_TAGS : ENGLISH_ERROR_TAGS).map((tag) => _jsxs("label", { className: css.tagChip, children: [_jsx("input", { type: "checkbox", checked: edit.q.errorTags.includes(tag), disabled: !edit.q.errorTags.includes(tag) && edit.q.errorTags.length >= 5, onChange: e => update({ errorTags: e.target.checked ? [...edit.q.errorTags, tag] : edit.q.errorTags.filter(item => item !== tag) }) }), _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) })] }, tag)) })] }), _jsxs("details", { className: css.collapseSection, open: linkOpen, onToggle: e => setLinkOpen(e.currentTarget.open), children: [_jsxs("summary", { children: [_jsx("span", { children: t('optionalLink') }), _jsx("span", { className: css.notice, children: edit.q.links.length ? `${t('linkedSummary')} · ${edit.q.links.length}` : t('unlinked') })] }), _jsxs("div", { className: css.collapseBody, children: [api.suggest && catalogReady && _jsx(MistakeSuggestions, { question: edit.q, revision: edit.revision, suggest: api.suggest, choose: link => update({ links: [...edit.q.links, link] }), preview: link => _jsx(LinkedPage, { session: sessionId, link: link, useResource: (useResource), active, t }), t: t }, JSON.stringify([edit.q.id, edit.q.stem, edit.revision])), !catalogReady && _jsx("p", { role: "status", children: t(catalog.failure ? 'linkUnavailable' : 'loading') }), edit.q.links.map((link, index) => _jsxs("div", { children: [_jsxs("span", { children: [link.label, " ", catalogReady && !linkKeySet.has(mistakeLinkKey(link)) && t('stale')] }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => update({ links: edit.q.links.filter((_, n) => n !== index) }), children: t('remove') })] }, linkItemKey(link, index))), _jsxs("label", { children: [t('linkSearch'), _jsx("input", { value: search, onChange: e => setSearch(e.target.value) })] }), (search ? subjectLinks.filter(link => link.label.toLocaleLowerCase().includes(search.toLocaleLowerCase())) : subjectLinks).slice(0, 30).map((link, index) => _jsxs("div", { className: css.linkChoice, children: [_jsx(LinkedPage, { session: sessionId, link: link, useResource: (useResource), active, t }), _jsx(Button, { variant: "outline", size: "sm", disabled: !catalogReady || edit.q.links.some(l => sameLink(l, link)) || edit.q.links.length >= 20, onClick: () => update({ links: [...edit.q.links, link] }), children: t('link') })] }, linkItemKey(link, index)))] })] }), _jsxs("details", { className: css.collapseSection, open: detailsOpen, onToggle: e => setDetailsOpen(e.currentTarget.open), children: [_jsx("summary", { children: _jsx("span", { children: t('moreDetails') }) }), _jsxs("div", { className: css.collapseBody, children: [_jsxs("div", { className: css.compactRow, children: [_jsxs("label", { children: [t('number'), _jsx("input", { readOnly: sourceOwned, "data-field": "number", maxLength: 40, value: edit.q.number, onChange: e => update({ number: e.target.value }) })] }), _jsxs("label", { children: [t('reviewer'), _jsx("select", { value: edit.q.grading, onChange: e => update({ grading: e.target.value }), children: ['teacher', 'parent', 'self'].map(k => _jsx("option", { value: k, children: t(k) }, k)) })] })] }), _jsxs("label", { children: [t('reference'), _jsx("textarea", { readOnly: !!edit.q.examSource, "data-field": "reference", rows: 2, maxLength: 8000, value: edit.q.reference, onChange: e => update({ reference: e.target.value }) })] }), _jsx(WorkbookPoints, { q: edit.q }), _jsxs("label", { children: [t('reasonLabel'), _jsx("input", { "data-field": "errorReason", maxLength: 2000, value: edit.q.errorReason ?? '', onChange: e => update({ errorReason: e.target.value }) })] }), _jsxs("label", { children: [t('note'), _jsx("textarea", { "data-field": "note", rows: 2, maxLength: 8000, value: edit.q.note, onChange: e => update({ note: e.target.value }) })] }), !!edit.q.regions.length && !sourceOwned && !edit.q.workbookSource && !edit.q.schoolSource && !edit.q.examSource && _jsxs("details", { "data-field": "regions", children: [_jsx("summary", { children: t('preciseCrop') }), edit.q.regions.map((region, index) => _jsxs("fieldset", { children: [_jsxs("legend", { children: [t('sourceRegion'), " ", index + 1] }), ['x', 'y', 'width', 'height'].map(axis => _jsxs("label", { children: [t(axis), _jsx("input", { type: "number", min: axis === 'width' || axis === 'height' ? .001 : 0, max: 1, step: .01, value: region[axis], onChange: e => update({ regions: edit.q.regions.map((r, n) => n === index ? { ...r, [axis]: Number(e.target.value) } : r) }) })] }, axis))] }, `${region.pageId}:${index}`))] })] })] })] })] })] }) : selected ? _jsxs(_Fragment, { children: [_jsxs("h3", { children: [batch?.value.title, " \u00B7 ", selected.value.number || t('noNumber')] }), _jsxs("div", { className: css.toolbar, children: [selected.value.confirmed && _jsxs(_Fragment, { children: [_jsx(Button, { size: "sm", variant: "outline", onClick: () => requestKnowledgeSection('graph', { sessionId, mistakeId: selected.value.id }), children: t('reviewLocale') === 'zh' ? '查看知识图谱' : 'View knowledge graph' }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => requestKnowledgeSection('bank', { sessionId, mistakeId: selected.value.id }), children: t('reviewLocale') === 'zh' ? '核对知识点与订正' : 'Review points and correct' })] }), selected.value.confirmed && api.practice && _jsx(Button, { disabled: busy, onClick: () => void run(async () => { if (practiceRequest.current?.id !== selected.value.id)
                                                practiceRequest.current = { id: selected.value.id, request: crypto.randomUUID() }; await api.practice(selected.value.id, selected.revision, practiceRequest.current.request); practiceRequest.current = undefined; close(); }), children: t('practice') }), selected.value.confirmed && api.explainMistake && _jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(async () => { await api.explainMistake(selected.value.id, selected.revision, crypto.randomUUID()); close(); }), children: t('explainAnimated') }), selected.value.confirmed && batch?.value.subject === 'math' && api.addMathPitfall && _jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(async () => { const validLink = selected.value.links.find(link => link.lessonId && practiceLinks.some(current => sameLink(current, link))) ?? selected.value.links.find(link => !!link.lessonId); if (!validLink)
                                                throw new Error(t('mathPitfallNeedLink')); await api.addMathPitfall(selected.value, validLink); api.notify?.(t('mathPitfallAdded'), true); }), children: t('mathPitfallAdd') }), _jsx(Button, { onClick: () => start(selected.value, selected.revision), children: t('edit') }), _jsx(Button, { variant: "outline", onClick: () => confirmAction({ action: 'delete', id: selected.value.id, revision: selected.revision, operationId: crypto.randomUUID() }), children: t('remove') })] }), _jsxs("div", { className: css.compare, children: [_jsx(QuestionSources, { q: selected.value, ...(batch ? { batch: batch.value } : {}), sessionId: sessionId, active: active, useResource: (useResource), ...(api.openExamAttempt ? { onOpenAttempt: api.openExamAttempt } : {}), t: t }), _jsxs("div", { className: css.fields, children: [!!selected.value.errorTags.length && _jsx("div", { className: css.metadata, children: selected.value.errorTags.map(tag => _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) }, tag)) }), selected.value.responseEvidence && _jsxs("section", { children: [_jsx("h3", { children: t('firstResponse') }), selected.value.responseEvidence.firstResponseStatus === 'visible' ? _jsx(Text, { text: selected.value.responseEvidence.firstResponse ?? '', t: t }) : _jsx("p", { children: t('responseUnknown') }), selected.value.responseEvidence.correctedResponse && _jsxs(_Fragment, { children: [_jsx("h3", { children: t('correctedResponse') }), _jsx(Text, { text: selected.value.responseEvidence.correctedResponse, t: t })] })] }), ['stem', 'answer', 'reference', 'note'].filter(field => selected.value[field] || field === 'stem' || field === 'answer').map(field => _jsxs("section", { children: [_jsx("h3", { children: t(field) }), _jsx(Text, { text: selected.value[field], t: t })] }, field)), !!selected.record?.points.length && _jsxs("section", { children: [_jsx("h3", { children: t('reviewLocale') === 'zh' ? '知识点' : 'Knowledge points' }), selected.record.points.map(p => _jsx(Button, { size: "sm", variant: "outline", onClick: () => requestKnowledgeSection('graph', { sessionId, pointId: p.id }), children: p.name }, p.id))] }), selected.record?.reviewStatus === 'no-match' ? _jsx("p", { children: t('reviewLocale') === 'zh' ? '已确认暂无对应知识点' : 'Reviewed without a match' })
                                                    : !selected.record?.points.length && !selected.value.links.length && _jsx("p", { children: t('unlinked') }), selected.value.links.map((link, index) => _jsxs("div", { children: [catalogReady && !links.some(l => sameLink(l, link)) && _jsx("p", { children: t('stale') }), _jsx(LinkedPage, { session: sessionId, link: link, useResource: (useResource), active, t })] }, linkItemKey(link, index)))] })] })] }) : batch ? _jsxs(_Fragment, { children: [_jsx("h3", { children: batch.value.title }), _jsx("p", { className: css.notice, children: t('intakeFlow') }), !batch.value.pages.length && _jsx("p", { children: t('emptyIntake') }), !batch.value.closed && _jsxs("div", { className: css.toolbar, children: [!!candidates.length && _jsxs(Button, { disabled: busy, onClick: () => startBatchReview(batch), children: [t('startReview'), " \u00B7 ", candidates.length] }), !batch.value.pages.length ? _jsx(Button, { variant: "outline", disabled: busy || !!candidates.length, onClick: () => confirmAction({ action: 'clean-empty', id: batch.value.id, revision: batch.revision, operationId: crypto.randomUUID() }), children: t('cleanEmpty') }) : _jsx(Button, { variant: candidates.length ? 'outline' : 'primary', disabled: busy || !!candidates.length || hasRunningPage(batch.value), onClick: () => finishBatchDirect(batch), children: t('finishIntakeDirect') }), _jsx(Button, { variant: "outline", disabled: busy || !batch.value.pages.length || hasRunningPage(batch.value) || hasRecognitionEdits(batch.value), onClick: () => void run(async () => { await api.command({ action: 'recognize-paper', id: batch.value.id, pageIds: batch.value.pages.map(page => page.id), revision: batch.revision, operationId: crypto.randomUUID() }); }), children: t('retry') })] }), !!candidates.length && _jsx("p", { children: t('intakeBlocked') }), hasRecognitionEdits(batch.value) && _jsx("p", { className: css.notice, children: t('recognitionEdited') }), _jsx("p", { children: t('paperHint') }), batch.value.pages.map((page, index) => _jsxs("div", { className: css.row, children: [_jsx(SourceDisclosure, { session: sessionId, batch: batch.value, pageId: page.id, index: index, useResource: (useResource), active, t }), _jsxs("p", { role: "status", children: [t(recognitionKeys[page.state]), page.model && _jsxs(_Fragment, { children: [" \u00B7 ", page.model.provider, " / ", page.model.model] }), page.startedAt && _jsxs(_Fragment, { children: [" \u00B7 ", t('started'), " ", _jsx("time", { dateTime: new Date(page.startedAt).toISOString(), children: new Date(page.startedAt).toLocaleTimeString() })] })] }), page.error && _jsx("p", { role: "alert", children: page.error }), _jsxs("div", { className: css.toolbar, children: [page.sessionId ? _jsx(Button, { variant: "outline", onClick: () => void run(() => api.openSession(page.sessionId)), children: t('openSession') }) : page.state !== 'received' && _jsx("span", { children: t('legacySession') }), !batch.value.closed && _jsx(Button, { variant: "outline", onClick: () => create(batch.value, page.id), children: t('manual') })] })] }, page.id)), !!questions.filter(q => q.value.batchId === batch.value.id).length && _jsxs("fieldset", { children: [_jsx("legend", { children: t('selectCandidates') }), questions.filter(q => q.value.batchId === batch.value.id).map(q => _jsxs("div", { className: css.candidate, children: [!q.value.confirmed && _jsx("input", { type: "checkbox", "aria-label": `${t('selectCandidates')} · ${q.value.number || t('noNumber')}`, checked: selectedIds.includes(q.value.id), onChange: e => setSelectedIds(ids => toggleList(ids, q.value.id, e.target.checked)) }), _jsxs(Button, { variant: "outline", onClick: () => { if (q.value.confirmed) {
                                                        setIntakeId(batch.value.id);
                                                        clearEditor();
                                                        setId(q.value.id);
                                                    }
                                                    else
                                                        openCandidateReview(batch.value.id, candidates, q); }, children: [q.value.number || t('noNumber'), " \u00B7 ", q.value.stem.slice(0, 100), " \u00B7 ", t(q.value.confirmed ? 'title' : 'unknown')] })] }, q.key))] }), !!selectedIds.length && _jsxs(Button, { disabled: busy || !candidates.some(q => selectedIds.includes(q.value.id)), onClick: () => { const chosen = candidates.filter(q => selectedIds.includes(q.value.id)); if (chosen[0])
                                        openCandidateReview(batch.value.id, chosen, chosen[0]); }, children: [t('reviewSelected'), " \u00B7 ", selectedIds.length] })] }) : _jsx("p", { children: t('removed') })] }) }), _jsx(Modal, { open: active && !!leaving, title: t('discardPrompt'), closeLabel: t('continueEdit'), onClose: () => setLeaving(undefined), footer: _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { variant: "outline", onClick: () => { clearEditor(); if (leaving === 'close') {
                                setId(undefined);
                                setQueue([]);
                                setIntakeId(undefined);
                            } ; setLeaving(undefined); }, children: t('discard') }), _jsx(Button, { onClick: () => setLeaving(undefined), children: t('continueEdit') })] }) }), _jsx(Modal, { open: active && !!confirm, title: t(confirmBatch ? emptyBatch ? 'cleanEmpty' : 'finish' : 'remove'), closeLabel: t('cancel'), onClose: () => { if (!busy)
                    setConfirm(undefined); }, footer: _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { disabled: busy || !!finishBlocked || (!!confirmBatch && !checkedPhotos), onClick: () => void mutate(), children: t(confirmBatch ? emptyBatch ? 'cleanEmpty' : 'finish' : 'remove') }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => setConfirm(undefined), children: t('cancel') })] }), children: _jsxs("div", { className: `${css.root} study-surface`, children: [_jsx("p", { children: t(confirmBatch ? emptyBatch ? 'cleanEmptyPrompt' : 'finishPrompt' : 'deletePrompt') }), confirmBatch && _jsx("label", { children: _jsxs("span", { children: [_jsx("input", { type: "checkbox", checked: checkedPhotos, onChange: e => setCheckedPhotos(e.target.checked) }), " ", t('checkPhotos')] }) }), finishBlocked && _jsx("p", { role: "alert", children: t('intakeBlocked') }), error && _jsx("p", { role: "alert", children: error })] }) })] });
}
function SourceDisclosure({ session, batch, pageId, index, active, useResource, t }) {
    const [open, setOpen] = useState(false);
    return _jsxs("details", { onToggle: e => setOpen(e.currentTarget.open), children: [_jsxs("summary", { children: [t('original'), " \u00B7 ", index + 1] }), open && _jsx(MistakeSources, { session: session, batch: batch, regions: [{ pageId, x: 0, y: 0, width: 1, height: 1 }], active, useResource, t })] });
}
//# sourceMappingURL=mistakes-view.js.map