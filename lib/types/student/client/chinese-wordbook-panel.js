import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Workbench Chinese wordbook; review material reaches the tutor only through a real answer. */
import { currentSource, lessonSource } from "../notebooks/sources.js";
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useProgressiveList } from "./use-progressive-list.js";
import { selectChineseDailyReviewBatch } from "../chinese-wordbook/review-state.js";
import { chineseGradeDefaults } from "../chinese-wordbook/grade-band.js";
import { findLookalikeGroup, lookupHanziInfo, parsePolyphoneReadings } from "../chinese-wordbook/hanzi-info.js";
import { knowledgeAddress } from "./resource.js";
import { useTextSpeaker } from "./english-speech.js";
import css from './workbench.module.css';
const CATEGORIES = ['char-read', 'char-write', 'word', 'polyphone', 'sentence'];
const CATEGORY_KEYS = {
    'char-read': 'zhCatCharRead',
    'char-write': 'zhCatCharWrite',
    word: 'zhCatWord',
    polyphone: 'zhCatPolyphone',
    sentence: 'zhCatSentence',
};
const REVIEW_MODES = ['recognize', 'dictate', 'sentence'];
const MODE_KEYS = {
    recognize: 'zhModeRecognize',
    dictate: 'zhModeDictate',
    sentence: 'zhModeSentence',
};
/** List, extract, edit and review captured Chinese characters, words, polyphones and sentences. */
export function ChineseWordbookPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, openExams, notify, t, synthesizeSpeech, states = {}, learnerGrade }) {
    const gradeDefaults = chineseGradeDefaults(learnerGrade);
    const speech = useTextSpeaker(synthesizeSpeech ? (request, signal) => synthesizeSpeech(sessionId, request, signal) : undefined);
    useEffect(() => { if (!visible || !active)
        speech.stop(); }, [visible, active, sessionId]);
    const [entries, setEntries] = useState([]);
    const [refresh, setRefresh] = useState(0), [query, setQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [bookFilter, setBookFilter] = useState('all'), [lessonFilter, setLessonFilter] = useState('all');
    const [reviewMode, setReviewMode] = useState(gradeDefaults.defaultWordbookReviewMode);
    useEffect(() => { setReviewMode(gradeDefaults.defaultWordbookReviewMode); }, [gradeDefaults.band]);
    const [selected, setSelected] = useState([]);
    const [editing, setEditing] = useState(), [pinyin, setPinyin] = useState(''), [meaning, setMeaning] = useState(''), [note, setNote] = useState('');
    const [removing, setRemoving] = useState(), [busy, setBusy] = useState(false), [error, setError] = useState('');
    const requests = useRef(new Map()), practice = useRef(undefined);
    const catalog = useResource(visible && active ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '');
    const books = catalog.value?.kind === 'catalog' ? catalog.value.books : undefined;
    useEffect(() => {
        if (!visible || !active)
            return;
        let alive = true;
        setBusy(true);
        setError('');
        void actions.command(sessionId, { action: 'list' })
            .then(reply => { if (alive)
            setEntries(reply.entries ?? []); })
            .catch(reason => { if (alive)
            setError(reason instanceof Error ? reason.message : t('zhWordsEmpty')); })
            .finally(() => { if (alive)
            setBusy(false); });
        return () => { alive = false; };
    }, [visible, active, refresh, sessionId]);
    function requestId(key) {
        if (!requests.current.has(key))
            requests.current.set(key, crypto.randomUUID());
        return requests.current.get(key);
    }
    function isCurrentSource(source) {
        return !!currentSource(books, 'chinese', source);
    }
    function sourceOf(entry) {
        const preferred = entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter) && isCurrentSource(source))
            ?? entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter))
            ?? entry.sources.find(source => isCurrentSource(source))
            ?? entry.sources[0];
        const book = books?.find(item => item.book.id === preferred.bookId);
        const lesson = book?.index?.lessons.find(item => item.id === preferred.lessonId);
        const resolved = lessonSource(books ?? [], 'chinese', entry.sources, { bookId: preferred.bookId, lessonId: preferred.lessonId });
        return { source: resolved ?? preferred, book, current: !!resolved, label: [book?.book.title ?? preferred.bookId, lesson?.title ?? preferred.lessonId].join(' · ') };
    }
    const bookOptions = [...new Map(entries.flatMap(entry => entry.sources.map(source => [source.bookId, books?.find(item => item.book.id === source.bookId)?.book.title ?? source.bookId]))).entries()];
    const lessonOptions = [...new Map(entries.flatMap(entry => entry.sources.filter(source => bookFilter === 'all' || source.bookId === bookFilter).map(source => {
            const book = books?.find(item => item.book.id === source.bookId);
            const lesson = book?.index?.lessons.find(item => item.id === source.lessonId);
            return [source.lessonId, lesson?.title ?? source.lessonId];
        }))).entries()];
    const shown = entries.filter(entry => {
        if (categoryFilter !== 'all' && entry.category !== categoryFilter)
            return false;
        const text = `${entry.term} ${entry.pinyin} ${entry.meaning} ${entry.note}`.toLocaleLowerCase();
        if (query.trim() && !text.includes(query.trim().toLocaleLowerCase()))
            return false;
        if (bookFilter !== 'all' && !entry.sources.some(source => source.bookId === bookFilter))
            return false;
        if (lessonFilter !== 'all' && !entry.sources.some(source => (bookFilter === 'all' || source.bookId === bookFilter) && source.lessonId === lessonFilter))
            return false;
        return true;
    });
    const chosen = entries.filter(entry => selected.includes(entry.id));
    const group = chosen.length ? sourceOf(chosen[0]) : undefined;
    const sameGroup = !!group && chosen.every(entry => entry.sources.some(source => source.bookId === group.source.bookId && source.lessonId === group.source.lessonId && isCurrentSource(source)));
    async function save(entry) {
        if (busy)
            return;
        const key = `update:${entry.id}:${entry.revision}`;
        setBusy(true);
        setError('');
        try {
            const reply = await actions.command(sessionId, { action: 'update', requestId: requestId(key), id: entry.id, revision: entry.revision, pinyin, meaning, note });
            if (reply.entry)
                setEntries(previous => previous.map(item => item.id === entry.id ? reply.entry : item));
            requests.current.delete(key);
            setEditing(undefined);
            notify(t('wordsSave'), true);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('wordsStale'));
        }
        finally {
            setBusy(false);
        }
    }
    async function remove(entry) {
        if (busy)
            return;
        const key = `remove:${entry.id}:${entry.revision}`;
        setBusy(true);
        setError('');
        try {
            await actions.command(sessionId, { action: 'remove', requestId: requestId(key), id: entry.id, revision: entry.revision });
            requests.current.delete(key);
            setEntries(previous => previous.filter(item => item.id !== entry.id));
            setSelected(previous => previous.filter(id => id !== entry.id));
            setRemoving(undefined);
            notify(t('wordsRemove'), true);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('wordsStale'));
        }
        finally {
            setBusy(false);
        }
    }
    const daily = selectChineseDailyReviewBatch(entries, states, source => currentSource(books, 'chinese', source)?.source.indexSha256 ?? false);
    const badges = { unknown: 'wordsUnknown', weak: 'wordsWeak', assisted: 'wordsAssisted', uncertain: 'wordsUncertain', review: 'wordsReview', progress: 'wordsProgress', stable: 'wordsStable' };
    const badgeTone = (status) => status === 'weak' ? css.badgeError : status === 'assisted' || status === 'uncertain' || status === 'review' ? css.badgeWarn : status === 'stable' ? css.badgeSuccess : status === 'progress' ? css.badgeInfo : '';
    async function practiceSelection(selection) {
        if (busy || !startTutoring)
            return;
        const key = JSON.stringify(selection);
        if (practice.current?.key !== key)
            practice.current = { key, id: crypto.randomUUID() };
        setBusy(true);
        setError('');
        try {
            await startTutoring(sessionId, selection, practice.current.id);
            practice.current = undefined;
            notify(t('wbSent'), true);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('wordsStale'));
        }
        finally {
            setBusy(false);
        }
    }
    async function practiceWords(recommended = false) {
        if (!recommended && (!group || !sameGroup || !group.current || !group.source.indexSha256))
            return;
        if (recommended && !daily)
            return;
        const selection = recommended
            ? { kind: 'chinese-wordbook', ...daily, mode: reviewMode }
            : { kind: 'chinese-wordbook', bookId: group.source.bookId, lessonId: group.source.lessonId, indexSha256: group.source.indexSha256, entryIds: selected, mode: reviewMode };
        await practiceSelection(selection);
    }
    async function practiceSingleWord(entry, source) {
        if (!source.indexSha256)
            return;
        await practiceSelection({ kind: 'chinese-wordbook', bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256, entryIds: [entry.id], mode: reviewMode });
    }
    const paged = useProgressiveList(shown, [query, categoryFilter, bookFilter, lessonFilter], 30);
    return _jsxs("div", { className: css.stack, children: [_jsxs("div", { className: css.between, children: [_jsx("h2", { children: t('zhWordsTitle') }), _jsxs("div", { className: css.filters, children: [_jsx("small", { children: t('zhWordsCount').replace('{n}', String(entries.length)) }), openExams && _jsx(Button, { size: "sm", variant: "outline", onClick: openExams, children: t('zhOpenDictationPaper') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRefresh(value => value + 1), children: t('wbRefresh') })] })] }), _jsx("p", { className: css.muted, children: t('wordsHint') }), gradeDefaults.band !== 'unknown' && _jsx("small", { className: css.muted, children: t('zhGradeBandHint').replace('{stage}', gradeDefaults.writingStageLabel) }), _jsx(ChineseWordImporter, { books: books, sessionId: sessionId, actions: actions, busy: busy, onImported: () => setRefresh(value => value + 1), notify: notify, t: t }), _jsx("input", { type: "search", className: css.input, "aria-label": t('zhWordsSearch'), placeholder: t('zhWordsSearch'), value: query, onChange: event => setQuery(event.target.value) }), _jsxs("div", { className: css.filters, role: "group", "aria-label": t('zhCatFilter'), children: [_jsx(Button, { size: "sm", variant: categoryFilter === 'all' ? 'primary' : 'ghost', "aria-pressed": categoryFilter === 'all', onClick: () => setCategoryFilter('all'), children: t('wbAll') }), CATEGORIES.map(cat => _jsx(Button, { size: "sm", variant: categoryFilter === cat ? 'primary' : 'ghost', "aria-pressed": categoryFilter === cat, onClick: () => setCategoryFilter(cat), children: t(CATEGORY_KEYS[cat]) }, cat))] }), !!bookOptions.length && _jsxs("div", { className: css.filters, children: [_jsxs("select", { className: css.input, "aria-label": t('wordsBookFilter'), value: bookFilter, onChange: event => { setBookFilter(event.target.value); setLessonFilter('all'); }, children: [_jsx("option", { value: "all", children: t('wordsAllBooks') }), bookOptions.map(([id, title]) => _jsx("option", { value: id, children: title }, id))] }), _jsxs("select", { className: css.input, "aria-label": t('wordsLessonFilter'), value: lessonFilter, onChange: event => setLessonFilter(event.target.value), children: [_jsx("option", { value: "all", children: t('wordsAllLessons') }), lessonOptions.map(([id, title]) => _jsx("option", { value: id, children: title }, id))] })] }), startTutoring && _jsxs("div", { className: css.section, children: [_jsx("div", { className: css.filters, role: "group", "aria-label": t('zhReviewMode'), children: REVIEW_MODES.map(mode => _jsx(Button, { size: "sm", variant: reviewMode === mode ? 'primary' : 'outline', "aria-pressed": reviewMode === mode, onClick: () => setReviewMode(mode), children: t(MODE_KEYS[mode]) }, mode)) }), _jsxs("div", { className: css.between, children: [_jsx("small", { children: selected.length ? `${selected.length} / 10` : t('zhWordsPracticeHelp') }), _jsxs("div", { className: css.filters, children: [daily && _jsxs(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void practiceWords(true), children: [t('wordsDaily'), " \u00B7 ", daily.entryIds.length] }), !!selected.length && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setSelected([]), children: t('wordsClearSelection') }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy || !selected.length || selected.length > 10 || !sameGroup || !group?.current || !group?.source.indexSha256, onClick: () => void practiceWords(false), children: t('wordsPractice') })] })] }), !!selected.length && group && _jsx("small", { className: css.muted, children: t('wordsSameLessonOnly').replace('{lesson}', group.label) }), !!selected.length && !sameGroup && _jsx("p", { role: "alert", children: t('zhWordsMixed') })] }), error && _jsx("p", { role: "alert", children: error }), speech.error && _jsx("p", { role: "alert", children: t('speechFailed') }), !shown.length && !busy && _jsx("p", { className: css.notice, children: t('zhWordsEmpty') }), paged.visible.map(entry => {
                const info = sourceOf(entry);
                const status = states[entry.id] ?? 'unknown';
                const checked = selected.includes(entry.id);
                const canCheck = info.current && !!info.source.indexSha256 && (!selected.length || checked || (selected.length < 10 && !!group && entry.sources.some(source => source.bookId === group.source.bookId && source.lessonId === group.source.lessonId && isCurrentSource(source))));
                return _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsxs("label", { children: [_jsx("input", { type: "checkbox", "aria-label": entry.term, checked: checked, disabled: busy || !canCheck, onChange: event => setSelected(previous => event.target.checked ? [...previous, entry.id] : previous.filter(id => id !== entry.id)) }), " ", _jsx("strong", { children: entry.term }), entry.pinyin && _jsxs("small", { children: [" \u00B7 ", entry.pinyin] })] }), _jsxs("div", { className: css.filters, children: [_jsx("span", { className: css.badge, children: t(CATEGORY_KEYS[entry.category]) }), _jsx("span", { className: `${css.badge} ${badgeTone(status)}`, children: t(badges[status]) }), [false, true].map(slow => _jsx(Button, { size: "sm", variant: "ghost", "aria-pressed": speech.playingKey === entry.id + slow, onClick: () => void speech.speak(entry.id + slow, entry.term, { slow, language: 'zh' }), children: t(speech.playingKey === entry.id + slow ? 'speechStop' : slow ? 'speechSlow' : 'speechRead') }, String(slow)))] })] }), editing === entry.id ? _jsxs("div", { className: css.form, children: [_jsxs("label", { children: [t('zhPinyin'), _jsx("input", { className: css.input, maxLength: 200, value: pinyin, onChange: event => setPinyin(event.target.value) })] }), _jsxs("label", { children: [t('wordsMeaning'), _jsx("textarea", { className: css.input, maxLength: 1000, value: meaning, onChange: event => setMeaning(event.target.value) })] }), _jsxs("label", { children: [t('zhNote'), _jsx("input", { className: css.input, maxLength: 1000, value: note, onChange: event => setNote(event.target.value) })] }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void save(entry), children: t('wordsSave') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setEditing(undefined), children: t('wordsCancel') })] })] }) : _jsxs(_Fragment, { children: [_jsx("p", { children: entry.meaning || _jsx("span", { className: css.muted, children: t('wordsMeaningEmpty') }) }), entry.note && _jsx("small", { className: css.muted, children: entry.note }), entry.category !== 'sentence' && _jsx(HanziReferenceCard, { entry: entry, defaultOpen: gradeDefaults.defaultExpandHanziCard && entry.category === 'char-write', t: t }), info.current && info.source.sentence && _jsxs("small", { className: css.muted, children: [t('wordsSentence'), "\uFF1A", info.source.sentence] }), _jsxs("small", { className: css.muted, children: [t('wordsSource'), "\uFF1A", info.label, " \u00B7 ", t('wordsCapturedAt'), " ", new Date(entry.createdAt).toLocaleDateString()] }), !info.current && _jsx("p", { role: "status", children: t('wordsStale') }), _jsxs("div", { className: css.filters, children: [startTutoring && info.current && info.source.indexSha256 && _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void practiceSingleWord(entry, info.source), children: t('practiceOne') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { setEditing(entry.id); setPinyin(entry.pinyin); setMeaning(entry.meaning); setNote(entry.note); setRemoving(undefined); }, children: t('wordsEdit') }), openKnowledgeLesson && info.book && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openKnowledgeLesson(sessionId, info.source.bookId, info.source.lessonId), children: t('listeningBackLesson') }), removing === entry.id
                                            ? _jsxs(_Fragment, { children: [_jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void remove(entry), children: t('wordsRemove') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRemoving(undefined), children: t('wordsCancel') })] })
                                            : _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRemoving(entry.id), children: t('wordsRemove') })] })] })] }, entry.id);
            }), paged.hasMore && _jsxs("div", { className: css.filters, children: [_jsxs(Button, { size: "sm", variant: "outline", onClick: paged.showMore, children: [t('listShowMore'), " \u00B7 ", paged.visibleCount, "/", paged.total] }), _jsx(Button, { size: "sm", variant: "ghost", onClick: paged.showAll, children: t('listShowAll') })] })] });
}
function ChineseWordImporter({ books, sessionId, actions, busy, onImported, notify, t }) {
    const available = books?.filter(book => book.book.subject === 'chinese' && book.book.enabled !== false && book.indexState === 'current') ?? [];
    const [open, setOpen] = useState(false), [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState('');
    const [candidates, setCandidates] = useState(), [picked, setPicked] = useState([]), [working, setWorking] = useState(false), [error, setError] = useState('');
    const batchRequest = useRef(undefined);
    const book = available.find(item => item.book.id === bookId) ?? available[0];
    if (!available.length)
        return null;
    const lessons = book?.index?.lessons ?? [];
    const keyOf = (candidate) => `${candidate.category}:${candidate.term}`;
    async function extract() {
        if (!book || working)
            return;
        setWorking(true);
        setError('');
        try {
            const reply = await actions.command(sessionId, { action: 'extract', bookId: book.book.id, ...(lessonId ? { lessonId } : {}) });
            const list = reply.candidates ?? [];
            setCandidates(list);
            setPicked(list.filter(item => !item.alreadySaved).slice(0, 50).map(keyOf));
            batchRequest.current = undefined;
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('wordsStale'));
        }
        finally {
            setWorking(false);
        }
    }
    async function save() {
        if (!candidates || !picked.length || working)
            return;
        const items = candidates
            .filter(item => picked.includes(keyOf(item)))
            .slice(0, 50)
            .map(item => ({ term: item.term, category: item.category, ...(item.pinyin ? { pinyin: item.pinyin } : {}), ...(item.meaning ? { meaning: item.meaning } : {}), source: item.source }));
        const key = JSON.stringify(items);
        if (batchRequest.current?.key !== key)
            batchRequest.current = { key, id: crypto.randomUUID() };
        setWorking(true);
        setError('');
        try {
            await actions.command(sessionId, { action: 'add-batch', requestId: batchRequest.current.id, items });
            batchRequest.current = undefined;
            setCandidates(undefined);
            setPicked([]);
            setOpen(false);
            notify(t('zhWordsImportSelected'), true);
            onImported();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('wordsStale'));
        }
        finally {
            setWorking(false);
        }
    }
    return _jsxs("section", { className: css.section, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy || working, onClick: () => setOpen(value => !value), children: t('zhWordsImport') }), open && _jsxs("div", { className: css.card, children: [_jsx("p", { className: css.muted, children: t('zhWordsImportHelp') }), _jsxs("div", { className: css.filters, children: [_jsx("select", { className: css.input, "aria-label": t('zhWordsImportBook'), value: book?.book.id ?? '', onChange: event => { setBookId(event.target.value); setLessonId(''); setCandidates(undefined); }, children: available.map(item => _jsx("option", { value: item.book.id, children: item.book.title }, item.book.id)) }), _jsxs("select", { className: css.input, "aria-label": t('wordsImportLesson'), value: lessonId, onChange: event => { setLessonId(event.target.value); setCandidates(undefined); }, children: [_jsx("option", { value: "", children: t('wordsAllLessons') }), lessons.map(item => _jsx("option", { value: item.id, children: item.title }, item.id))] }), _jsx(Button, { size: "sm", variant: "outline", disabled: working || !book, onClick: () => void extract(), children: t('zhWordsExtract') })] }), error && _jsx("p", { role: "alert", children: error }), candidates && !candidates.length && _jsx("p", { className: css.notice, children: t('zhWordsCandidatesEmpty') }), !!candidates?.length && _jsxs(_Fragment, { children: [_jsx("div", { className: css.stack, children: candidates.map(item => {
                                    const itemKey = keyOf(item);
                                    return _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: picked.includes(itemKey), disabled: working || (!picked.includes(itemKey) && picked.length >= 50), onChange: event => setPicked(previous => event.target.checked ? [...previous, itemKey] : previous.filter(key => key !== itemKey)) }), _jsx("strong", { children: item.term }), " ", _jsxs("small", { children: ["[", t(CATEGORY_KEYS[item.category]), "]"] }), item.pinyin && _jsxs("small", { children: [" ", item.pinyin] }), item.meaning && _jsxs("small", { children: [" \u00B7 ", item.meaning] }), item.alreadySaved && _jsxs("small", { children: [" (", t('wordsAlreadySaved'), ")"] })] }, itemKey);
                                }) }), _jsxs(Button, { size: "sm", variant: "primary", disabled: working || !picked.length, onClick: () => void save(), children: [t('zhWordsImportSelected'), " \u00B7 ", picked.length] })] })] })] });
}
function HanziReferenceCard({ entry, defaultOpen, t }) {
    const hanChars = [...new Set([...entry.term].filter(char => /[㐀-鿿豈-﫿]/u.test(char)))].slice(0, 6);
    const polyphones = entry.category === 'polyphone' ? parsePolyphoneReadings(entry.pinyin, entry.meaning) : [];
    const infos = hanChars.map(char => ({ char, info: lookupHanziInfo(char), lookalike: findLookalikeGroup(char) }));
    const hasAny = polyphones.length > 0 || infos.some(item => item.info || item.lookalike) || entry.category === 'char-write';
    if (!hasAny)
        return null;
    return _jsxs("details", { open: defaultOpen, children: [_jsx("summary", { children: t('zhHanziCardToggle') }), _jsxs("div", { className: css.stack, children: [polyphones.length > 0 && _jsxs("div", { children: [_jsx("small", { className: css.muted, children: t('zhPolyphoneTitle') }), _jsx("div", { className: css.filters, children: polyphones.map((item, idx) => _jsxs("span", { className: css.badge, children: [item.pinyin, item.examples ? ` · ${item.examples}` : ''] }, `${item.pinyin}:${idx}`)) })] }), infos.map(({ char, info, lookalike }) => _jsxs("div", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { style: { display: 'inline-grid', placeItems: 'center', width: 34, height: 34, border: '1px solid currentColor', fontSize: 20 }, children: char }), info ? _jsxs("small", { children: [t('zhHanziRadical'), "\uFF1A", info.radical, " \u00B7 ", t('zhHanziStructure'), "\uFF1A", info.structure, " \u00B7 ", t('zhHanziStrokes').replace('{n}', String(info.strokes))] })
                                        : _jsx("small", { className: css.muted, children: t('zhHanziNotIndexed') })] }), info && _jsxs("small", { className: css.muted, children: [t('zhHanziStrokeOrder'), "\uFF1A", info.strokeOrder] }), lookalike && _jsxs("small", { children: [t('zhLookalikeTitle'), "\uFF1A", lookalike.chars.join(' / '), " \u2014 ", lookalike.tip] })] }, char))] })] });
}
//# sourceMappingURL=chinese-wordbook-panel.js.map