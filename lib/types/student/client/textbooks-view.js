import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Workspace textbook library with durable remote saves and retained local proofreading drafts. */
import { useEffect, useRef, useState } from 'react';
import { Button, MarkdownText } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { readFileAsBase64 } from "./client-utils.js";
import css from './textbooks.module.css';
const noHiddenBooks = [];
const SUBJECTS = ['math', 'chinese', 'english', 'other'];
const statusKeys = { received: 'tbReceived', queued: 'tbQueued', parsing: 'tbParsing', review: 'tbReview', confirmed: 'tbConfirmed', failed: 'tbFailed' };
const processingKeys = { queued: 'tbQueued', reviewing: 'tbReviewing', generating: 'tbGenerating', checking: 'tbChecking', ready: 'tbReady', 'needs-correction': 'tbNeedsCorrection', budget: 'tbBudget', uncertain: 'tbUncertain', failed: 'tbProcessFailed', stale: 'tbStale' };
function useVisiblePoll(enabled, intervalMs, immediate, task, onError, deps) {
    useEffect(() => {
        if (!enabled)
            return;
        let disposed = false, inFlight = false, timer;
        async function tick() {
            if (!disposed && !inFlight && (typeof document === 'undefined' || !document.hidden)) {
                inFlight = true;
                try {
                    await task();
                }
                catch (reason) {
                    if (!disposed)
                        onError(reason);
                }
                finally {
                    inFlight = false;
                }
            }
            if (!disposed)
                timer = setTimeout(() => void tick(), intervalMs);
        }
        if (immediate)
            void tick();
        else
            timer = setTimeout(() => void tick(), intervalMs);
        return () => { disposed = true; if (timer)
            clearTimeout(timer); };
    }, deps);
}
/** Import pages, proofread text and manage paired devices. */
export function TextbookLibrary({ api, t, scope, pairing, hiddenBookIds = noHiddenBooks }) {
    const [books, setBooks] = useState([]);
    const [loadedBook, setBook] = useState(undefined);
    const book = loadedBook && !hiddenBookIds.includes(loadedBook.id) ? loadedBook : undefined;
    const [pages, setPages] = useState([]);
    const [processing, setProcessing] = useState(undefined);
    const [taskSessions, setTaskSessions] = useState(undefined);
    const [selected, setSelected] = useState(undefined);
    const [draft, setDraft] = useState('');
    const [position, setPosition] = useState(1);
    const [printed, setPrinted] = useState('');
    const [candidate, setCandidate] = useState(false);
    const [baseRevision, setBaseRevision] = useState(0);
    const [image, setImage] = useState('');
    const [assets, setAssets] = useState({});
    const [devices, setDevices] = useState([]);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [showExcluded, setShowExcluded] = useState(false);
    const generation = useRef(0);
    const refreshGeneration = useRef(0);
    const devicesGeneration = useRef(0);
    const lastBooksJson = useRef('');
    const lastBookJson = useRef('');
    const lastDevicesJson = useRef('');
    const page = selected?.page && !hiddenBookIds.includes(selected.page.bookId) ? selected.page : undefined;
    const draftKey = (pageId) => `student:textbook:${scope}:${pageId}`;
    async function run(action) {
        setBusy(true);
        setError('');
        try {
            await action();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('networkError'));
        }
        finally {
            setBusy(false);
        }
    }
    const setIfChanged = (ref, value, setter) => {
        const json = JSON.stringify(value);
        if (json !== ref.current) {
            ref.current = json;
            setter();
        }
    };
    async function refreshDevices(revoke) {
        const current = ++devicesGeneration.current, next = await api.devices(revoke);
        if (current === devicesGeneration.current)
            setIfChanged(lastDevicesJson, next, () => setDevices(next));
    }
    async function refreshTaskSessions() {
        const next = await api.taskSessions();
        setTaskSessions(next);
    }
    async function refresh(bookId = book?.id) {
        const current = ++refreshGeneration.current, catalog = await api.command({ action: 'list' });
        if (current !== refreshGeneration.current)
            return;
        const nextBooks = catalog.books ?? [];
        setIfChanged(lastBooksJson, nextBooks, () => setBooks(nextBooks));
        if (!bookId || hiddenBookIds.includes(bookId))
            bookId = nextBooks.find(item => !hiddenBookIds.includes(item.id))?.id;
        if (bookId) {
            const reply = await api.command({ action: 'book', bookId });
            if (current !== refreshGeneration.current)
                return;
            setIfChanged(lastBookJson, { book: reply.book, pages: reply.pages ?? [], processing: reply.processing }, () => { setBook(reply.book); setPages(reply.pages ?? []); setProcessing(reply.processing); });
        }
        else if (lastBookJson.current !== '') {
            lastBookJson.current = '';
            setBook(undefined);
            setPages([]);
            setProcessing(undefined);
        }
    }
    const exec = (cmd, reloadPage) => void run(async () => { await api.command(cmd); if (reloadPage)
        await choose(reloadPage); await refresh(); });
    useEffect(() => {
        generation.current += 1;
        void run(async () => { await refresh(); });
    }, [hiddenBookIds]);
    useVisiblePoll(!busy && !!book, 5000, false, () => refresh(book.id), reason => setError(String(reason)), [busy, book?.id, hiddenBookIds]);
    useVisiblePoll(true, 3000, true, () => refreshDevices(), reason => setError(reason instanceof Error ? reason.message : t('networkError')), []);
    useEffect(() => () => { generation.current += 1; refreshGeneration.current += 1; devicesGeneration.current += 1; }, []);
    async function choose(item) {
        const current = ++generation.current;
        const reply = await api.command({ action: 'page', bookId: item.bookId, pageId: item.id });
        if (generation.current !== current)
            return;
        setSelected(reply);
        setCandidate(false);
        setImage('');
        setAssets({});
        let saved;
        try {
            const retained = window.localStorage.getItem(draftKey(item.id));
            saved = retained ? JSON.parse(retained) : undefined;
        }
        catch {
            saved = undefined;
        }
        setDraft(saved?.markdown ?? reply.markdown ?? '');
        setPosition(saved?.position ?? reply.page.position);
        setPrinted(saved?.printed ?? reply.page.printedPage);
        setCandidate(saved?.candidate ?? false);
        setBaseRevision(saved?.revision ?? reply.page.revision);
        const original = await api.image(item.bookId, item.id, 'original', 0, false, reply.page.revision);
        if (generation.current !== current)
            return;
        setImage(`data:${original.mediaType};base64,${original.data}`);
        const pictures = {};
        for (const [isCandidate, content] of [[false, reply.page?.content], [true, reply.page?.candidate]]) {
            for (const [index, asset] of (content?.assets ?? []).entries()) {
                const value = await api.image(item.bookId, item.id, 'asset', index, isCandidate, reply.page.revision);
                pictures[`../assets/${asset.path.split('/').at(-1)}`] = `data:${value.mediaType};base64,${value.data}`;
            }
        }
        if (generation.current === current)
            setAssets(pictures);
    }
    function retain(value = draft, order = position, printedPage = printed, useCandidate = candidate, revision = baseRevision) {
        if (!page)
            return;
        try {
            window.localStorage.setItem(draftKey(page.id), JSON.stringify({ markdown: value, position: order, printed: printedPage, candidate: useCandidate, revision }));
        }
        catch { /* ignore storage quota failures */ }
    }
    function edit(value) { setDraft(value); retain(value); }
    async function save(confirm) {
        if (!page)
            return;
        const reply = await api.command({ action: 'edit', bookId: page.bookId, pageId: page.id, revision: baseRevision, markdown: draft, position, printedPage: printed, confirm, useCandidate: candidate });
        window.localStorage.removeItem(draftKey(page.id));
        setSelected(reply);
        setCandidate(false);
        setBaseRevision(reply.page.revision);
        await refresh(page.bookId);
    }
    const activePages = pages.filter(item => !item.excluded);
    const total = Math.max(book?.expectedPages ?? 0, activePages.length);
    const percent = total ? Math.floor(activePages.filter(item => item.status === 'confirmed' && item.content).length / total * 100) : 0;
    const mdProps = { omitHtml: true, labels: { code: { copyLabel: t('tbCopy'), copiedLabel: t('tbCopied') }, footnotes: t('tbFootnotes') }, pathImages: { resolve: (value) => assets[value] } };
    const schoolYearFields = (value) => _jsxs(_Fragment, { children: [_jsxs("label", { children: [t('tbGrade'), _jsx("input", { name: "grade", type: "number", min: 1, max: 12, defaultValue: value?.grade ?? '' })] }), _jsxs("label", { children: [t('tbSemester'), _jsx("input", { name: "semester", maxLength: 200, defaultValue: value?.semester ?? '' })] })] });
    const subjectSelect = (defaultValue) => _jsxs("label", { children: [t('tbSubject'), _jsx("select", { name: "subject", defaultValue: defaultValue, children: SUBJECTS.map(subject => _jsx("option", { value: subject, children: t(subject) }, subject)) })] });
    return _jsxs("section", { className: `${css.root} study-surface`, "aria-labelledby": "student-textbook-import", children: [_jsxs("header", { className: css.heading, children: [_jsxs("div", { children: [_jsx("h2", { id: "student-textbook-import", children: t('menuManageBooks') }), _jsx("p", { children: t('tbManageHint') })] }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { void run(async () => { await refresh(); await refreshDevices(); }); }, children: t('tbRefresh') })] }), error && _jsx("p", { role: "alert", children: error }), _jsxs("details", { className: css.import, children: [_jsx("summary", { children: t('tbCreate') }), _jsx("p", { children: t('tbHelp') }), _jsxs("form", { onSubmit: event => {
                            event.preventDefault();
                            const form = event.currentTarget;
                            const data = new FormData(form);
                            void run(async () => { const result = await api.command({ action: 'create', id: crypto.randomUUID(), title: String(data.get('title')), grade: Number(data.get('grade')) || undefined, semester: String(data.get('semester')).trim() || undefined, subject: String(data.get('subject')), expectedPages: data.get('count') ? Number(data.get('count')) : null }); form.reset(); await refresh(result.book.id); });
                        }, children: [_jsxs("label", { children: [t('tbBookName'), _jsx("input", { name: "title", required: true, maxLength: 200 })] }), subjectSelect('other'), schoolYearFields(), _jsxs("label", { children: [t('tbPageCount'), _jsx("input", { name: "count", type: "number", min: 1, max: 2000 })] }), _jsx(Button, { variant: "primary", type: "submit", disabled: busy, children: t('tbCreate') })] })] }), _jsxs("div", { className: css.layout, children: [_jsxs("nav", { className: css.books, "aria-label": t('tbMyBooks'), children: [_jsx("h3", { children: t('tbMyBooks') }), books.filter(item => !hiddenBookIds.includes(item.id)).map(item => _jsxs("button", { type: "button", disabled: busy, "aria-label": item.title, "aria-pressed": book?.id === item.id, onClick: () => { generation.current++; setSelected(undefined); setShowExcluded(false); void run(() => refresh(item.id)); }, children: [_jsx("span", { className: css.cover, "data-subject": item.subject, children: t(item.subject) }), _jsxs("span", { children: [item.title, _jsxs("small", { children: [item.expectedPages ?? '—', " ", t('tbPage')] })] })] }, item.id))] }), _jsxs("div", { className: css.detail, children: [!book && busy && _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('tbRefresh'), children: _jsx("span", {}) }), book && _jsxs("section", { children: [_jsx("h3", { children: book.title }), _jsx("div", { className: css.progress, role: "progressbar", "aria-label": t('tbProofreading'), "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": percent, children: _jsx("span", { style: { width: percent + '%' } }) }), _jsxs("p", { className: css.progressLabel, children: [t('tbProofreading'), " ", _jsxs("span", { children: [percent, "%"] })] }), _jsx("div", { className: css.metrics, children: ['confirmed', 'review', 'received'].map(status => _jsxs("div", { children: [_jsx("span", { children: t(statusKeys[status]) }), _jsx("strong", { children: activePages.filter(item => item.status === status).length })] }, status)) }), _jsxs("details", { children: [_jsx("summary", { children: t('tbProcessingDetails') }), _jsx("p", { children: t('tbProcessingHelp') }), _jsx("p", { role: "status", children: Object.entries(statusKeys).map(([status, key]) => `${t(key)} ${pages.filter(item => !item.excluded && item.status === status).length}`).join(' · ') }), _jsx("p", { children: t('tbSessionHelp') }), _jsxs("details", { onToggle: event => { if (event.currentTarget.open && taskSessions === undefined)
                                                    void run(refreshTaskSessions); }, children: [_jsx("summary", { children: t('tbTaskHistory') }), taskSessions?.length ? _jsx("ol", { className: css.pages, children: taskSessions.map(task => _jsxs("li", { children: [_jsx(Button, { size: "sm", variant: "outline", onClick: () => { void run(() => api.openSession(task.id)); }, children: task.title || task.id }), _jsx("small", { children: new Date(task.createdAt).toLocaleString() })] }, task.id)) }) : taskSessions ? _jsx("p", { children: t('tbNoTaskHistory') }) : busy ? _jsx("div", { className: css.loading, "aria-busy": "true", children: _jsx("span", {}) }) : null, _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => { void run(refreshTaskSessions); }, children: t('tbRefresh') })] }), book.organization && _jsx("p", { role: "status", children: book.organization.message }), processing && _jsxs("p", { role: "status", children: [t(processingKeys[processing.state]), " \u00B7 ", processing.completedPages, " / ", processing.totalPages, processing.message && ` · ${processing.message}`] }), processing?.sessionId && _jsxs(Button, { size: "sm", variant: "outline", onClick: () => { void run(() => api.openSession(processing.sessionId)); }, children: [t('tbKnowledgeSession'), " \u00B7 ", t('tbPage'), " ", processing.pagePosition] })] }), _jsx("div", { className: css.actions, children: _jsx(Button, { variant: "primary", disabled: busy || !!processing && ['queued', 'reviewing', 'generating', 'checking'].includes(processing.state), onClick: () => exec({ action: 'process', bookId: book.id, requestId: crypto.randomUUID(), retryUncertain: processing?.state === 'uncertain' }), children: t(processing?.state === 'uncertain' ? 'tbRetryUncertain' : 'tbProcess') }) }), _jsxs("details", { children: [_jsx("summary", { children: t('tbConfigure') }), _jsxs("p", { children: [pages.filter(item => !item.excluded).length, " / ", book.expectedPages ?? '—', " \u00B7 ", book.confirmedAt ? t('tbComplete') : t('tbIncomplete')] }), _jsxs("form", { onSubmit: event => { event.preventDefault(); const data = new FormData(event.currentTarget), count = data.get('count'); exec({ action: 'configure', bookId: book.id, revision: book.revision, title: String(data.get('title')), grade: Number(data.get('grade')) || null, semester: String(data.get('semester')).trim() || null, subject: String(data.get('subject')), expectedPages: count ? Number(count) : null }); }, children: [_jsxs("label", { children: [t('tbBookName'), _jsx("input", { name: "title", required: true, maxLength: 200, defaultValue: book.title })] }), subjectSelect(book.subject), schoolYearFields(book), _jsxs("label", { children: [t('tbPageCount'), _jsx("input", { name: "count", type: "number", min: 1, max: 2000, defaultValue: book.expectedPages ?? '' })] }), _jsx(Button, { size: "sm", type: "submit", disabled: busy, children: t('tbSave') })] }, `${book.id}:${book.revision}`)] }), _jsxs("div", { className: css.actions, children: [_jsxs("label", { children: [t('tbUpload'), _jsx("input", { type: "file", accept: "image/jpeg,image/png,image/webp", multiple: true, disabled: busy, onChange: event => {
                                                            const files = Array.from(event.currentTarget.files ?? []);
                                                            event.currentTarget.value = '';
                                                            void run(async () => {
                                                                let next = Math.max(0, ...pages.map(item => item.position)) + 1;
                                                                for (const file of files) {
                                                                    if (file.size > 20 * 1024 * 1024)
                                                                        throw new Error(t('tbPhotoSize'));
                                                                    await api.upload({ bookId: book.id, pageId: crypto.randomUUID(), position: next++, printedPage: '', requestId: crypto.randomUUID(), data: await readFileAsBase64(file) });
                                                                }
                                                                await refresh();
                                                            });
                                                        } })] }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy || !pages.some(item => !item.excluded && (item.status === 'received' || item.status === 'failed')), onClick: () => { void run(async () => { for (const item of pages.filter(item => !item.excluded && (item.status === 'received' || item.status === 'failed')))
                                                    await api.command({ action: 'queue', bookId: book.id, pageId: item.id, revision: item.revision, requestId: crypto.randomUUID() }); await refresh(); }); }, children: t('tbParsePending') })] }), _jsxs("details", { children: [_jsx("summary", { children: t('tbConfirmBook') }), _jsx("p", { children: t('tbCompleteHelp') }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => exec({ action: 'complete', bookId: book.id, revision: book.revision }), children: t('tbConfirmBook') })] }), _jsx("h3", { children: t('tbPages') }), pages.some(item => item.excluded) && _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: showExcluded, onChange: e => setShowExcluded(e.currentTarget.checked) }), t('tbShowExcluded'), " (", pages.filter(item => item.excluded).length, ")"] }), _jsx("ol", { className: css.pages, children: pages.filter(item => showExcluded || !item.excluded).map(item => _jsxs("li", { children: [_jsxs(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { void run(() => choose(item)); }, children: [item.position, " \u00B7 ", item.printedPage || t('tbUnnumbered'), " \u00B7 ", t(item.excluded ? 'tbExcluded' : statusKeys[item.status])] }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => exec({ action: 'exclude', bookId: item.bookId, pageId: item.id, revision: item.revision, excluded: !item.excluded }), children: t(item.excluded ? 'tbRestore' : 'tbExclude') }), item.job?.sessionId ? _jsx(Button, { size: "sm", variant: "ghost", onClick: () => { void run(() => api.openSession(item.job.sessionId)); }, children: t('tbOpenSession') }) : item.job && !['queued', 'received'].includes(item.status) && _jsx("span", { children: t('tbLegacySession') }), item.job && _jsxs("small", { children: [" \u00B7 ", item.job.model.provider, " / ", item.job.model.model, item.job.startedAt && _jsxs(_Fragment, { children: [" \u00B7 ", t('tbStarted'), " ", _jsx("time", { dateTime: new Date(item.job.startedAt).toISOString(), children: new Date(item.job.startedAt).toLocaleTimeString() })] })] }), item.error && _jsx("p", { role: "alert", children: item.error })] }, item.id)) })] }), page && _jsxs("section", { children: [_jsxs("h3", { children: [t('tbPage'), " ", page.position] }), page.selection && _jsx("p", { role: "status", children: page.selection.reason }), _jsxs("label", { children: [t('tbDuplicate'), _jsxs("select", { disabled: busy, value: page.duplicateOf ?? '', onChange: e => exec({ action: 'duplicate', bookId: page.bookId, pageId: page.id, revision: page.revision, duplicateOf: e.currentTarget.value || null }, page), children: [_jsx("option", { value: "", children: t('tbNotDuplicate') }), pages.filter(item => item.id !== page.id && !item.excluded && !item.duplicateOf && item.sha256 === page.sha256).map(item => _jsxs("option", { value: item.id, children: [item.position, " \u00B7 ", item.printedPage || t('tbUnnumbered')] }, item.id))] })] }), _jsx("p", { children: t('tbDuplicateHelp') }), image && _jsxs("details", { children: [_jsx("summary", { children: t('tbOriginal') }), _jsx("img", { src: image, alt: t('tbOriginal'), style: { maxWidth: '100%' } })] }), _jsx("div", { className: css.actions, children: _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => exec({ action: 'queue', bookId: page.bookId, pageId: page.id, revision: page.revision }, page), children: t('tbReparse') }) }), page.candidate && _jsxs("details", { children: [_jsx("summary", { children: t('tbCandidate') }), _jsx(MarkdownText, { text: selected?.candidateMarkdown ?? '', ...mdProps }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { const value = selected?.candidateMarkdown ?? ''; setCandidate(true); setDraft(value); setBaseRevision(page.revision); retain(value, position, printed, true, page.revision); }, children: t('tbUseCandidate') })] }), (candidate ? page.candidate : page.content)?.issues.map((issue, index) => _jsx("p", { role: "status", children: issue }, index)), page.content && _jsxs(_Fragment, { children: [draft !== selected?.markdown && _jsxs("details", { children: [_jsx("summary", { children: t('tbSavedVersion') }), _jsx(MarkdownText, { text: selected?.markdown ?? '', ...mdProps })] }), _jsx(MarkdownText, { text: draft, ...mdProps }), _jsxs("label", { children: [t('tbPosition'), _jsx("input", { disabled: busy, type: "number", min: 1, max: 2000, value: position, onChange: event => { const value = Number(event.currentTarget.value); setPosition(value); retain(draft, value); } })] }), _jsxs("label", { children: [t('tbPrinted'), _jsx("input", { disabled: busy, maxLength: 40, value: printed, onChange: event => { const value = event.currentTarget.value; setPrinted(value); retain(draft, position, value); } })] }), _jsxs("label", { children: [t('tbMarkdown'), _jsx("textarea", { disabled: busy, rows: 16, value: draft, onChange: event => edit(event.currentTarget.value) })] }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { size: "sm", variant: "outline", disabled: busy || !draft.trim(), onClick: () => { void run(() => save(false)); }, children: t('tbSave') }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy || !draft.trim(), onClick: () => { void run(() => save(true)); }, children: t('tbConfirmPage') })] }), _jsx("p", { children: t('tbConflictHelp') }), baseRevision !== page.revision && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { setBaseRevision(page.revision); retain(draft, position, printed, candidate, page.revision); }, children: t('tbMerge') })] })] })] }), _jsxs("aside", { className: css.pairing, children: [pairing, _jsxs("details", { className: css.devices, children: [_jsxs("summary", { children: [t('tbDevices'), " (", devices.length, ")"] }), devices.length ? devices.map(device => _jsxs("p", { children: [device.name, _jsx("time", { dateTime: new Date(device.createdAt).toISOString(), children: new Date(device.createdAt).toLocaleString() }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => { void run(() => refreshDevices(device.id)); }, children: t('tbRevoke') })] }, device.id)) : _jsx("p", { children: t('tbNoDevices') })] })] })] })] });
}
//# sourceMappingURL=textbooks-view.js.map