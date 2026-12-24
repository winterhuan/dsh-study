import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Shared textbook candidate importer and compact filter/action controls for subject notebook panels. */
import { Fragment, useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './workbench.module.css';
/** Parameterized textbook extraction and batch-import dialog shared across subject notebooks. */
export function NotebookImporter({ books, subject, busy, shell, hideWhenEmpty, requireBookChoice, closeOnSave, countStyle = 'dot', keyOf, extract, save, onImported, renderCandidate, labels, t, }) {
    const available = books?.filter(book => book.book.subject === subject && book.book.enabled !== false && book.indexState === 'current') ?? [];
    const [open, setOpen] = useState(false), [bookId, setBookId] = useState(''), [lessonId, setLessonId] = useState('');
    const [candidates, setCandidates] = useState([]), [extracted, setExtracted] = useState(false);
    const [working, setWorking] = useState(false), [error, setError] = useState('');
    const generation = useRef(0), receipt = useRef(undefined);
    useEffect(() => () => { generation.current++; }, []);
    if (hideWhenEmpty && !available.length)
        return null;
    const book = available.find(item => item.book.id === bookId) ?? (requireBookChoice ? undefined : available[0]);
    const lessons = book?.index?.lessons ?? [];
    const selected = candidates.filter(item => item.checked);
    const reset = () => { generation.current++; setCandidates([]); setExtracted(false); setWorking(false); setError(''); receipt.current = undefined; };
    async function runExtract() {
        if (!book || working)
            return;
        const version = ++generation.current;
        setWorking(true);
        setError('');
        setExtracted(false);
        try {
            const list = await extract(book.book.id, lessonId || undefined);
            if (generation.current !== version)
                return;
            let autoCount = 0;
            setCandidates(list.map(item => ({ ...item, checked: !item.alreadySaved && autoCount++ < 50 })));
            setExtracted(true);
            receipt.current = undefined;
        }
        catch (reason) {
            if (generation.current === version)
                setError(reason instanceof Error ? reason.message : (labels.errorFallback ?? t('wordsStale')));
        }
        finally {
            if (generation.current === version)
                setWorking(false);
        }
    }
    async function runSave() {
        if (working || !selected.length || selected.length > 50)
            return;
        const items = selected.slice(0, 50), key = JSON.stringify(items), version = generation.current;
        if (receipt.current?.key !== key)
            receipt.current = { key, id: crypto.randomUUID() };
        setWorking(true);
        setError('');
        try {
            await save(items, receipt.current.id);
            if (generation.current !== version)
                return;
            receipt.current = undefined;
            if (closeOnSave) {
                setCandidates([]);
                setExtracted(false);
                setOpen(false);
            }
            else
                setCandidates(prev => prev.map(item => item.checked ? { ...item, checked: false, alreadySaved: true } : item));
            onImported();
        }
        catch (reason) {
            if (generation.current === version)
                setError(reason instanceof Error ? reason.message : t('wordsStale'));
        }
        finally {
            if (generation.current === version)
                setWorking(false);
        }
    }
    const bookSelect = _jsxs("select", { className: requireBookChoice ? undefined : css.input, "aria-label": requireBookChoice ? undefined : labels.bookLabel, value: book?.book.id ?? '', disabled: working, onChange: e => { reset(); setBookId(e.target.value); setLessonId(''); }, children: [requireBookChoice && _jsx("option", { value: "", children: t('wordsChooseBook') }), available.map(item => _jsx("option", { value: item.book.id, children: item.book.title }, item.book.id))] });
    const lessonSelect = _jsxs("select", { className: requireBookChoice ? undefined : css.input, "aria-label": requireBookChoice ? undefined : t('wordsImportLesson'), value: lessonId, disabled: working, onChange: e => { reset(); setLessonId(e.target.value); }, children: [_jsx("option", { value: "", children: t('wordsAllLessons') }), lessons.map(item => _jsx("option", { value: item.id, children: item.title }, item.id))] });
    const extractBtn = _jsx(Button, { size: "sm", variant: "outline", disabled: working || busy || !book, onClick: () => void runExtract(), children: labels.extract });
    const body = _jsxs(_Fragment, { children: [_jsx("p", { className: css.muted, children: labels.help }), requireBookChoice ? _jsxs(_Fragment, { children: [_jsxs("label", { children: [labels.bookLabel, bookSelect] }), _jsxs("label", { children: [t('wordsImportLesson'), lessonSelect] }), _jsx("div", { children: extractBtn })] }) : _jsxs("div", { className: css.filters, children: [bookSelect, lessonSelect, extractBtn] }), error && _jsx("p", { role: "alert", className: requireBookChoice ? css.notice : undefined, children: error }), extracted && !candidates.length && _jsx("p", { className: css.notice, role: "status", children: labels.empty }), candidates.length > 0 && _jsxs("div", { className: css.stack, children: [candidates.map((item, index) => _jsx(Fragment, { children: renderCandidate(item, {
                            checked: item.checked,
                            disabled: working || (!item.checked && selected.length >= 50),
                            toggle: next => setCandidates(prev => prev.map((v, at) => at === index ? { ...v, checked: next } : v)),
                            update: patch => setCandidates(prev => prev.map((v, at) => at === index ? { ...v, ...patch } : v)),
                        }) }, keyOf(item))), _jsx(Button, { size: "sm", variant: "primary", disabled: working || busy || !selected.length, onClick: () => void runSave(), children: countStyle === 'parens' ? `${labels.importSelected} (${selected.length})` : `${labels.importSelected} · ${selected.length}` })] })] });
    return shell === 'toggle'
        ? _jsxs("section", { className: css.section, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy || working, onClick: () => setOpen(v => !v), children: labels.title }), open && _jsx("div", { className: css.card, children: body })] })
        : _jsxs("details", { className: css.card, ...(closeOnSave ? { open, onToggle: e => setOpen(e.currentTarget.open) } : {}), children: [_jsx("summary", { children: labels.title }), _jsx("div", { className: requireBookChoice ? css.form : css.stack, children: body })] });
}
/** Shared textbook and lesson filter select pair for notebook panels. */
export function NotebookBookLessonFilters({ bookOptions, lessonOptions, bookFilter, lessonFilter, onBookChange, onLessonChange, t, className }) {
    if (!bookOptions.length)
        return null;
    return _jsxs(_Fragment, { children: [_jsxs("select", { className: className, "aria-label": t('wordsBookFilter'), value: bookFilter, onChange: e => onBookChange(e.target.value), children: [_jsx("option", { value: "all", children: t('wordsAllBooks') }), bookOptions.map(([id, title]) => _jsx("option", { value: id, children: title }, id))] }), _jsxs("select", { className: className, "aria-label": t('wordsLessonFilter'), value: lessonFilter, onChange: e => onLessonChange(e.target.value), children: [_jsx("option", { value: "all", children: t('wordsAllLessons') }), lessonOptions.map(([id, title]) => _jsx("option", { value: id, children: title }, id))] })] });
}
/** Inline two-step delete confirmation button pair for notebook entries. */
export function NotebookRemoveButton({ confirming, busy, confirmVariant = 'primary', onRequest, onConfirm, onCancel, t }) {
    return confirming
        ? _jsxs(_Fragment, { children: [_jsx(Button, { size: "sm", variant: confirmVariant, disabled: busy, onClick: onConfirm, children: t('wordsRemove') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: onCancel, children: t('wordsCancel') })] })
        : _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: onRequest, children: t('wordsRemove') });
}
/** Progressive list "Show more / Show all" footer shared across notebook panels. */
export function ProgressiveListFooter({ paged, t }) {
    if (!paged.hasMore)
        return null;
    return _jsxs("div", { className: css.filters, children: [_jsxs(Button, { size: "sm", variant: "outline", onClick: paged.showMore, children: [t('listShowMore'), " \u00B7 ", paged.visibleCount, "/", paged.total] }), _jsx(Button, { size: "sm", variant: "ghost", onClick: paged.showAll, children: t('listShowAll') })] });
}
//# sourceMappingURL=notebook-importer.js.map