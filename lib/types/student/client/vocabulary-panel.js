import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Workbench vocabulary notebook; review material reaches the tutor only through a real answer. */
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { knowledgeAddress } from "./resource.js";
import css from './workbench.module.css';
/** List, edit and review captured terms; only an actual tutor answer becomes evidence. */
export function VocabularyPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, notify, t }) {
    const [entries, setEntries] = useState([]);
    const [refresh, setRefresh] = useState(0), [query, setQuery] = useState('');
    const [bookFilter, setBookFilter] = useState('all'), [lessonFilter, setLessonFilter] = useState('all');
    const [selected, setSelected] = useState([]);
    const [editing, setEditing] = useState(), [meaning, setMeaning] = useState(''), [reading, setReading] = useState('');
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
        void actions.command(sessionId, { action: 'list' }).then(reply => { if (alive)
            setEntries(reply.entries ?? []); }).catch(reason => { if (alive)
            setError(reason instanceof Error ? reason.message : t('wordsEmpty')); }).finally(() => { if (alive)
            setBusy(false); });
        return () => { alive = false; };
    }, [visible, active, refresh, sessionId]);
    function requestId(key) {
        if (!requests.current.has(key))
            requests.current.set(key, crypto.randomUUID());
        return requests.current.get(key);
    }
    function isCurrentSource(source) {
        const book = books?.find(item => item.book.id === source.bookId);
        const page = book?.pages.find(item => item.id === source.pageId);
        return !!book && book.book.enabled !== false && !!page && page.status === 'confirmed' && page.contentSha256 === source.contentSha256 && (!source.indexSha256 || book.indexState === 'current' && book.index?.review.candidateSha256 === source.indexSha256);
    }
    function sourceOf(entry) {
        const preferred = entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter) && isCurrentSource(source))
            ?? entry.sources.find(source => (bookFilter === 'all' || source.bookId === bookFilter) && (lessonFilter === 'all' || source.lessonId === lessonFilter))
            ?? entry.sources.find(source => isCurrentSource(source))
            ?? entry.sources[0];
        const book = books?.find(item => item.book.id === preferred.bookId);
        const lesson = book?.index?.lessons.find(item => item.id === preferred.lessonId);
        return { source: preferred, book, current: isCurrentSource(preferred), label: [book?.book.title ?? preferred.bookId, lesson?.title ?? preferred.lessonId].join(' · ') };
    }
    const bookOptions = [...new Map(entries.flatMap(entry => entry.sources.map(source => [source.bookId, books?.find(item => item.book.id === source.bookId)?.book.title ?? source.bookId]))).entries()];
    const lessonOptions = [...new Map(entries.flatMap(entry => entry.sources.filter(source => bookFilter === 'all' || source.bookId === bookFilter).map(source => {
            const book = books?.find(item => item.book.id === source.bookId);
            const lesson = book?.index?.lessons.find(item => item.id === source.lessonId);
            return [source.lessonId, lesson?.title ?? source.lessonId];
        }))).entries()];
    const shown = entries.filter(entry => {
        const text = `${entry.term} ${entry.meaning} ${entry.reading}`.toLocaleLowerCase();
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
    const sameGroup = !!group && chosen.every(entry => entry.sources.some(source => source.bookId === group.source.bookId && source.lessonId === group.source.lessonId && source.indexSha256 === group.source.indexSha256 && isCurrentSource(source)));
    async function save(entry) {
        if (busy)
            return;
        const key = `update:${entry.id}:${entry.revision}`;
        setBusy(true);
        setError('');
        try {
            const reply = await actions.command(sessionId, { action: 'update', requestId: requestId(key), id: entry.id, revision: entry.revision, meaning, reading });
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
    async function practiceWords() {
        if (!startTutoring || !group || !sameGroup || !group.current || !group.source.indexSha256)
            return;
        const selection = { kind: 'vocabulary', bookId: group.source.bookId, lessonId: group.source.lessonId, indexSha256: group.source.indexSha256, entryIds: selected };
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
    return _jsxs("div", { className: css.stack, children: [_jsxs("div", { className: css.between, children: [_jsx("h2", { children: t('wordsTitle') }), _jsxs("div", { className: css.filters, children: [_jsx("small", { children: t('wordsCount').replace('{n}', String(entries.length)) }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRefresh(value => value + 1), children: t('wbRefresh') })] })] }), _jsx("p", { className: css.muted, children: t('wordsHint') }), error && _jsx("p", { role: "alert", className: css.notice, children: error }), _jsx("input", { className: css.input, type: "search", "aria-label": t('wordsSearch'), placeholder: t('wordsSearch'), value: query, onChange: event => setQuery(event.target.value) }), bookOptions.length > 0 && _jsxs("div", { className: css.filters, children: [_jsxs("select", { "aria-label": t('wordsBookFilter'), value: bookFilter, onChange: event => { setBookFilter(event.target.value); setLessonFilter('all'); }, children: [_jsx("option", { value: "all", children: t('wordsAllBooks') }), bookOptions.map(([id, title]) => _jsx("option", { value: id, children: title }, id))] }), _jsxs("select", { "aria-label": t('wordsLessonFilter'), value: lessonFilter, onChange: event => setLessonFilter(event.target.value), children: [_jsx("option", { value: "all", children: t('wordsAllLessons') }), lessonOptions.map(([id, title]) => _jsx("option", { value: id, children: title }, id))] })] }), busy && !entries.length && _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('wordsTitle'), children: _jsx("span", {}) }), !entries.length && !busy && _jsx("p", { className: css.notice, children: t('wordsEmpty') }), shown.map(entry => {
                const source = sourceOf(entry);
                return _jsxs("article", { className: css.card, children: [_jsxs("div", { className: css.between, children: [_jsxs("label", { children: [_jsx("input", { type: "checkbox", "aria-label": t('wordsSelect'), checked: selected.includes(entry.id), disabled: busy || (!selected.includes(entry.id) && selected.length >= 10), onChange: event => setSelected(previous => event.target.checked ? [...previous, entry.id] : previous.filter(id => id !== entry.id)) }), " ", _jsx("strong", { children: entry.term }), entry.reading && _jsxs("small", { children: [" /", entry.reading, "/"] })] }), _jsx("small", { children: source.label })] }), editing === entry.id ? _jsxs("form", { className: css.form, onSubmit: event => { event.preventDefault(); void save(entry); }, children: [_jsxs("label", { children: [t('wordsMeaning'), _jsx("textarea", { rows: 3, maxLength: 1000, value: meaning, disabled: busy, onChange: event => setMeaning(event.target.value) })] }), _jsxs("label", { children: [t('wordsReading'), _jsx("input", { maxLength: 120, value: reading, disabled: busy, onChange: event => setReading(event.target.value) })] }), _jsxs("div", { className: css.between, children: [_jsx(Button, { size: "sm", type: "submit", disabled: busy, children: t('wordsSave') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setEditing(undefined), children: t('wordsCancel') })] })] }) : _jsxs(_Fragment, { children: [_jsx("p", { children: entry.meaning || t('wordsMeaningEmpty') }), source.source.sentence && _jsxs("small", { children: [t('wordsSentence'), ": ", source.source.sentence] }), _jsxs("small", { className: css.muted, children: [t('wordsCapturedAt'), " \u00B7 ", new Date(entry.createdAt).toLocaleString()] }), entry.note && _jsx("small", { children: entry.note }), !source.current && _jsx("p", { role: "status", className: css.notice, children: t('wordsStale') }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { setEditing(entry.id); setMeaning(entry.meaning); setReading(entry.reading); }, children: t('wordsEdit') }), openKnowledgeLesson && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => openKnowledgeLesson(sessionId, source.source.bookId, source.source.lessonId), children: t('wordsSource') }), removing === entry.id ? _jsxs(_Fragment, { children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void remove(entry), children: t('wordsRemove') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRemoving(undefined), children: t('wordsCancel') })] }) : _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRemoving(entry.id), children: t('wordsRemove') })] })] })] }, entry.id);
            }), chosen.length > 0 && _jsxs("section", { className: css.card, children: [_jsx("p", { children: t('wordsPracticeHelp') }), group && sameGroup && _jsx("small", { className: css.muted, children: t('wordsSameLessonOnly').replace('{lesson}', group.label) }), !sameGroup || !group?.current || !group.source.indexSha256 ? _jsx("p", { role: "status", children: t('wordsMixed') }) : null, _jsxs("div", { className: css.between, children: [_jsxs(Button, { disabled: busy || !startTutoring || !sameGroup || !group?.current || !group.source.indexSha256, onClick: () => void practiceWords(), children: [t('wordsPractice'), " \u00B7 ", selected.length] }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setSelected([]), children: t('wordsClearSelection') })] })] })] });
}
//# sourceMappingURL=vocabulary-panel.js.map