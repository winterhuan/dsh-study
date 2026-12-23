import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
/** Workbench math formula and method notebook; review reaches the tutor only through real answers. */
import { currentSource, lessonSource } from "../notebooks/sources.js";
import { useEffect, useMemo, useRef, useState } from 'react';
import { Button, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useProgressiveList } from "./use-progressive-list.js";
const EMPTY_PATH_IMAGES = { resolve: () => undefined };
import { selectMathDailyReviewBatch } from "../math-notebook/review-state.js";
import { knowledgeAddress } from "./resource.js";
import css from './workbench.module.css';
const CATEGORIES = ['formula', 'unit', 'method', 'pitfall'];
const CATEGORY_KEYS = {
    formula: 'mathCatFormula',
    unit: 'mathCatUnit',
    method: 'mathCatMethod',
    pitfall: 'mathCatPitfall',
};
const REVIEW_MODES = ['recall', 'flaw', 'apply'];
const MODE_KEYS = {
    recall: 'mathModeRecall',
    flaw: 'mathModeFlaw',
    apply: 'mathModeApply',
};
/** List, extract, edit and review captured math formulas, unit conversions, methods and pitfalls. */
export function MathNotebookPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, notify, t, states = {} }) {
    const [entries, setEntries] = useState([]);
    const [refresh, setRefresh] = useState(0), [query, setQuery] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('all');
    const [bookFilter, setBookFilter] = useState('all'), [lessonFilter, setLessonFilter] = useState('all');
    const [reviewMode, setReviewMode] = useState('recall');
    const [selected, setSelected] = useState([]);
    const [editing, setEditing] = useState(), [expression, setExpression] = useState(''), [example, setExample] = useState(''), [note, setNote] = useState('');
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
            setError(reason instanceof Error ? reason.message : t('mathNoteEmpty')); })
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
        return !!currentSource(books, 'math', source);
    }
    function sourceOf(entry) {
        const preferred = entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter) && isCurrentSource(source))
            ?? entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter))
            ?? entry.sources.find(source => isCurrentSource(source))
            ?? entry.sources[0];
        const book = books?.find(item => item.book.id === preferred.bookId);
        const lesson = book?.index?.lessons.find(item => item.id === preferred.lessonId);
        const resolved = lessonSource(books ?? [], 'math', entry.sources, { bookId: preferred.bookId, lessonId: preferred.lessonId });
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
        const text = `${entry.title} ${entry.expression} ${entry.example} ${entry.note}`.toLocaleLowerCase();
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
            const reply = await actions.command(sessionId, { action: 'update', requestId: requestId(key), id: entry.id, revision: entry.revision, expression, example, note });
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
    const daily = selectMathDailyReviewBatch(entries, states, source => currentSource(books, 'math', source)?.source.indexSha256 ?? false);
    const badges = { unknown: 'wordsUnknown', weak: 'wordsWeak', assisted: 'wordsAssisted', uncertain: 'wordsUncertain', review: 'wordsReview', progress: 'wordsProgress', stable: 'wordsStable' };
    const badgeTone = (status) => status === 'weak' ? css.badgeError : status === 'assisted' || status === 'uncertain' || status === 'review' ? css.badgeWarn : status === 'stable' ? css.badgeSuccess : status === 'progress' ? css.badgeInfo : '';
    async function practiceEntries(recommended = false) {
        if (busy || !startTutoring)
            return;
        if (!recommended && (!group || !sameGroup || !group.current || !group.source.indexSha256))
            return;
        if (recommended && !daily)
            return;
        const selection = recommended
            ? { kind: 'math-notebook', bookId: daily.bookId, lessonId: daily.lessonId, indexSha256: daily.indexSha256, entryIds: daily.entryIds, mode: reviewMode }
            : { kind: 'math-notebook', bookId: group.source.bookId, lessonId: group.source.lessonId, indexSha256: group.source.indexSha256, entryIds: chosen.map(entry => entry.id), mode: reviewMode };
        const key = JSON.stringify(selection);
        if (practice.current?.key !== key)
            practice.current = { key, id: crypto.randomUUID() };
        setBusy(true);
        setError('');
        try {
            await startTutoring(sessionId, selection, practice.current.id);
            practice.current = undefined;
            if (!recommended)
                setSelected([]);
            notify(t('wbSent'), true);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('wordsStale'));
        }
        finally {
            setBusy(false);
        }
    }
    const mdLabels = useMemo(() => ({ code: { copyLabel: t('tbCopy'), copiedLabel: t('tbCopied') }, footnotes: t('tbFootnotes') }), [t]);
    const paged = useProgressiveList(shown, [query, categoryFilter, bookFilter, lessonFilter], 30);
    async function practiceSingleEntry(entry, source) {
        if (busy || !startTutoring || !source.indexSha256)
            return;
        const selection = { kind: 'math-notebook', bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256, entryIds: [entry.id], mode: reviewMode };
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
    return _jsxs("section", { className: css.stack, "aria-label": t('mathNoteTitle'), children: [_jsxs("div", { className: css.between, children: [_jsxs("h2", { children: [t('mathNoteTitle'), " \u00B7 ", entries.length] }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRefresh(value => value + 1), children: t('wbRefresh') })] }), _jsx("p", { className: css.muted, children: t('wordsHint') }), error && _jsx("p", { className: css.notice, role: "alert", children: error }), _jsx("div", { className: css.filters, role: "group", "aria-label": t('mathReviewMode'), children: REVIEW_MODES.map(mode => _jsx(Button, { size: "sm", variant: reviewMode === mode ? 'primary' : 'outline', "aria-pressed": reviewMode === mode, onClick: () => setReviewMode(mode), children: t(MODE_KEYS[mode]) }, mode)) }), daily && startTutoring && _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsxs("strong", { children: [t('wordsDaily'), " \u00B7 ", daily.entryIds.length] }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void practiceEntries(true), children: t('wordsDailyStart') })] }), _jsx("small", { children: t('wordsDailyHelp') })] }), books && _jsx(MathNotebookImport, { books: books.filter(book => book.book.subject === 'math' && book.book.enabled !== false && book.indexState === 'current'), sessionId: sessionId, actions: actions, busy: busy, onImported: () => setRefresh(value => value + 1), notify: notify, t: t }), _jsx("input", { className: css.input, "aria-label": t('mathNoteSearch'), placeholder: t('mathNoteSearch'), value: query, onChange: event => setQuery(event.target.value) }), _jsxs("div", { className: css.filters, role: "group", "aria-label": t('zhCatFilter'), children: [_jsx(Button, { size: "sm", variant: categoryFilter === 'all' ? 'primary' : 'ghost', "aria-pressed": categoryFilter === 'all', onClick: () => setCategoryFilter('all'), children: t('wbAll') }), CATEGORIES.map(category => _jsx(Button, { size: "sm", variant: categoryFilter === category ? 'primary' : 'ghost', "aria-pressed": categoryFilter === category, onClick: () => setCategoryFilter(category), children: t(CATEGORY_KEYS[category]) }, category))] }), bookOptions.length > 0 && _jsxs("div", { className: css.filters, children: [_jsxs("select", { className: css.input, "aria-label": t('wordsBookFilter'), value: bookFilter, onChange: event => { setBookFilter(event.target.value); setLessonFilter('all'); }, children: [_jsx("option", { value: "all", children: t('wordsAllBooks') }), bookOptions.map(([id, title]) => _jsx("option", { value: id, children: title }, id))] }), _jsxs("select", { className: css.input, "aria-label": t('wordsLessonFilter'), value: lessonFilter, onChange: event => setLessonFilter(event.target.value), children: [_jsx("option", { value: "all", children: t('wordsAllLessons') }), lessonOptions.map(([id, title]) => _jsx("option", { value: id, children: title }, id))] })] }), startTutoring && _jsxs("div", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsxs("strong", { children: [t('wordsPractice'), " (", selected.length, " / 10)"] }), selected.length > 0 && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => setSelected([]), children: t('wordsClearSelection') })] }), _jsx("small", { children: t('mathNotePracticeHelp') }), selected.length > 0 && !sameGroup && _jsx("p", { role: "alert", children: t('mathNoteMixed') }), _jsx(Button, { variant: "primary", size: "sm", disabled: busy || !selected.length || !sameGroup || !group?.current || !group.source.indexSha256, onClick: () => void practiceEntries(false), children: t('wordsPractice') })] }), paged.visible.map(entry => {
                const info = sourceOf(entry);
                const status = states[entry.id] ?? 'unknown';
                const isSelected = selected.includes(entry.id);
                const matchesGroup = !group || entry.sources.some(source => source.bookId === group.source.bookId && source.lessonId === group.source.lessonId && isCurrentSource(source));
                const canCheck = isSelected || (selected.length < 10 && info.current && matchesGroup);
                return _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsxs("label", { className: css.filters, children: [_jsx("input", { type: "checkbox", checked: isSelected, disabled: busy || !canCheck, onChange: event => setSelected(previous => event.target.checked ? [...previous, entry.id] : previous.filter(id => id !== entry.id)) }), _jsx("strong", { children: entry.title })] }), _jsxs("div", { className: css.filters, children: [_jsx("span", { className: css.badge, children: t(CATEGORY_KEYS[entry.category]) }), _jsx("span", { className: `${css.badge} ${badgeTone(status)}`, children: t(badges[status]) })] })] }), entry.expression
                            ? _jsx(MarkdownText, { text: entry.expression, omitHtml: true, labels: mdLabels, pathImages: EMPTY_PATH_IMAGES })
                            : _jsx("p", { className: css.muted, children: t('wordsMeaningEmpty') }), entry.example && _jsxs("small", { children: [t('mathExampleLabel'), ": ", entry.example] }), entry.note && _jsx("small", { children: entry.note }), _jsxs("div", { className: css.between, children: [_jsxs("small", { children: [t('wordsSource'), ": ", info.label, !info.current ? ` · ${t('wordsStale')}` : ''] }), openKnowledgeLesson && info.current && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openKnowledgeLesson(sessionId, info.source.bookId, info.source.lessonId), children: t('wbLibrary') })] }), editing === entry.id ? _jsxs("div", { className: css.form, children: [_jsxs("label", { children: [t('mathExpressionLabel'), _jsx("textarea", { rows: 3, maxLength: 1000, value: expression, onChange: event => setExpression(event.target.value) })] }), _jsxs("label", { children: [t('mathExampleLabel'), _jsx("textarea", { rows: 2, maxLength: 1000, value: example, onChange: event => setExample(event.target.value) })] }), _jsxs("label", { children: [t('zhNote'), _jsx("textarea", { rows: 2, maxLength: 1000, value: note, onChange: event => setNote(event.target.value) })] }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void save(entry), children: t('wordsSave') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setEditing(undefined), children: t('wordsCancel') })] })] }) : removing === entry.id ? _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void remove(entry), children: t('wordsRemove') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRemoving(undefined), children: t('wordsCancel') })] }) : _jsxs("div", { className: css.filters, children: [startTutoring && info.current && info.source.indexSha256 && _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void practiceSingleEntry(entry, info.source), children: t('practiceOne') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { setEditing(entry.id); setExpression(entry.expression); setExample(entry.example); setNote(entry.note); }, children: t('wordsEdit') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRemoving(entry.id), children: t('wordsRemove') })] })] }, entry.id);
            }), paged.hasMore && _jsxs("div", { className: css.filters, children: [_jsxs(Button, { size: "sm", variant: "outline", onClick: paged.showMore, children: [t('listShowMore'), " \u00B7 ", paged.visibleCount, "/", paged.total] }), _jsx(Button, { size: "sm", variant: "ghost", onClick: paged.showAll, children: t('listShowAll') })] }), !shown.length && _jsx("p", { className: css.notice, children: t('mathNoteEmpty') })] });
}
function MathNotebookImport({ books, sessionId, actions, busy, onImported, notify, t }) {
    const [open, setOpen] = useState(false);
    const [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState('all');
    const [candidates, setCandidates] = useState([]);
    const [extracted, setExtracted] = useState(false);
    const [checked, setChecked] = useState([]), [loading, setLoading] = useState(false), [error, setError] = useState('');
    const book = books.find(item => item.book.id === bookId) ?? books[0];
    const lessons = book?.index?.lessons ?? [];
    if (!books.length)
        return null;
    async function extract() {
        if (!book || loading)
            return;
        setLoading(true);
        setError('');
        setExtracted(false);
        try {
            const reply = await actions.command(sessionId, { action: 'extract', bookId: book.book.id, ...(lessonId !== 'all' ? { lessonId } : {}) });
            const list = reply.candidates ?? [];
            setCandidates(list);
            setExtracted(true);
            setChecked(list.filter(item => !item.alreadySaved).slice(0, 50).map(item => `${item.category}:${item.title}`));
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('mathNoteCandidatesEmpty'));
        }
        finally {
            setLoading(false);
        }
    }
    async function importSelected() {
        const items = candidates.filter(item => checked.includes(`${item.category}:${item.title}`)).slice(0, 50);
        if (!items.length || loading)
            return;
        setLoading(true);
        setError('');
        try {
            await actions.command(sessionId, {
                action: 'add-batch',
                requestId: crypto.randomUUID(),
                items: items.map(item => ({ title: item.title, category: item.category, expression: item.expression, example: item.example, source: item.source })),
            });
            notify(t('wordsSave'), true);
            setCandidates([]);
            setChecked([]);
            setOpen(false);
            onImported();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('wordsStale'));
        }
        finally {
            setLoading(false);
        }
    }
    return _jsxs("details", { className: css.card, open: open, onToggle: event => setOpen(event.currentTarget.open), children: [_jsx("summary", { children: _jsx("strong", { children: t('mathNoteImport') }) }), _jsxs("div", { className: css.stack, children: [_jsx("small", { children: t('mathNoteImportHelp') }), error && _jsx("p", { role: "alert", children: error }), _jsxs("div", { className: css.filters, children: [_jsx("select", { className: css.input, "aria-label": t('mathNoteImportBook'), value: book?.book.id ?? '', onChange: event => { setBookId(event.target.value); setLessonId('all'); setCandidates([]); setExtracted(false); }, children: books.map(item => _jsx("option", { value: item.book.id, children: item.book.title }, item.book.id)) }), _jsxs("select", { className: css.input, "aria-label": t('wordsImportLesson'), value: lessonId, onChange: event => { setLessonId(event.target.value); setCandidates([]); setExtracted(false); }, children: [_jsx("option", { value: "all", children: t('wordsAllLessons') }), lessons.map(lesson => _jsx("option", { value: lesson.id, children: lesson.title }, lesson.id))] }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy || loading, onClick: () => void extract(), children: t('mathNoteExtract') })] }), extracted && !candidates.length && _jsx("p", { className: css.muted, role: "status", children: t('mathNoteCandidatesEmpty') }), candidates.length > 0 && _jsxs("div", { className: css.stack, children: [candidates.map(item => {
                                const key = `${item.category}:${item.title}`;
                                const isChecked = checked.includes(key);
                                return _jsxs("label", { className: css.filters, children: [_jsx("input", { type: "checkbox", checked: isChecked, disabled: loading || (!isChecked && checked.length >= 50), onChange: event => setChecked(previous => event.target.checked ? [...previous, key] : previous.filter(id => id !== key)) }), _jsxs("span", { children: [_jsx("strong", { children: item.title }), " \u00B7 ", t(CATEGORY_KEYS[item.category]), item.expression ? ` · ${item.expression.slice(0, 60)}` : '', item.alreadySaved ? ` (${t('wordsAlreadySaved')})` : ''] })] }, key);
                            }), _jsxs(Button, { size: "sm", variant: "primary", disabled: busy || loading || !checked.length, onClick: () => void importSelected(), children: [t('mathNoteImportSelected'), " (", checked.length, ")"] })] })] })] });
}
//# sourceMappingURL=math-notebook-panel.js.map