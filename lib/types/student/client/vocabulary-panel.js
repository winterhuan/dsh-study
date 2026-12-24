import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Workbench vocabulary notebook; review material reaches the tutor only through a real answer. */
import { currentSource } from "../notebooks/sources.js";
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { englishGradeDefaults } from "../vocabulary/grade-band.js";
import { phonicsFamilyKeys } from "../vocabulary/phonics.js";
import { selectDailyReviewBatch } from "../vocabulary/review-state.js";
import { useEnglishSpeaker } from "./english-speech.js";
import { PhonicsChips } from "./phonics-chips.js";
import { useProgressiveList } from "./use-progressive-list.js";
import { NOTEBOOK_STATUS_BADGES, notebookBadgeTone, useNotebookPanel } from "./use-notebook-panel.js";
import css from './workbench.module.css';
/** List, edit and review captured terms; only an actual tutor answer becomes evidence. */
export function VocabularyPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, notify, t, synthesizeSpeech, states = {}, learnerGrade }) {
    const gradeDefaults = englishGradeDefaults(learnerGrade);
    const speech = useEnglishSpeaker(synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined);
    useEffect(() => { if (!visible || !active)
        speech.stop(); }, [visible, active, sessionId]);
    const [statusFilter, setStatusFilter] = useState('all');
    const [reviewMode, setReviewMode] = useState(gradeDefaults.defaultWordReviewMode);
    useEffect(() => { setReviewMode(gradeDefaults.defaultWordReviewMode); }, [gradeDefaults.band]);
    const [meaning, setMeaning] = useState(''), [reading, setReading] = useState(''), [note, setNote] = useState('');
    const { entries, setRefresh, query, setQuery, bookFilter, setBookFilter, lessonFilter, setLessonFilter, selected, setSelected, editing, setEditing, removing, setRemoving, busy, error, books, isCurrentSource, sourceOf, bookOptions, lessonOptions, chosen, group, sameGroup, save, remove, practiceSelection, } = useNotebookPanel({
        subject: 'english', useResource, sessionId, visible, active, emptyFallbackKey: 'wordsEmpty',
        listEntries: async () => (await actions.command(sessionId, { action: 'list' })).entries ?? [],
        updateEntry: async (entry, reqId) => (await actions.command(sessionId, { action: 'update', requestId: reqId, id: entry.id, revision: entry.revision, meaning, reading, note })).entry,
        removeEntry: async (entry, reqId) => { await actions.command(sessionId, { action: 'remove', requestId: reqId, id: entry.id, revision: entry.revision }); },
        startTutoring, notify, t,
    });
    const shown = entries.filter(entry => {
        const text = `${entry.term} ${entry.meaning} ${entry.reading} ${entry.note}`.toLocaleLowerCase();
        if (query.trim() && !text.includes(query.trim().toLocaleLowerCase()))
            return false;
        if (bookFilter !== 'all' && !entry.sources.some(source => source.bookId === bookFilter))
            return false;
        if (lessonFilter !== 'all' && !entry.sources.some(source => (bookFilter === 'all' || source.bookId === bookFilter) && source.lessonId === lessonFilter))
            return false;
        const status = states[entry.id] ?? 'unknown';
        if (statusFilter === 'focus' && status !== 'weak' && status !== 'assisted' && status !== 'review' && status !== 'uncertain')
            return false;
        if (statusFilter === 'unpracticed' && status !== 'unknown')
            return false;
        if (statusFilter === 'stable' && status !== 'stable' && status !== 'progress')
            return false;
        return true;
    });
    const daily = selectDailyReviewBatch(entries, states, source => currentSource(books, 'english', source)?.source.indexSha256 ?? false);
    const badges = NOTEBOOK_STATUS_BADGES;
    const badgeTone = notebookBadgeTone;
    const phonicsIndex = useMemo(() => {
        const index = new Map();
        for (const candidate of entries) {
            const keys = phonicsFamilyKeys(candidate.term);
            if (!keys.length)
                continue;
            const currentLessons = new Set();
            for (const item of candidate.sources) {
                if (isCurrentSource(item))
                    currentLessons.add(`${item.bookId}\0${item.lessonId}`);
            }
            for (const lessonKey of currentLessons) {
                for (const k of keys) {
                    const bucketKey = `${lessonKey}\0${k}`;
                    const list = index.get(bucketKey);
                    if (list)
                        list.push({ id: candidate.id, term: candidate.term });
                    else
                        index.set(bucketKey, [{ id: candidate.id, term: candidate.term }]);
                }
            }
        }
        return index;
    }, [entries, books]);
    function sameLessonPhonicsPeers(entry, source) {
        const keys = phonicsFamilyKeys(entry.term);
        if (!keys.length)
            return [];
        const lessonKey = `${source.bookId}\0${source.lessonId}`;
        const seen = new Set([entry.id]);
        const peers = [];
        for (const k of keys) {
            for (const candidate of phonicsIndex.get(`${lessonKey}\0${k}`) ?? []) {
                if (seen.has(candidate.id))
                    continue;
                seen.add(candidate.id);
                peers.push(candidate.term);
                if (peers.length >= 4)
                    return peers;
            }
        }
        return peers;
    }
    async function practiceWords(recommended = false) {
        if (!recommended && (!group || !sameGroup || !group.current || !group.source.indexSha256))
            return;
        if (recommended && !daily)
            return;
        const selection = recommended
            ? { kind: 'vocabulary', ...daily, mode: reviewMode }
            : { kind: 'vocabulary', bookId: group.source.bookId, lessonId: group.source.lessonId, indexSha256: group.source.indexSha256, entryIds: selected, mode: reviewMode };
        await practiceSelection(selection);
    }
    const paged = useProgressiveList(shown, [query, bookFilter, lessonFilter, statusFilter], 30);
    return _jsxs("div", { className: css.stack, children: [_jsxs("div", { className: css.between, children: [_jsx("h2", { children: t('wordsTitle') }), _jsxs("div", { className: css.filters, children: [_jsx("small", { children: t('wordsCount').replace('{n}', String(entries.length)) }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRefresh(value => value + 1), children: t('wbRefresh') })] })] }), _jsx("p", { className: css.muted, children: t('wordsHint') }), _jsxs("section", { className: css.card, "aria-label": t('wordsDaily'), children: [_jsx("h3", { children: t('wordsDaily') }), _jsx("p", { children: t('wordsDailyHelp') }), _jsx("div", { className: css.filters, role: "group", "aria-label": t('wordsReviewMode'), children: [
                            ['listen-phonics', 'wordsModePhonics'],
                            ['spell', 'wordsModeSpell'],
                            ['context', 'wordsModeContext'],
                        ].map(([mode, label]) => _jsx(Button, { size: "sm", variant: reviewMode === mode ? 'primary' : 'outline', "aria-pressed": reviewMode === mode, onClick: () => setReviewMode(mode), children: t(label) }, mode)) }), daily ? _jsxs(_Fragment, { children: [_jsxs("p", { children: [t('wordsDaily'), ": ", daily.entryIds.map(id => entries.find(entry => entry.id === id).term).join(' · ')] }), _jsxs(Button, { disabled: busy || !startTutoring, onClick: () => void practiceWords(true), children: [t('wordsDailyStart'), " \u00B7 ", daily.entryIds.length] })] }) : _jsx("p", { children: t('wordsNoSource') })] }), _jsx(VocabularyImport, { sessionId, actions, t, books, busy, imported: () => setRefresh(value => value + 1) }, sessionId), speech.error && _jsx("p", { role: "alert", children: t('speechFailed') }), error && _jsx("p", { role: "alert", className: css.notice, children: error }), _jsx("input", { className: css.input, type: "search", "aria-label": t('wordsSearch'), placeholder: t('wordsSearch'), value: query, onChange: event => setQuery(event.target.value) }), _jsxs("div", { className: css.filters, children: [bookOptions.length > 0 && _jsxs(_Fragment, { children: [_jsxs("select", { "aria-label": t('wordsBookFilter'), value: bookFilter, onChange: event => { setBookFilter(event.target.value); setLessonFilter('all'); }, children: [_jsx("option", { value: "all", children: t('wordsAllBooks') }), bookOptions.map(([id, title]) => _jsx("option", { value: id, children: title }, id))] }), _jsxs("select", { "aria-label": t('wordsLessonFilter'), value: lessonFilter, onChange: event => setLessonFilter(event.target.value), children: [_jsx("option", { value: "all", children: t('wordsAllLessons') }), lessonOptions.map(([id, title]) => _jsx("option", { value: id, children: title }, id))] })] }), entries.length > 0 && _jsxs("select", { "aria-label": t('wordsStatusFilter'), value: statusFilter, onChange: event => setStatusFilter(event.target.value), children: [_jsx("option", { value: "all", children: t('wordsStatusAll') }), _jsx("option", { value: "focus", children: t('wordsStatusFocus') }), _jsx("option", { value: "unpracticed", children: t('wordsStatusUnpracticed') }), _jsx("option", { value: "stable", children: t('wordsStatusStable') })] })] }), chosen.length > 0 && _jsxs("section", { className: css.card, "aria-label": t('wordsPractice'), children: [_jsx("p", { children: t('wordsPracticeHelp') }), group && sameGroup && _jsx("small", { className: css.muted, children: t('wordsSameLessonOnly').replace('{lesson}', group.label) }), !sameGroup || !group?.current || !group.source.indexSha256 ? _jsx("p", { role: "status", children: t('wordsMixed') }) : null, _jsxs("div", { className: css.between, children: [_jsxs(Button, { disabled: busy || !startTutoring || !sameGroup || !group?.current || !group.source.indexSha256, onClick: () => void practiceWords(), children: [t('wordsPractice'), " \u00B7 ", selected.length] }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setSelected([]), children: t('wordsClearSelection') })] })] }), busy && !entries.length && _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('wordsTitle'), children: _jsx("span", {}) }), !entries.length && !busy && _jsx("p", { className: css.notice, children: t('wordsEmpty') }), paged.visible.map(entry => {
                const source = sourceOf(entry);
                const status = states[entry.id] ?? 'unknown';
                const peers = sameLessonPhonicsPeers(entry, source.source);
                const isSelected = selected.includes(entry.id);
                const matchesGroup = !group || entry.sources.some(item => item.bookId === group.source.bookId && item.lessonId === group.source.lessonId && isCurrentSource(item));
                const canCheck = isSelected || (selected.length < 10 && source.current && matchesGroup);
                return _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("span", { className: `${css.badge} ${badgeTone(status)}`, "data-status": status, children: t(badges[status]) }), _jsx("small", { children: source.label })] }), _jsxs("label", { children: [_jsx("input", { type: "checkbox", "aria-label": t('wordsSelect'), checked: isSelected, disabled: busy || !canCheck, onChange: event => setSelected(previous => event.target.checked ? [...previous, entry.id] : previous.filter(id => id !== entry.id)) }), " ", _jsx("strong", { children: entry.term }), entry.reading && _jsxs("small", { children: [" /", entry.reading, "/"] })] }), _jsx(PhonicsChips, { term: entry.term, t: t }), peers.length > 0 && _jsxs("small", { className: css.muted, children: [t('wordsPhonicsFamily'), ": ", peers.join(' · ')] }), _jsx("div", { className: css.filters, children: [{ key: entry.id, text: entry.term, slow: false, label: 'speechRead' }, { key: entry.id + ':slow', text: entry.term, slow: true, label: 'speechSlow' }, ...(source.current && source.source.sentence ? [{ key: entry.id + ':example', text: source.source.sentence, slow: false, label: 'speechExample' }] : [])].map(item => _jsx(Button, { size: "sm", variant: "outline", "aria-pressed": speech.playingKey === item.key, onClick: () => void speech.speak(item.key, item.text, { slow: item.slow }), children: t(speech.playingKey === item.key ? 'speechStop' : item.label) }, item.key)) }), editing === entry.id ? _jsxs("form", { className: css.form, onSubmit: event => { event.preventDefault(); void save(entry); }, children: [_jsxs("label", { children: [t('wordsMeaning'), _jsx("textarea", { rows: 3, maxLength: 1000, value: meaning, disabled: busy, onChange: event => setMeaning(event.target.value) })] }), _jsxs("label", { children: [t('wordsReading'), _jsx("input", { maxLength: 120, value: reading, disabled: busy, onChange: event => setReading(event.target.value) })] }), _jsxs("label", { children: [t('wordsNote'), _jsx("input", { maxLength: 1000, value: note, disabled: busy, onChange: event => setNote(event.target.value) })] }), _jsxs("div", { className: css.between, children: [_jsx(Button, { size: "sm", type: "submit", disabled: busy, children: t('wordsSave') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setEditing(undefined), children: t('wordsCancel') })] })] }) : _jsxs(_Fragment, { children: [_jsx("p", { children: entry.meaning || t('wordsMeaningEmpty') }), source.current && source.source.sentence && _jsxs("small", { children: [t('wordsSentence'), ": ", source.source.sentence] }), _jsxs("small", { className: css.muted, children: [t('wordsCapturedAt'), " \u00B7 ", new Date(entry.createdAt).toLocaleString()] }), entry.note && _jsx("small", { children: entry.note }), !source.current && _jsx("p", { role: "status", className: css.notice, children: t('wordsStale') }), _jsxs("div", { className: css.filters, children: [startTutoring && source.current && source.source.indexSha256 && _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void practiceSelection({ kind: 'vocabulary', bookId: source.source.bookId, lessonId: source.source.lessonId, indexSha256: source.source.indexSha256, entryIds: [entry.id], mode: reviewMode }), children: t('practiceOne') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { setEditing(entry.id); setMeaning(entry.meaning); setReading(entry.reading); setNote(entry.note); }, children: t('wordsEdit') }), openKnowledgeLesson && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openKnowledgeLesson(sessionId, source.source.bookId, source.source.lessonId), children: t('wordsSource') }), removing === entry.id ? _jsxs(_Fragment, { children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void remove(entry), children: t('wordsRemove') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRemoving(undefined), children: t('wordsCancel') })] }) : _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRemoving(entry.id), children: t('wordsRemove') })] })] })] }, entry.id);
            }), paged.hasMore && _jsxs("div", { className: css.filters, children: [_jsxs(Button, { size: "sm", variant: "outline", onClick: paged.showMore, children: [t('listShowMore'), " \u00B7 ", paged.visibleCount, "/", paged.total] }), _jsx(Button, { size: "sm", variant: "ghost", onClick: paged.showAll, children: t('listShowAll') })] })] });
}
function VocabularyImport({ sessionId, actions, t, books, busy, imported }) {
    const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState('');
    const [candidates, setCandidates] = useState([]);
    const [pending, setPending] = useState(false), [error, setError] = useState(''), [extracted, setExtracted] = useState(false);
    const generation = useRef(0), receipt = useRef(undefined);
    useEffect(() => () => { generation.current++; }, []);
    const available = books?.filter(book => book.book.subject === 'english' && book.book.enabled !== false && book.indexState === 'current') ?? [];
    const book = available.find(book => book.book.id === bookId);
    function reset() { generation.current++; setCandidates([]); setExtracted(false); setPending(false); setError(''); receipt.current = undefined; }
    async function extract() {
        if (!book || pending)
            return;
        const version = ++generation.current;
        setPending(true);
        setError('');
        try {
            const reply = await actions.command(sessionId, { action: 'extract', bookId, ...(lessonId ? { lessonId } : {}) });
            if (generation.current !== version)
                return;
            setCandidates((reply.candidates ?? []).map((item, index, all) => ({ ...item, checked: !item.alreadySaved && all.slice(0, index).filter(candidate => !candidate.alreadySaved).length < 50 })));
            setExtracted(true);
            receipt.current = undefined;
        }
        catch (reason) {
            if (generation.current === version)
                setError(reason instanceof Error ? reason.message : t('wordsStale'));
        }
        finally {
            if (generation.current === version)
                setPending(false);
        }
    }
    const selected = candidates.filter(candidate => candidate.checked);
    async function save() {
        if (pending || !selected.length || selected.length > 50)
            return;
        const items = selected.map(({ term, reading, meaning, source }) => ({ term, ...(reading !== undefined ? { reading } : {}), ...(meaning !== undefined ? { meaning } : {}), source }));
        const key = JSON.stringify(items);
        if (receipt.current?.key !== key)
            receipt.current = { key, id: crypto.randomUUID() };
        const version = generation.current;
        setPending(true);
        setError('');
        try {
            await actions.command(sessionId, { action: 'add-batch', requestId: receipt.current.id, items });
            if (generation.current !== version)
                return;
            setCandidates(previous => previous.map(item => item.checked ? { ...item, checked: false, alreadySaved: true } : item));
            receipt.current = undefined;
            imported();
        }
        catch (reason) {
            if (generation.current === version)
                setError(reason instanceof Error ? reason.message : t('wordsStale'));
        }
        finally {
            if (generation.current === version)
                setPending(false);
        }
    }
    return _jsxs("details", { className: css.card, children: [_jsx("summary", { children: t('wordsImport') }), _jsxs("div", { className: css.form, children: [_jsx("p", { className: css.muted, children: t('wordsImportHelp') }), _jsxs("label", { children: [t('wordsImportBook'), _jsxs("select", { value: bookId, disabled: pending, onChange: event => { reset(); setBookId(event.target.value); setLessonId(''); }, children: [_jsx("option", { value: "", children: t('wordsChooseBook') }), available.map(item => _jsx("option", { value: item.book.id, children: item.book.title }, item.book.id))] })] }), _jsxs("label", { children: [t('wordsImportLesson'), _jsxs("select", { value: lessonId, disabled: pending, onChange: event => { reset(); setLessonId(event.target.value); }, children: [_jsx("option", { value: "", children: t('wordsAllLessons') }), book?.index?.lessons.map(item => _jsx("option", { value: item.id, children: item.title }, item.id))] })] }), _jsx("div", { children: _jsx(Button, { size: "sm", variant: "outline", disabled: pending || busy || !book, onClick: () => void extract(), children: t('wordsExtract') }) }), extracted && !candidates.length && _jsx("p", { className: css.notice, children: t('wordsCandidatesEmpty') }), candidates.map((item, index) => _jsxs("div", { className: css.card, children: [_jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: item.checked, disabled: pending || (!item.checked && selected.length >= 50), onChange: event => setCandidates(previous => previous.map((value, at) => at === index ? { ...value, checked: event.target.checked } : value)) }), " ", _jsx("strong", { children: item.term }), " ", item.alreadySaved && _jsx("small", { className: css.badge, children: t('wordsAlreadySaved') })] }), _jsxs("label", { children: [t('wordsMeaning'), " \u00B7 ", item.term, _jsx("input", { className: css.input, maxLength: 1000, value: item.meaning ?? '', disabled: pending, onChange: event => setCandidates(previous => previous.map((value, at) => at === index ? { ...value, meaning: event.target.value } : value)) })] }), _jsxs("label", { children: [t('wordsReading'), " \u00B7 ", item.term, _jsx("input", { className: css.input, maxLength: 120, value: item.reading ?? '', disabled: pending, onChange: event => setCandidates(previous => previous.map((value, at) => at === index ? { ...value, reading: event.target.value } : value)) })] }), item.source.sentence && _jsx("small", { className: css.muted, children: item.source.sentence })] }, item.term)), candidates.length > 0 && _jsxs(Button, { size: "sm", variant: "primary", disabled: pending || busy || !selected.length, onClick: () => void save(), children: [t('wordsImportSelected'), " \u00B7 ", selected.length] }), error && _jsx("p", { role: "alert", className: css.notice, children: error })] })] });
}
//# sourceMappingURL=vocabulary-panel.js.map