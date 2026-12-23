import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { MistakeSuggestions } from "./mistake-suggestions.js";
/** Human confirmation is the only path from recognition candidates to the notebook. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, MarkdownText, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { CHINESE_ERROR_TAGS, ENGLISH_ERROR_TAGS, MATH_ERROR_TAGS } from "../mistakes/schema.js";
import { deriveWeakConcepts, mergeDiagnosisNote } from "../mistakes/diagnosis.js";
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
const PAGE_SIZE = 30;
const linkKey = (link) => JSON.stringify([link.bookId, link.pageId, link.lessonId ?? '', link.conceptId ?? '', link.indexSha256 ?? '', link.contentSha256, link.label]);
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
    const [detailsOpen, setDetailsOpen] = useState(false), [linkOpen, setLinkOpen] = useState(false), [checkedPhotos, setCheckedPhotos] = useState(false);
    const [queue, setQueue] = useState([]), [intakeId, setIntakeId] = useState(undefined);
    const [selectedIds, setSelectedIds] = useState([]);
    const [filter, setFilter] = useState('all'), [tagFilter, setTagFilter] = useState(''), [stageFilter, setStageFilter] = useState('');
    const [group, setGroup] = useState(''), [practiceIds, setPracticeIds] = useState([]);
    const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);
    const [showAllWeak, setShowAllWeak] = useState(false);
    const [diagnosing, setDiagnosing] = useState(false);
    const [batchDiag, setBatchDiag] = useState(undefined);
    const [batchDiagPicked, setBatchDiagPicked] = useState([]);
    const diagAbort = useRef(undefined);
    useEffect(() => () => diagAbort.current?.abort(), []);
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
    const rows = value?.rows ?? [];
    const catalogBooks = catalog.value?.kind === 'catalog' ? catalog.value.books : undefined;
    const links = useMemo(() => catalogBooks ? knowledgeLinks(catalogBooks) : [], [catalogBooks]);
    const linkKeySet = useMemo(() => new Set(links.map(linkKey)), [links]);
    const catalogReady = !!catalogBooks && !catalog.failure;
    const batches = rows.filter(capture), questions = rows.filter(question);
    const batchById = new Map();
    for (const row of batches)
        batchById.set(row.value.id, row.value);
    const selected = id ? questions.find(r => r.value.id === id) : undefined;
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
    function clearEditor() { setEdit(undefined); setSaved(undefined); setError(''); }
    function close() { if (busy)
        return; if (dirty) {
        setLeaving('close');
        return;
    } ; clearEditor(); setId(undefined); setQueue([]); setIntakeId(undefined); }
    function start(q, revision) {
        setId(q.id);
        setEdit({ q: structuredClone(q), revision, original: JSON.stringify(q) });
        setSearch('');
        setSaved(undefined);
        setDetailsOpen(false);
        setLinkOpen(q.links.length > 0);
        setError('');
    }
    function openQuestion(q, revision, editing) { setQueue([]); setIntakeId(undefined); if (editing)
        start(q, revision);
    else {
        clearEditor();
        setId(q.id);
    } }
    function startBatchReview(batchRow) {
        const batchCandidates = sortBatchCandidates(batchRow.value, questions.filter(q => q.value.batchId === batchRow.value.id && !q.value.confirmed));
        if (batchCandidates.length) {
            setIntakeId(batchRow.value.id);
            setQueue(batchCandidates.map(q => q.value.id));
            setSelectedIds([]);
            start(batchCandidates[0].value, batchCandidates[0].revision);
        }
        else {
            clearEditor();
            setIntakeId(batchRow.value.id);
            setQueue([]);
            setId(batchRow.value.id);
            setSelectedIds([]);
        }
    }
    function finishBatchDirect(batchRow) {
        void run(async () => {
            await api.command({ action: 'finish', id: batchRow.value.id, revision: batchRow.revision, operationId: crypto.randomUUID() });
            clearEditor();
            setId(undefined);
            setQueue([]);
            setIntakeId(undefined);
            api.notify?.(t('finished'), true);
        });
    }
    const canQuickCollect = (q) => Boolean(q.stem.trim()
        && q.judgment !== 'unknown'
        && (q.regions.length > 0 || q.examSource)
        && (!catalogReady || q.links.every(link => linkKeySet.has(linkKey(link)))));
    function latestBatchRevision(reply, batchId, fallback) {
        const updated = reply?.rows?.find(row => row.key === `batch/${batchId}`);
        return updated ? updated.revision : fallback;
    }
    function collectBatchAll(batchRow) {
        const batchCandidates = questions.filter(q => q.value.batchId === batchRow.value.id && !q.value.confirmed);
        const ready = batchCandidates.filter(q => canQuickCollect(q.value));
        if (!ready.length)
            return;
        const allCovered = ready.length === batchCandidates.length;
        const canAutoFinish = allCovered && batchRow.value.pages.length > 0 && !batchRow.value.pages.some(page => page.state === 'running');
        void run(async () => {
            let batchRev = batchRow.revision;
            for (const item of ready) {
                const reply = await api.command({ action: 'save', question: { ...item.value, confirmed: true }, revision: item.revision, operationId: crypto.randomUUID() });
                batchRev = latestBatchRevision(reply, batchRow.value.id, batchRev);
            }
            if (canAutoFinish) {
                await api.command({ action: 'finish', id: batchRow.value.id, revision: batchRev, operationId: crypto.randomUUID() });
                api.notify?.(t('autoFinished'), true);
            }
            else {
                api.notify?.(t('saved'), true);
            }
            setSelectedIds(ids => ids.filter(value => !ready.some(item => item.value.id === value)));
        });
    }
    function quickCollectOne(item, batchRow) {
        if (!canQuickCollect(item.value)) {
            setIntakeId(batchRow.value.id);
            start(item.value, item.revision);
            return;
        }
        const remaining = questions.filter(q => q.value.batchId === batchRow.value.id && !q.value.confirmed && q.value.id !== item.value.id);
        const canAutoFinish = !remaining.length && batchRow.value.pages.length > 0 && !batchRow.value.pages.some(page => page.state === 'running');
        void run(async () => {
            const reply = await api.command({ action: 'save', question: { ...item.value, confirmed: true }, revision: item.revision, operationId: crypto.randomUUID() });
            if (canAutoFinish) {
                const batchRev = latestBatchRevision(reply, batchRow.value.id, batchRow.revision);
                await api.command({ action: 'finish', id: batchRow.value.id, revision: batchRev, operationId: crypto.randomUUID() });
                api.notify?.(t('autoFinished'), true);
            }
            else {
                api.notify?.(t('saved'), true);
            }
            setSelectedIds(ids => ids.filter(value => value !== item.value.id));
        });
    }
    function quickDismissOne(item, batchRow) {
        const remaining = questions.filter(q => q.value.batchId === batchRow.value.id && !q.value.confirmed && q.value.id !== item.value.id);
        const hasConfirmed = questions.some(q => q.value.batchId === batchRow.value.id && q.value.confirmed);
        const canAutoFinish = !remaining.length && hasConfirmed && batchRow.value.pages.length > 0 && !batchRow.value.pages.some(page => page.state === 'running');
        void run(async () => {
            const reply = await api.command({ action: 'delete', id: item.value.id, revision: item.revision, operationId: crypto.randomUUID() });
            if (canAutoFinish) {
                const batchRev = latestBatchRevision(reply, batchRow.value.id, batchRow.revision);
                await api.command({ action: 'finish', id: batchRow.value.id, revision: batchRev, operationId: crypto.randomUUID() });
                api.notify?.(t('autoFinished'), true);
            }
            else {
                api.notify?.(t('removed'), true);
            }
            setSelectedIds(ids => ids.filter(value => value !== item.value.id));
        });
    }
    function create(source, pageId) { setIntakeId(source.id); start({ id: crypto.randomUUID(), batchId: source.id, number: '', stem: '', answer: '', reference: '', note: '', judgment: 'unknown', errorTags: [], grading: 'parent', confirmed: false, links: [], regions: [{ pageId, x: 0, y: 0, width: 1, height: 1 }] }, 0); }
    const changed = edit && (selected ? selected.revision !== edit.revision : edit.revision !== 0);
    const update = (next) => edit && setEdit({ ...edit, q: { ...edit.q, ...next } });
    function invalid(message, field) {
        if (field === 'regions' || field === 'note' || field === 'number')
            setDetailsOpen(true);
        setError(message);
        setFocusField(field);
    }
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
        if (!edit.q.regions.length && !edit.q.examSource || edit.q.regions.some(r => r.width <= 0 || r.height <= 0 || r.x < 0 || r.y < 0 || r.x + r.width > 1.001 || r.y + r.height > 1.001)) {
            invalid(t('validationSource'), 'regions');
            return false;
        }
        return true;
    }
    const nextWhileEditing = edit && intakeId ? questions.find(q => queue.includes(q.value.id) && q.value.id !== edit.q.id && !q.value.confirmed && q.value.batchId === intakeId) : undefined;
    function save(confirmed) {
        if (!edit || changed || !validate(confirmed))
            return;
        if (confirmed && catalogReady && edit.q.links.some(link => !linkKeySet.has(linkKey(link)))) {
            setLinkOpen(true);
            setError(t('staleResolve'));
            return;
        }
        const q = { ...edit.q, confirmed: confirmed || edit.q.confirmed };
        if (q.note.length > 8000) {
            invalid(t('validationNote'), 'note');
            return;
        }
        const nextItem = confirmed ? nextWhileEditing : undefined;
        const wasConfirmed = edit.q.confirmed;
        const currentIntake = intakeId;
        const currentBatch = batch;
        const otherUnconfirmed = currentBatch ? questions.filter(item => item.value.batchId === currentBatch.value.id && !item.value.confirmed && item.value.id !== q.id) : [];
        const canAutoFinish = Boolean(confirmed && currentIntake && currentBatch && !currentBatch.value.closed && currentBatch.value.pages.length > 0 && !otherUnconfirmed.length && !currentBatch.value.pages.some(page => page.state === 'running'));
        void run(async () => {
            const reply = await api.command({ action: 'save', question: q, revision: edit.revision, operationId: crypto.randomUUID() });
            setSelectedIds(ids => ids.filter(value => value !== q.id));
            if (nextItem) {
                api.notify?.(t('saved'), true);
                setQueue(items => items.filter(item => item !== q.id));
                start(nextItem.value, nextItem.revision);
            }
            else if (canAutoFinish && currentBatch) {
                const batchRev = latestBatchRevision(reply, currentBatch.value.id, currentBatch.revision);
                await api.command({ action: 'finish', id: currentBatch.value.id, revision: batchRev, operationId: crypto.randomUUID() });
                api.notify?.(t('autoFinished'), true);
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
        const targetId = edit.q.id;
        const targetRevision = edit.revision;
        const nextItem = nextWhileEditing;
        const currentIntake = intakeId;
        void run(async () => {
            await api.command({ action: 'delete', id: targetId, revision: targetRevision, operationId: crypto.randomUUID() });
            setSelectedIds(ids => ids.filter(value => value !== targetId));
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
    function returnIntake() { const target = intakeId ?? batch?.value.id; clearEditor(); setId(target); setQueue([]); }
    const confirmed = [];
    const awaiting = [];
    const subjectCounts = { math: 0, chinese: 0, english: 0, other: 0 };
    for (const q of questions) {
        if (q.value.confirmed) {
            confirmed.push(q);
            const s = batchById.get(q.value.batchId)?.subject;
            if (s)
                subjectCounts[s] += 1;
        }
        else {
            awaiting.push(q);
        }
    }
    const openBatches = batches.filter(b => !b.value.closed);
    const stale = (q) => catalogReady && q.links.some(link => !linkKeySet.has(linkKey(link)));
    const groupKey = (link) => JSON.stringify([link.bookId, link.lessonId, link.conceptId ?? '']);
    const { practiceLinks, practiceLinkKeySet } = useMemo(() => {
        if (!catalogBooks)
            return { practiceLinks: [], practiceLinkKeySet: new Set() };
        const enabledBookIds = new Set(catalogBooks.filter(book => book.book.enabled !== false).map(book => book.book.id));
        const list = links.filter(link => enabledBookIds.has(link.bookId));
        return { practiceLinks: list, practiceLinkKeySet: new Set(list.map(linkKey)) };
    }, [catalogBooks, links]);
    const linkedLessonKeys = new Set();
    const linkedConceptKeys = new Set();
    for (const row of confirmed) {
        if (subject && batchById.get(row.value.batchId)?.subject !== subject)
            continue;
        for (const link of row.value.links) {
            if (!link.lessonId || !practiceLinkKeySet.has(linkKey(link)))
                continue;
            linkedLessonKeys.add(`${link.bookId}\0${link.lessonId}`);
            if (link.conceptId)
                linkedConceptKeys.add(`${link.bookId}\0${link.lessonId}\0${link.conceptId}`);
        }
    }
    const groupMap = new Map();
    for (const link of practiceLinks) {
        if (!link.lessonId)
            continue;
        const matched = link.conceptId
            ? linkedConceptKeys.has(`${link.bookId}\0${link.lessonId}\0${link.conceptId}`)
            : linkedLessonKeys.has(`${link.bookId}\0${link.lessonId}`);
        if (matched)
            groupMap.set(groupKey(link), link);
    }
    const groups = [...groupMap.entries()];
    const groupLink = groups.find(([key]) => key === group)?.[1];
    const availableTags = subject === 'math' ? MATH_ERROR_TAGS : subject === 'chinese' ? CHINESE_ERROR_TAGS : subject === 'english' ? ENGLISH_ERROR_TAGS : [];
    const weakReport = useMemo(() => catalogReady && catalogBooks
        ? deriveWeakConcepts({ questions: confirmed, batchById, books: catalogBooks, subject, mistakeStates })
        : { concepts: [], attributedMistakeCount: 0, unattributedMistakeIds: [] }, [catalogReady, catalogBooks, confirmed, batchById, subject, mistakeStates]);
    const questionById = new Map(questions.map(row => [row.value.id, row]));
    function startBatchDiagnosis() {
        if (!api.diagnoseBatch || diagnosing || busy)
            return;
        const targetIds = weakReport.unattributedMistakeIds.slice(0, 20);
        if (!targetIds.length)
            return;
        diagAbort.current?.abort();
        const controller = new AbortController();
        diagAbort.current = controller;
        setDiagnosing(true);
        setError('');
        void api.diagnoseBatch(targetIds, controller.signal)
            .then(items => {
            if (controller.signal.aborted)
                return;
            if (!items.length) {
                setBatchDiag(undefined);
                setBatchDiagPicked([]);
                api.notify?.(t('batchDiagnosisEmpty'), false);
            }
            else {
                setBatchDiag(items);
                setBatchDiagPicked(items.map(item => item.mistakeId));
            }
        })
            .catch(reason => {
            if (controller.signal.aborted)
                return;
            const msg = reason instanceof Error ? reason.message : t('failed');
            setError(msg);
            api.notify?.(msg, false);
        })
            .finally(() => { if (diagAbort.current === controller)
            setDiagnosing(false); });
    }
    function applyBatchDiagnosis() {
        if (!batchDiag?.length)
            return;
        const chosen = batchDiag.filter(item => batchDiagPicked.includes(item.mistakeId));
        if (!chosen.length)
            return;
        void run(async () => {
            let applied = 0;
            for (const item of chosen) {
                const current = questionById.get(item.mistakeId);
                if (!current)
                    continue;
                const mergedLinks = [...current.value.links];
                const seenLinks = new Set(mergedLinks.map(linkKey));
                for (const link of item.links) {
                    const k = linkKey(link);
                    if (!seenLinks.has(k) && mergedLinks.length < 20) {
                        seenLinks.add(k);
                        mergedLinks.push(link);
                    }
                }
                const mergedTags = [...new Set([...current.value.errorTags, ...item.errorTags])].slice(0, 5);
                const mergedNote = item.diagnosis ? mergeDiagnosisNote(current.value.note, item.diagnosis) : current.value.note;
                await api.command({
                    action: 'save',
                    revision: current.revision,
                    operationId: crypto.randomUUID(),
                    question: { ...current.value, links: mergedLinks, errorTags: mergedTags, note: mergedNote },
                });
                applied += 1;
            }
            setBatchDiag(undefined);
            setBatchDiagPicked([]);
            api.notify?.(t('batchDiagnosisApplied').replace('{n}', String(applied)), true);
        });
    }
    const normalizedQuery = query.toLocaleLowerCase();
    const filtered = confirmed.filter(r => {
        if (groupLink && !r.value.links.some(link => link.bookId === groupLink.bookId && link.lessonId === groupLink.lessonId && (!groupLink.conceptId || link.conceptId === groupLink.conceptId) && practiceLinkKeySet.has(linkKey(link))))
            return false;
        if (filter === 'unlinked' && r.value.links.length)
            return false;
        if (filter === 'partial' && r.value.judgment !== 'partial')
            return false;
        if (filter === 'staleFilter' && !stale(r.value))
            return false;
        if (tagFilter && !r.value.errorTags.includes(tagFilter))
            return false;
        if (stageFilter && mistakeStage(mistakeStates?.[r.value.id]) !== stageFilter)
            return false;
        if (bookId && !r.value.links.some(l => l.bookId === bookId && (!pageIds?.length || pageIds.includes(l.pageId))))
            return false;
        const sourceBatch = batchById.get(r.value.batchId);
        if (subject && sourceBatch?.subject !== subject)
            return false;
        if (normalizedQuery && !(r.value.stem + r.value.answer + (sourceBatch?.title ?? '')).toLocaleLowerCase().includes(normalizedQuery))
            return false;
        return true;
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
    useEffect(() => { setVisibleCount(PAGE_SIZE); }, [subject, query, filter, tagFilter, stageFilter, group, bookId]);
    const visibleQuestions = filtered.slice(0, visibleCount);
    const pending = openBatches.filter(b => (!subject || b.value.subject === subject) && b.value.title.toLocaleLowerCase().includes(normalizedQuery));
    const candidates = questions.filter(q => q.value.batchId === batch?.value.id && !q.value.confirmed && (!saved?.confirmed || q.value.id !== saved.id));
    const next = questions.find(q => queue.includes(q.value.id) && q.value.id !== saved?.id && !q.value.confirmed && q.value.batchId === intakeId);
    function selectSubject(value) { setSubject(value); setQuery(''); setFilter('all'); setTagFilter(''); setStageFilter(''); setGroup(''); setPracticeIds([]); setVisibleCount(PAGE_SIZE); setMode('notebook'); }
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
    const visibleOpenBatches = openBatches.filter(b => !subject || b.value.subject === subject);
    const canDirectFinishSaved = Boolean(saved?.confirmed && intakeId && batch && !batch.value.closed && batch.value.pages.length > 0 && !candidates.length && !batch.value.pages.some(page => page.state === 'running'));
    const queueIndex = edit && queue.length > 1 ? queue.indexOf(edit.q.id) + 1 : 0;
    const dialogFooter = saved ? _jsxs("div", { className: css.toolbar, children: [intakeId && (next ? _jsx(Button, { disabled: busy, onClick: () => start(next.value, next.revision), children: t('reviewNext') }) : canDirectFinishSaved && batch ? _jsx(Button, { disabled: busy, onClick: () => finishBatchDirect(batch), children: t('finishIntakeDirect') }) : _jsx(Button, { onClick: returnIntake, children: t(candidates.length ? 'returnIntake' : 'finishNow') })), _jsx(Button, { variant: "outline", onClick: close, children: t('returnNotebook') }), intakeId && _jsx(Button, { variant: "outline", onClick: returnIntake, children: t('manageBatch') })] }) : edit ? _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { variant: "outline", disabled: busy, onClick: () => { if (dirty)
                    setLeaving('cancel');
                else
                    setEdit(undefined); }, children: t('cancel') }), !edit.q.confirmed && edit.revision > 0 && _jsx(Button, { variant: "ghost", disabled: busy || !!changed, onClick: dismissCandidate, children: t('notMistakeDelete') }), !edit.q.confirmed && _jsx(Button, { variant: "outline", disabled: busy || !!changed, onClick: () => save(false), children: t('draft') }), _jsx("span", { className: css.footerSpacer }), _jsx(Button, { disabled: busy || !!changed, onClick: () => save(true), children: edit.q.confirmed ? t('save') : nextWhileEditing ? `${t('confirmAndNext')}${queueIndex > 0 ? ` (${queueIndex}/${queue.length})` : ''}` : t('confirmAndFinish') })] }) : undefined;
    return _jsxs("section", { className: css.root, "aria-label": t(bookId ? 'related' : 'shelf'), children: [_jsxs("div", { className: css.shelfHeader, children: [_jsxs("div", { children: [_jsx("h2", { children: t(bookId ? 'related' : 'subjectNotebook') }), !bookId && _jsx("p", { className: css.notice, children: t('shelfHint') })] }), _jsxs("span", { children: [t('allScope'), " \u00B7 ", value ? confirmed.length : '—', " ", t('collected')] }), _jsx(Button, { variant: "outline", size: "sm", disabled: busy, onClick: retry, children: t('refresh') })] }), resource.failure && _jsxs("div", { className: css.readNotice, role: "alert", children: [resource.failure.message || t('readFailed'), " ", _jsx(Button, { variant: "outline", size: "sm", onClick: retry, children: t('refresh') })] }), !value ? !resource.failure && _jsx("div", { role: "status", "aria-label": t('loading'), children: [0, 1, 2, 3].map(n => _jsx("div", { className: css.skeleton }, n)) }) : _jsxs(_Fragment, { children: [!bookId && !!visibleOpenBatches.length && _jsx("section", { className: css.inlineReviewSection, "aria-label": t('pendingSection'), children: visibleOpenBatches.map(row => {
                            const batchCandidates = sortBatchCandidates(row.value, questions.filter(q => q.value.batchId === row.value.id && !q.value.confirmed));
                            const readyCount = batchCandidates.filter(q => canQuickCollect(q.value)).length;
                            const hasRunning = row.value.pages.some(page => page.state === 'running');
                            const isEmpty = !row.value.pages.length && !questions.some(q => q.value.batchId === row.value.id);
                            const batchModel = row.value.pages.find(page => page.model)?.model;
                            return _jsxs("article", { className: css.inlineBatchCard, children: [_jsxs("div", { className: css.inlineBatchHead, children: [_jsxs("div", { className: css.inlineBatchTitle, children: [_jsxs("h3", { children: [t('pendingSection'), " \u00B7 ", row.value.title] }), _jsxs("span", { className: css.notice, children: [t(row.value.subject), " \u00B7 ", row.value.pages.length, " ", t('photo'), " \u00B7 ", batchCandidates.length, " ", t('awaiting'), batchModel ? ` · ${batchModel.provider} / ${batchModel.model}` : ''] })] }), _jsxs("div", { className: css.toolbar, children: [readyCount > 0 && _jsxs(Button, { size: "sm", disabled: busy, onClick: () => collectBatchAll(row), children: [t('collectAll'), " \u00B7 ", readyCount] }), !batchCandidates.length && !hasRunning && row.value.pages.length > 0 && _jsx(Button, { size: "sm", disabled: busy, onClick: () => finishBatchDirect(row), children: t('finishIntakeDirect') }), isEmpty && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => confirmAction({ action: 'clean-empty', id: row.value.id, revision: row.revision, operationId: crypto.randomUUID() }), children: t('cleanEmpty') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => { clearEditor(); setIntakeId(row.value.id); setQueue([]); setId(row.value.id); setSelectedIds([]); }, children: t('manageBatch') })] })] }), !!batchCandidates.length && _jsx("div", { className: css.inlineCandidateList, children: batchCandidates.map(qRow => {
                                            const ok = canQuickCollect(qRow.value);
                                            const judgmentTone = qRow.value.judgment === 'wrong' ? 'error' : qRow.value.judgment === 'partial' ? 'warn' : undefined;
                                            return _jsxs("div", { className: css.inlineCandidateRow, children: [_jsx("button", { className: css.previewButton, "aria-label": `${t('edit')} · ${qRow.value.number || t('noNumber')}`, onClick: () => { setIntakeId(row.value.id); setQueue(batchCandidates.map(c => c.value.id)); start(qRow.value, qRow.revision); }, children: _jsx(MistakePreview, { active, t, session: sessionId, batch: row.value, q: qRow.value, useResource: (useResource) }) }), _jsxs("div", { className: css.questionBody, children: [_jsx("div", { className: css.stemExcerpt, children: _jsx(Text, { text: qRow.value.stem.slice(0, 300), t: t }) }), qRow.value.answer && _jsxs("div", { className: css.inlineAnswer, children: [t('answer'), " \u00B7 ", qRow.value.answer.slice(0, 140)] }), qRow.value.note && _jsx("div", { className: css.inlineAnswer, children: qRow.value.note.slice(0, 160) }), _jsxs("div", { className: css.metadata, children: [qRow.value.number && _jsx("span", { children: qRow.value.number }), _jsx("span", { "data-tone": judgmentTone, children: t(qRow.value.judgment) }), qRow.value.links.filter(l => l.conceptId).map((link, idx) => _jsx("span", { "data-tone": "info", children: link.label.split(' · ').at(-1) }, `${link.conceptId}:${idx}`)), qRow.value.errorTags.map(tag => _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) }, tag)), !ok && _jsx("span", { "data-tone": "warn", children: t('needsFixHint') })] })] }), _jsxs("div", { className: css.rowActions, children: [_jsx(Button, { size: "sm", disabled: busy, onClick: () => quickCollectOne(qRow, row), children: t(ok ? 'collectOne' : 'edit') }), ok && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { setIntakeId(row.value.id); setQueue(batchCandidates.map(c => c.value.id)); start(qRow.value, qRow.revision); }, children: t('edit') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => quickDismissOne(qRow, row), children: t('dismissShort') })] })] }, qRow.key);
                                        }) })] }, row.key);
                        }) }), _jsxs("div", { className: !bookId ? css.workspace : undefined, children: [!bookId && _jsxs("nav", { className: css.subjects, "aria-label": t('subjectNotebook'), children: [_jsxs("button", { "aria-current": !subject, onClick: () => selectSubject(), children: [_jsx("span", { children: t('allQuestions') }), _jsx("span", { className: css.subjectCount, children: confirmed.length })] }), notebooks.filter(s => s !== 'other' || batches.some(b => b.value.subject === s)).map(s => {
                                        const count = subjectCounts[s];
                                        return _jsxs("button", { "aria-current": subject === s, "aria-label": `${t(`${s}Notebook`)} ${count} ${t('collected')}`, onClick: () => selectSubject(s), children: [_jsx("span", { className: css.subjectBook, "data-subject": s, "aria-hidden": "true" }), _jsx("span", { children: t(s) }), _jsx("span", { className: css.subjectCount, children: count })] }, s);
                                    })] }), _jsxs("div", { className: css.panel, children: [!bookId && mode === 'notebook' && catalogReady && confirmed.length > 0 && (weakReport.concepts.length > 0 || (weakReport.unattributedMistakeIds.length > 0 && !!api.diagnoseBatch)) && _jsxs("section", { className: css.weakCard, "aria-label": t('weakConceptsTitle'), children: [_jsxs("div", { className: css.panelHead, children: [_jsxs("div", { children: [_jsx("h3", { children: t('weakConceptsTitle') }), _jsxs("span", { className: css.notice, children: [weakReport.concepts.length > 0 ? t('weakConceptsSummary').replace('{n}', String(weakReport.concepts.length)) : t('weakConceptsEmpty'), weakReport.unattributedMistakeIds.length > 0 ? ` · ${t('weakUnattributed').replace('{n}', String(weakReport.unattributedMistakeIds.length))}` : ''] })] }), api.diagnoseBatch && weakReport.unattributedMistakeIds.length > 0 && _jsx("div", { className: css.toolbar, children: diagnosing
                                                            ? _jsx(Button, { size: "sm", variant: "outline", onClick: () => { diagAbort.current?.abort(); setDiagnosing(false); }, children: t('cancel') })
                                                            : _jsxs(Button, { size: "sm", variant: weakReport.concepts.length ? 'outline' : 'primary', disabled: busy, onClick: startBatchDiagnosis, children: [t('diagnoseBatch'), " \u00B7 ", Math.min(20, weakReport.unattributedMistakeIds.length)] }) })] }), diagnosing && _jsx("p", { className: css.notice, role: "status", children: t('diagnosingBatch') }), batchDiag && batchDiag.length > 0 && _jsxs("div", { className: css.diagReviewBox, children: [_jsxs("div", { className: css.panelHead, children: [_jsx("strong", { children: t('diagnoseBatchTitle') }), _jsxs("div", { className: css.toolbar, children: [_jsxs(Button, { size: "sm", disabled: busy || !batchDiagPicked.length, onClick: applyBatchDiagnosis, children: [t('applyBatchDiagnosis'), " \u00B7 ", batchDiagPicked.length] }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => { setBatchDiag(undefined); setBatchDiagPicked([]); }, children: t('cancel') })] })] }), batchDiag.map(item => {
                                                        const q = questionById.get(item.mistakeId)?.value;
                                                        const checked = batchDiagPicked.includes(item.mistakeId);
                                                        return _jsxs("label", { className: css.diagReviewRow, children: [_jsx("input", { type: "checkbox", checked: checked, disabled: busy, onChange: e => setBatchDiagPicked(ids => e.target.checked ? [...new Set([...ids, item.mistakeId])] : ids.filter(v => v !== item.mistakeId)) }), _jsxs("div", { className: css.weakInfo, children: [_jsx("strong", { children: q ? `${q.number ? `${q.number} · ` : ''}${q.stem.slice(0, 72)}` : item.mistakeId }), item.diagnosis && _jsx("span", { className: css.notice, children: item.diagnosis }), _jsxs("div", { className: css.metadata, children: [item.links.map((link, idx) => _jsx("span", { "data-tone": "info", children: link.label.split(' · ').at(-1) }, `${link.conceptId ?? link.pageId}:${idx}`)), item.errorTags.map(tag => _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) }, tag))] })] })] }, item.mistakeId);
                                                    })] }), weakReport.concepts.length > 0 && _jsxs("div", { className: css.weakList, children: [(showAllWeak ? weakReport.concepts : weakReport.concepts.slice(0, 5)).map(item => {
                                                        const activeGroup = group === item.groupKey;
                                                        return _jsxs("div", { className: css.weakRow, "data-active": activeGroup ? 'true' : undefined, children: [_jsxs("div", { className: css.weakInfo, children: [_jsxs("div", { className: css.weakTitleRow, children: [_jsx("strong", { children: item.conceptName }), _jsxs("span", { className: css.notice, children: [item.bookTitle, item.lessonTitle ? ` · ${item.lessonTitle}` : ''] })] }), _jsxs("div", { className: css.metadata, children: [_jsxs("span", { "data-tone": item.unconsolidatedCount > 0 ? 'error' : 'success', children: [item.mistakeCount, " ", t('questionsUnit')] }), mistakeStates !== undefined && item.unconsolidatedCount > 0 && _jsx("span", { "data-tone": "warn", children: t('weakUnconsolidated').replace('{n}', String(item.unconsolidatedCount)) }), item.topErrorTags.map(entry => _jsxs("span", { children: [t(ERROR_TAG_KEYS[entry.tag]), " \u00B7 ", entry.count] }, entry.tag)), item.prerequisites.length > 0 && _jsxs("span", { "data-tone": "info", children: [t('weakPrereqPrefix'), " \u00B7 ", item.prerequisites.map(p => p.name).join(' / ')] })] }), item.sampleDiagnosis && _jsx("span", { className: css.notice, children: item.sampleDiagnosis })] }), _jsxs("div", { className: css.toolbar, children: [_jsx(Button, { size: "sm", variant: activeGroup ? 'primary' : 'outline', onClick: () => { setGroup(activeGroup ? '' : item.groupKey); setPracticeIds([]); }, children: t(activeGroup ? 'weakClearConcept' : 'weakFilterConcept') }), api.practiceGroup && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(async () => {
                                                                                const selection = {
                                                                                    kind: 'mistakes',
                                                                                    group: { bookId: item.bookId, lessonId: item.lessonId, conceptId: item.conceptId },
                                                                                    questions: item.mistakes.slice(0, 5),
                                                                                };
                                                                                await api.practiceGroup(selection, crypto.randomUUID());
                                                                            }), children: t('weakPracticeConcept') }), (item.subject === 'math' || item.subject === 'english') && api.createMistakeExam && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void run(async () => {
                                                                                await api.createMistakeExam({
                                                                                    requestId: crypto.randomUUID(),
                                                                                    paperId: crypto.randomUUID(),
                                                                                    title: `${item.conceptName} · ${t('weakExamConcept')}`,
                                                                                    mode: 'redo',
                                                                                    firstMode: 'paper',
                                                                                    rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
                                                                                    mistakeIds: item.mistakes.slice(0, 20).map(m => m.mistakeId),
                                                                                    pointsPerQuestion: 10,
                                                                                });
                                                                                api.notify?.(t('mathExamCreated'), true);
                                                                            }), children: t('weakExamConcept') })] })] }, item.key);
                                                    }), weakReport.concepts.length > 5 && _jsx("div", { className: css.toolbar, children: _jsx(Button, { size: "sm", variant: "ghost", onClick: () => setShowAllWeak(v => !v), children: showAllWeak ? t('close') : `${t('showAll')} · ${weakReport.concepts.length}` }) })] })] }), _jsxs("div", { className: css.filterCard, children: [_jsxs("div", { className: css.panelHead, children: [_jsx("h3", { children: t(mode === 'pending' ? 'pendingIntake' : subject ? `${subject}Notebook` : 'allQuestions') }), _jsx("span", { className: css.notice, children: mode === 'notebook' ? `${filtered.length} ${t('matches')}` : `${pending.length} ${t('batchesUnit')}` })] }), _jsxs("div", { className: css.searchRow, children: [_jsx("input", { "aria-label": t('search'), placeholder: t('search'), value: query, onChange: e => setQuery(e.target.value) }), mode === 'notebook' && api.practiceGroup && _jsxs("label", { className: css.groupSelect, children: [_jsx("span", { children: t('practiceGroup') }), _jsxs("select", { "aria-label": t('practiceGroup'), value: groupLink ? group : '', disabled: busy || !catalogReady, onChange: event => { setGroup(event.target.value); setPracticeIds([]); }, children: [_jsx("option", { value: "", children: t('allQuestions') }), groups.map(([key, link]) => _jsx("option", { value: key, children: link.label }, key))] })] })] }), mode === 'notebook' && _jsxs("div", { className: css.toolbar, children: [['all', 'unlinked', 'partial', 'staleFilter'].map(key => _jsx(Button, { size: "sm", variant: filter === key ? 'primary' : 'outline', disabled: key === 'staleFilter' && !catalogReady, onClick: () => setFilter(key), children: t(key === 'all' ? 'allQuestions' : key) }, key)), availableTags.length > 0 && _jsxs("select", { "aria-label": t('errorTagFilter'), value: tagFilter, onChange: e => { setTagFilter(e.target.value); setPracticeIds([]); }, children: [_jsx("option", { value: "", children: t('allTags') }), availableTags.map(tag => _jsx("option", { value: tag, children: t(ERROR_TAG_KEYS[tag]) }, tag))] }), mistakeStates !== undefined && _jsxs("select", { "aria-label": t('stageFilter'), value: stageFilter, onChange: e => { setStageFilter(e.target.value); setPracticeIds([]); }, children: [_jsx("option", { value: "", children: t('stageAll') }), ['redo', 'correct', 'check', 'consolidated'].map(stage => _jsx("option", { value: stage, children: t(STAGE_LABELS[stage]) }, stage))] }), groupLink && api.practiceGroup && _jsx(Button, { size: "sm", disabled: busy || !practiceIds.some(id => filtered.some(row => row.value.id === id)), onClick: () => void run(async () => {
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
                                                            }), children: t(examMode === 'redo' ? 'mathExamRedo' : 'mathExamVariant') }, examMode)) })] })] }), mode === 'pending' ? pending.length ? pending.map(row => {
                                        const batchCandidates = questions.filter(q => q.value.batchId === row.value.id && !q.value.confirmed);
                                        const hasRunning = row.value.pages.some(page => page.state === 'running');
                                        const isEmpty = !row.value.pages.length && !questions.some(q => q.value.batchId === row.value.id);
                                        return _jsxs("article", { className: css.row, children: [_jsx("h3", { children: row.value.title }), _jsxs("span", { children: [row.value.pages.length, " ", t('photo'), " \u00B7 ", batchCandidates.length, " ", t('awaiting')] }), _jsxs("div", { className: css.toolbar, children: [batchCandidates.length > 0 && _jsxs(Button, { onClick: () => startBatchReview(row), children: [t('startReview'), " \u00B7 ", batchCandidates.length] }), !batchCandidates.length && !hasRunning && row.value.pages.length > 0 && _jsx(Button, { disabled: busy, onClick: () => finishBatchDirect(row), children: t('finishIntakeDirect') }), _jsx(Button, { variant: "outline", onClick: () => { clearEditor(); setIntakeId(row.value.id); setQueue([]); setId(row.value.id); setSelectedIds([]); }, children: t('manageBatch') }), isEmpty && _jsx(Button, { variant: "outline", onClick: () => confirmAction({ action: 'clean-empty', id: row.value.id, revision: row.revision, operationId: crypto.randomUUID() }), children: t('cleanEmpty') })] })] }, row.key);
                                    }) : _jsx("p", { children: t('noPending') }) : filtered.length ? _jsxs("div", { className: css.questionList, children: [visibleQuestions.map(row => {
                                                const source = batchById.get(row.value.batchId);
                                                const stage = mistakeStates !== undefined ? mistakeStage(mistakeStates[row.value.id]) : undefined;
                                                const judgmentTone = row.value.judgment === 'wrong' ? 'error' : row.value.judgment === 'partial' ? 'warn' : undefined;
                                                const stageTone = stage === 'consolidated' ? 'success' : stage === 'check' ? 'info' : undefined;
                                                return _jsxs("article", { className: css.questionRow, children: [_jsx("button", { className: css.previewButton, "aria-label": `${t('viewQuestion')} · ${row.value.number || t('noNumber')}`, onClick: () => openQuestion(row.value, row.revision, false), children: source && _jsx(MistakePreview, { active, t, session: sessionId, batch: source, q: row.value, useResource: (useResource) }) }), _jsxs("div", { className: css.questionBody, children: [(groupLink || ((subject === 'math' || subject === 'english') && api.createMistakeExam)) && _jsxs("label", { className: css.practiceChoice, children: [_jsx("input", { type: "checkbox", checked: practiceIds.includes(row.value.id), disabled: busy || (!practiceIds.includes(row.value.id) && practiceIds.length >= (groupLink ? 5 : 20)), onChange: event => setPracticeIds(ids => event.target.checked ? [...ids, row.value.id] : ids.filter(id => id !== row.value.id)) }), t(groupLink ? 'selectPractice' : 'mathExamSelect')] }), _jsx("div", { className: css.stemExcerpt, children: _jsx(Text, { text: row.value.stem.slice(0, 500), t: t }) }), _jsxs("small", { children: [source?.title, " \u00B7 ", row.value.number || t('noNumber'), row.value.regions.length > 1 && ` · ${row.value.regions.length} ${t('sourceRegion')}`] }), _jsxs("div", { className: css.metadata, children: [_jsx("span", { "data-tone": judgmentTone, children: t(row.value.judgment) }), stage && _jsx("span", { "data-tone": stageTone, children: t(STAGE_LABELS[stage]) }), _jsx("span", { children: t(!row.value.links.length ? 'unlinked' : !catalogReady ? 'catalogUnknown' : stale(row.value) ? 'stale' : 'linkedCount') }), row.value.errorTags.map(tag => _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) }, tag))] })] }), _jsxs("div", { className: css.rowActions, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: () => openQuestion(row.value, row.revision, false), children: t('viewQuestion') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openQuestion(row.value, row.revision, true), children: t('edit') })] })] }, row.key);
                                            }), filtered.length > visibleCount && _jsxs("div", { className: css.toolbar, children: [_jsxs(Button, { variant: "outline", size: "sm", onClick: () => setVisibleCount(count => count + PAGE_SIZE), children: [t('showMore'), " \u00B7 ", visibleCount, "/", filtered.length] }), _jsx(Button, { variant: "ghost", size: "sm", onClick: () => setVisibleCount(filtered.length), children: t('showAll') })] })] }) : _jsxs("div", { className: css.empty, children: [_jsx("p", { children: t(query || filter !== 'all' || tagFilter || stageFilter ? 'noMatches' : 'empty') }), (query || filter !== 'all' || tagFilter || stageFilter) && _jsx(Button, { variant: "outline", onClick: () => { setQuery(''); setFilter('all'); setTagFilter(''); setStageFilter(''); }, children: t('clearFilters') })] })] })] })] }), _jsx(Modal, { open: active && !!id, title: t(saved ? 'saved' : edit ? 'edit' : selected ? 'viewQuestion' : 'pendingIntake'), closeLabel: t('close'), onClose: close, className: css.dialog, contentClassName: css.dialogContent, footer: dialogFooter, children: _jsxs("div", { className: css.root, ref: form, children: [error && _jsx("p", { role: "alert", children: error }), saved ? _jsxs("div", { className: css.success, role: "status", children: [_jsx("h3", { children: canDirectFinishSaved ? t('intakeAllReviewed') : saved.confirmed ? `${t('collectedInto')} ${t(`${batch?.value.subject ?? subject ?? 'other'}Notebook`)}` : t('savedDraft') }), _jsx("p", { children: t(saved.confirmed ? 'savedHint' : 'draftOutside') }), intakeId && _jsx("p", { children: t(candidates.length ? 'intakeBlocked' : 'intakeComplete') })] }) : edit ? _jsxs(_Fragment, { children: [batch && _jsxs("div", { className: css.reviewHeader, children: [_jsxs("strong", { children: [batch.value.title, edit.q.number ? ` · ${edit.q.number}` : ''] }), queueIndex > 0 && _jsxs("span", { className: css.reviewProgress, children: [queueIndex, " / ", queue.length] })] }), changed && _jsxs("div", { role: "alert", children: [_jsx("p", { children: t('changed') }), selected && _jsxs("details", { open: true, children: [_jsx("summary", { children: t('useCurrent') }), ['stem', 'answer', 'reference', 'note'].map(field => _jsxs("section", { children: [_jsx("h3", { children: t(field) }), _jsx(Text, { text: selected.value[field], t: t })] }, field))] }), _jsx(Button, { variant: "outline", onClick: () => setEdit(undefined), children: t('useCurrent') }), selected && _jsx(Button, { variant: "outline", onClick: () => setEdit({ ...edit, revision: selected.revision }), children: t('useDraft') })] }), _jsxs("div", { className: css.compare, children: [edit.q.examSource ? _jsxs("div", { className: css.notice, children: [t('examQuestionSource'), " \u00B7 ", edit.q.examSource.paperId, " \u00B7 ", t('number'), " ", edit.q.number, _jsx(Button, { size: "sm", variant: "ghost", onClick: () => api.openExamAttempt?.(edit.q.examSource.attemptId), children: t('openSourceAttempt') }), _jsx(MistakeSources, { session: sessionId, batch: batch?.value ?? { id: edit.q.batchId, title: edit.q.examSource.paperId, subject: 'other', date: '', closed: true, pages: [] }, regions: edit.q.regions, examSource: edit.q.examSource, useResource: (useResource), active, t }, edit.q.id)] }) : batch && _jsx(MistakeSources, { session: sessionId, batch: batch.value, regions: edit.q.regions, onRegion: (index, region) => update({ regions: edit.q.regions.map((r, n) => n === index ? region : r) }), useResource: (useResource), active, t }, edit.q.id), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('stem'), _jsx("textarea", { "data-field": "stem", rows: 4, maxLength: 8000, value: edit.q.stem, onChange: e => update({ stem: e.target.value }) })] }), _jsxs("label", { children: [t('answer'), _jsx("textarea", { "data-field": "answer", rows: 2, maxLength: 8000, value: edit.q.answer, onChange: e => update({ answer: e.target.value }) })] }), _jsx("div", { className: css.compactRow, children: _jsxs("label", { children: [t('judgment'), _jsx("select", { "data-field": "judgment", value: edit.q.judgment, onChange: e => update({ judgment: e.target.value }), children: ['unknown', 'wrong', 'partial'].map(k => _jsx("option", { value: k, children: t(k) }, k)) })] }) }), (batch?.value.subject === 'math' || batch?.value.subject === 'chinese' || batch?.value.subject === 'english') && _jsxs("fieldset", { children: [_jsx("legend", { children: t('errorTags') }), _jsx("div", { className: css.tagGrid, children: (batch.value.subject === 'math' ? MATH_ERROR_TAGS : batch.value.subject === 'chinese' ? CHINESE_ERROR_TAGS : ENGLISH_ERROR_TAGS).map((tag) => _jsxs("label", { className: css.tagChip, children: [_jsx("input", { type: "checkbox", checked: edit.q.errorTags.includes(tag), disabled: !edit.q.errorTags.includes(tag) && edit.q.errorTags.length >= 5, onChange: e => update({ errorTags: e.target.checked ? [...edit.q.errorTags, tag] : edit.q.errorTags.filter(item => item !== tag) }) }), _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) })] }, tag)) })] }), _jsxs("details", { className: css.collapseSection, open: linkOpen, onToggle: e => setLinkOpen(e.currentTarget.open), children: [_jsxs("summary", { children: [_jsx("span", { children: t('optionalLink') }), _jsx("span", { className: css.notice, children: edit.q.links.length ? `${t('linkedSummary')} · ${edit.q.links.length}` : t('unlinked') })] }), _jsxs("div", { className: css.collapseBody, children: [api.suggest && catalogReady && _jsx(MistakeSuggestions, { question: edit.q, revision: edit.revision, suggest: api.suggest, choose: link => update({ links: [...edit.q.links, link] }), preview: link => _jsx(LinkedPage, { session: sessionId, link: link, useResource: (useResource), active, t }), t: t }, JSON.stringify([edit.q.id, edit.q.stem, edit.revision])), !catalogReady && _jsx("p", { role: "status", children: t(catalog.failure ? 'linkUnavailable' : 'loading') }), edit.q.links.map((link, index) => _jsxs("div", { children: [_jsxs("span", { children: [link.label, " ", catalogReady && !linkKeySet.has(linkKey(link)) && t('stale')] }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => update({ links: edit.q.links.filter((_, n) => n !== index) }), children: t('remove') })] }, `${link.bookId}:${link.pageId}:${link.lessonId}:${link.conceptId ?? ''}:${index}`)), _jsxs("label", { children: [t('linkSearch'), _jsx("input", { value: search, onChange: e => setSearch(e.target.value) })] }), (search ? subjectLinks.filter(link => link.label.toLocaleLowerCase().includes(search.toLocaleLowerCase())) : subjectLinks).slice(0, 30).map((link, index) => _jsxs("div", { className: css.linkChoice, children: [_jsx(LinkedPage, { session: sessionId, link: link, useResource: (useResource), active, t }), _jsx(Button, { variant: "outline", size: "sm", disabled: !catalogReady || edit.q.links.some(l => sameLink(l, link)) || edit.q.links.length >= 20, onClick: () => update({ links: [...edit.q.links, link] }), children: t('link') })] }, `${link.bookId}:${link.pageId}:${link.lessonId}:${link.conceptId ?? ''}:${index}`))] })] }), _jsxs("details", { className: css.collapseSection, open: detailsOpen, onToggle: e => setDetailsOpen(e.currentTarget.open), children: [_jsx("summary", { children: _jsx("span", { children: t('moreDetails') }) }), _jsxs("div", { className: css.collapseBody, children: [_jsxs("div", { className: css.compactRow, children: [_jsxs("label", { children: [t('number'), _jsx("input", { "data-field": "number", maxLength: 40, value: edit.q.number, onChange: e => update({ number: e.target.value }) })] }), _jsxs("label", { children: [t('reviewer'), _jsx("select", { value: edit.q.grading, onChange: e => update({ grading: e.target.value }), children: ['teacher', 'parent', 'self'].map(k => _jsx("option", { value: k, children: t(k) }, k)) })] })] }), _jsxs("label", { children: [t('reference'), _jsx("textarea", { "data-field": "reference", rows: 2, maxLength: 8000, value: edit.q.reference, onChange: e => update({ reference: e.target.value }) })] }), _jsxs("label", { children: [t('note'), _jsx("textarea", { "data-field": "note", rows: 2, maxLength: 8000, value: edit.q.note, onChange: e => update({ note: e.target.value }) })] }), _jsxs("fieldset", { "data-field": "regions", tabIndex: -1, children: [_jsx("legend", { children: t('regions') }), batch?.value.pages.map((page, index) => _jsx("label", { children: _jsxs("span", { children: [_jsx("input", { type: "checkbox", checked: edit.q.regions.some(r => r.pageId === page.id), onChange: e => update({ regions: e.target.checked ? [...edit.q.regions, { pageId: page.id, x: 0, y: 0, width: 1, height: 1 }] : edit.q.regions.filter(r => r.pageId !== page.id) }) }), " ", t('photo'), " ", index + 1] }) }, page.id))] }), _jsxs("details", { children: [_jsx("summary", { children: t('preciseCrop') }), edit.q.regions.map((region, index) => _jsxs("fieldset", { children: [_jsxs("legend", { children: [t('sourceRegion'), " ", index + 1] }), ['x', 'y', 'width', 'height'].map(axis => _jsxs("label", { children: [t(axis), _jsx("input", { type: "number", min: axis === 'width' || axis === 'height' ? .001 : 0, max: 1, step: .01, value: region[axis], onChange: e => update({ regions: edit.q.regions.map((r, n) => n === index ? { ...r, [axis]: Number(e.target.value) } : r) }) })] }, axis))] }, `${region.pageId}:${index}`))] })] })] })] })] })] }) : selected ? _jsxs(_Fragment, { children: [_jsxs("h3", { children: [batch?.value.title, " \u00B7 ", selected.value.number || t('noNumber')] }), _jsxs("div", { className: css.toolbar, children: [selected.value.confirmed && api.practice && _jsx(Button, { disabled: busy, onClick: () => void run(async () => {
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
                                            }), children: t('mathPitfallAdd') }), _jsx(Button, { onClick: () => start(selected.value, selected.revision), children: t('edit') }), _jsx(Button, { variant: "outline", onClick: () => confirmAction({ action: 'delete', id: selected.value.id, revision: selected.revision, operationId: crypto.randomUUID() }), children: t('remove') })] }), _jsxs("div", { className: css.compare, children: [selected.value.examSource ? _jsxs("section", { className: css.notice, children: [t('examQuestionSource'), " \u00B7 ", selected.value.examSource.paperId, " \u00B7 ", t('number'), " ", selected.value.number, _jsx(Button, { size: "sm", variant: "ghost", onClick: () => api.openExamAttempt?.(selected.value.examSource.attemptId), children: t('openSourceAttempt') }), _jsx(MistakeSources, { session: sessionId, batch: batch?.value ?? { id: selected.value.batchId, title: selected.value.examSource.paperId, subject: 'other', date: '', closed: true, pages: [] }, regions: selected.value.regions, examSource: selected.value.examSource, useResource: (useResource), active, t }, selected.value.id)] }) : batch && _jsx(MistakeSources, { session: sessionId, batch: batch.value, regions: selected.value.regions, useResource: (useResource), active, t }, selected.value.id), _jsxs("div", { className: css.fields, children: [!!selected.value.errorTags.length && _jsx("div", { className: css.metadata, children: selected.value.errorTags.map(tag => _jsx("span", { children: t(ERROR_TAG_KEYS[tag]) }, tag)) }), ['stem', 'answer', 'reference', 'note'].filter(field => selected.value[field] || field === 'stem' || field === 'answer').map(field => _jsxs("section", { children: [_jsx("h3", { children: t(field) }), _jsx(Text, { text: selected.value[field], t: t })] }, field)), !selected.value.links.length && _jsx("p", { children: t('unlinked') }), selected.value.links.map((link, index) => _jsxs("div", { children: [catalogReady && !links.some(l => sameLink(l, link)) && _jsx("p", { children: t('stale') }), _jsx(LinkedPage, { session: sessionId, link: link, useResource: (useResource), active, t })] }, `${link.bookId}:${link.pageId}:${link.lessonId}:${link.conceptId ?? ''}:${index}`))] })] })] }) : batch ? _jsxs(_Fragment, { children: [_jsx("h3", { children: batch.value.title }), _jsx("p", { className: css.notice, children: t('intakeFlow') }), !batch.value.pages.length && _jsx("p", { children: t('emptyIntake') }), !batch.value.closed && _jsxs("div", { className: css.toolbar, children: [!!candidates.length && _jsxs(Button, { disabled: busy, onClick: () => startBatchReview(batch), children: [t('startReview'), " \u00B7 ", candidates.length] }), !batch.value.pages.length ? _jsx(Button, { variant: "outline", disabled: busy || !!candidates.length, onClick: () => confirmAction({ action: 'clean-empty', id: batch.value.id, revision: batch.revision, operationId: crypto.randomUUID() }), children: t('cleanEmpty') }) : _jsx(Button, { variant: candidates.length ? 'outline' : 'primary', disabled: busy || !!candidates.length || batch.value.pages.some(page => page.state === 'running'), onClick: () => finishBatchDirect(batch), children: t('finishIntakeDirect') }), _jsx(Button, { variant: "outline", disabled: busy || !batch.value.pages.length || batch.value.pages.some(page => page.state === 'running') || questions.some(q => q.value.batchId === batch.value.id && (q.value.confirmed || !batch.value.pages.some(p => p.requestId === q.operationId))), onClick: () => void run(async () => { await api.command({ action: 'recognize-paper', id: batch.value.id, pageIds: batch.value.pages.map(page => page.id), revision: batch.revision, operationId: crypto.randomUUID() }); }), children: t('retry') })] }), !!candidates.length && _jsx("p", { children: t('intakeBlocked') }), questions.some(q => q.value.batchId === batch.value.id && (q.value.confirmed || !batch.value.pages.some(p => p.requestId === q.operationId))) && _jsx("p", { className: css.notice, children: t('recognitionEdited') }), _jsx("p", { children: t('paperHint') }), batch.value.pages.map((page, index) => _jsxs("div", { className: css.row, children: [_jsx(SourceDisclosure, { session: sessionId, batch: batch.value, pageId: page.id, index: index, useResource: (useResource), active, t }), _jsxs("p", { role: "status", children: [t(recognitionKeys[page.state]), page.model && _jsxs(_Fragment, { children: [" \u00B7 ", page.model.provider, " / ", page.model.model] }), page.startedAt && _jsxs(_Fragment, { children: [" \u00B7 ", t('started'), " ", _jsx("time", { dateTime: new Date(page.startedAt).toISOString(), children: new Date(page.startedAt).toLocaleTimeString() })] })] }), page.error && _jsx("p", { role: "alert", children: page.error }), _jsxs("div", { className: css.toolbar, children: [page.sessionId ? _jsx(Button, { variant: "outline", onClick: () => void run(() => api.openSession(page.sessionId)), children: t('openSession') }) : page.state !== 'received' && _jsx("span", { children: t('legacySession') }), !batch.value.closed && _jsx(Button, { variant: "outline", onClick: () => create(batch.value, page.id), children: t('manual') })] })] }, page.id)), !!questions.filter(q => q.value.batchId === batch.value.id).length && _jsxs("fieldset", { children: [_jsx("legend", { children: t('selectCandidates') }), questions.filter(q => q.value.batchId === batch.value.id).map(q => _jsxs("div", { className: css.candidate, children: [!q.value.confirmed && _jsx("input", { type: "checkbox", "aria-label": `${t('selectCandidates')} · ${q.value.number || t('noNumber')}`, checked: selectedIds.includes(q.value.id), onChange: e => setSelectedIds(ids => e.target.checked ? [...ids, q.value.id] : ids.filter(id => id !== q.value.id)) }), _jsxs(Button, { variant: "outline", onClick: () => { setIntakeId(batch.value.id); if (q.value.confirmed) {
                                                        clearEditor();
                                                        setId(q.value.id);
                                                    }
                                                    else {
                                                        setQueue(candidates.map(c => c.value.id));
                                                        start(q.value, q.revision);
                                                    } }, children: [q.value.number || t('noNumber'), " \u00B7 ", q.value.stem.slice(0, 100), " \u00B7 ", t(q.value.confirmed ? 'title' : 'unknown')] })] }, q.key))] }), !!selectedIds.length && _jsxs(Button, { disabled: busy || !candidates.some(q => selectedIds.includes(q.value.id)), onClick: () => { const selected = candidates.filter(q => selectedIds.includes(q.value.id)); if (selected[0]) {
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