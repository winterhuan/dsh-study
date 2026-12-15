import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './workbooks.module.css';
const labels = { correct: 'wbCorrect', wrong: 'wbWrong', pending: 'wbPending', unclear: 'wbUnclear', blank: 'wbBlank', none: 'wbNone' };
const progress = (t, d, n, w) => t('wbProgress').replace('{d}', String(d)).replace('{n}', String(n)).replace('{w}', String(w));
const states = { photo: 'wbPhotoOnly', edit: 'wbNext', review: 'wbNext', draft: 'wbContinuing', ready: 'wbOpen', complete: 'wbDone' };
const maxSize = 20 * 1024 * 1024;
const types = 'image/jpeg,image/png,image/webp';
function image(file, t) {
    if (file.size > maxSize || !file.size || !types.split(',').includes(file.type))
        throw new Error(t('wbSize'));
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1]);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
    });
}
function blank(i) {
    return { number: String(i + 1), prompt: '', reference: '', response: '', status: 'blank', teacher: 'none' };
}
function suggested(q) {
    if (!q.response.trim())
        return 'blank';
    const byKey = q.reference.trim() ? q.reference.trim() === q.response.trim() ? 'correct' : 'wrong' : undefined;
    if (q.teacher === 'unclear' || (byKey && q.teacher !== 'none' && q.teacher !== byKey))
        return 'pending';
    return q.teacher !== 'none' ? q.teacher : byKey === 'correct' ? 'correct' : 'pending';
}
function prepare(p) {
    return { ...p, questions: p.questions.map(q => q.status === 'pending' ? { ...q, status: suggested(q) } : q) };
}
/** Keep each directory and draft bound to the workspace and selected lesson. */
export function Workbooks({ books, sessionId, t, workbook, lessonId, audio, mistakes, manage, notify, onRefresh }) {
    const eligible = books.filter(b => b.book.enabled !== false && b.book.subject !== 'other' && b.indexState === 'current' && b.index);
    const [catalog, setCatalog] = useState({});
    const [selectedBookId, setBookId] = useState(eligible[0]?.book.id ?? '');
    const bookId = eligible.some(b => b.book.id === selectedBookId) ? selectedBookId : eligible[0]?.book.id ?? '';
    const [selected, setSelected] = useState('');
    const [page, setPage] = useState();
    const [title, setTitle] = useState('');
    const [filter, setFilter] = useState('');
    const [files, setFiles] = useState([]);
    const [start, setStart] = useState(1);
    const [mode, setMode] = useState('view');
    const [photo, setPhoto] = useState('');
    const [src, setSrc] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState();
    const [saved, setSaved] = useState(0);
    const ref = useRef(null);
    const fileInput = useRef(null);
    const all = catalog.books ?? [];
    const workbooks = all.filter(w => w.bookId === bookId && !w.archived);
    const pages = (catalog.pages ?? []).filter(p => workbooks.some(w => w.id === p.workbookId) && (!lessonId || p.lessons.includes(lessonId)));
    const workbookId = workbooks.find(w => w.id === selected)?.id ?? workbooks.find(w => pages.some(p => p.workbookId === w.id))?.id ?? workbooks[0]?.id;
    const current = workbooks.find(w => w.id === workbookId);
    const rows = pages.filter(p => p.workbookId === workbookId);
    const book = eligible.find(b => b.book.id === bookId);
    const lessons = book?.index?.lessons.filter(l => !l.supplemental) ?? [];
    const call = (c, signal) => workbook(sessionId, c, signal);
    function run(task) {
        if (ref.current)
            return;
        const ctl = new AbortController();
        ref.current = ctl;
        setBusy(true);
        setError('');
        void task(ctl.signal).catch((e) => { if (!ctl.signal.aborted)
            setError(e instanceof Error ? e.message : t('wbFailed')); }).finally(() => {
            if (ref.current === ctl) {
                ref.current = null;
                setBusy(false);
            }
        });
    }
    async function refresh(signal) {
        const data = await call({ action: 'list' }, signal);
        signal.throwIfAborted();
        setCatalog(data);
        return data;
    }
    useEffect(() => {
        run(async (signal) => { await refresh(signal); });
        return () => { ref.current?.abort(); ref.current = null; };
    }, [sessionId]);
    useEffect(() => {
        setSrc('');
        if (!page || !photo)
            return;
        const ctl = new AbortController();
        void call({ action: 'image', pageId: page.id, photoId: photo }, ctl.signal).then(data => {
            if (!ctl.signal.aborted && data.image)
                setSrc('data:' + data.image.mediaType + ';base64,' + data.image.data);
        }).catch((e) => { if (!ctl.signal.aborted)
            setError(e instanceof Error ? e.message : t('wbFailed')); });
        return () => ctl.abort();
    }, [page?.id, photo]);
    function close() {
        setPage(undefined);
        setPhoto('');
        setSrc('');
        setMode('view');
        setConfirm(undefined);
        setError('');
    }
    function display(p, next) {
        setPage(prepare(p));
        setConfirm(undefined);
        const view = next ?? (['photo', 'edit', 'review'].includes(p.state) ? 'edit' : 'view');
        setMode(view);
        setPhoto(view === 'edit' ? p.sourceId : '');
    }
    function open(id) {
        run(async (signal) => {
            const data = await call({ action: 'page', pageId: id }, signal);
            if (data.page)
                display(data.page);
        });
    }
    function mutate(c, next) {
        run(async (signal) => {
            const data = await call(c, signal);
            if (data.page)
                display(data.page, next);
            await refresh(signal);
            notify?.(t('wbStored'), true);
        });
    }
    function upload(recognize) {
        if (!workbookId)
            return;
        run(async (signal) => {
            const added = [];
            setSaved(0);
            try {
                for (const file of files) {
                    signal.throwIfAborted();
                    const data = await call({ action: 'upload', workbookId, number: start + added.length, data: await image(file, t) }, signal);
                    if (data.page)
                        added.push(data.page);
                    setSaved(added.length);
                }
                setFiles([]);
                setStart(start + added.length);
                if (fileInput.current)
                    fileInput.current.value = '';
                if (recognize)
                    for (const p of added) {
                        if (p.state === 'photo')
                            await call({ action: 'recognize', pageId: p.id, revision: p.revision }, signal);
                    }
            }
            finally {
                if (!signal.aborted)
                    await refresh(signal);
            }
        });
    }
    function append(role, file) {
        if (!page)
            return;
        run(async (signal) => {
            const data = await call({ action: 'append', pageId: page.id, revision: page.revision, data: await image(file, t), role }, signal);
            if (data.page)
                display(data.page, 'edit');
            await refresh(signal);
        });
    }
    const cmd = (label, act, primary = false, disabled = false) => _jsx(Button, { variant: primary ? 'primary' : 'outline', size: "sm", disabled: disabled || busy, onClick: act, children: label });
    const photoField = (label, role) => _jsxs("label", { children: [label, _jsx("input", { type: "file", accept: types, onChange: e => { const f = e.currentTarget.files?.[0]; if (f)
                    append(role, f); e.currentTarget.value = ''; } })] });
    const chooseBook = (id) => { close(); setBookId(id); setSelected(''); setFiles([]); setSaved(0); setStart(1); };
    const listRow = (r) => {
        const names = lessons.filter(l => r.lessons.includes(l.id)).map(l => l.title).join(' · ');
        if (filter && ![r.title, names, current?.title, String(r.number)].join(' ').toLowerCase().includes(filter.toLowerCase()))
            return null;
        return _jsxs("div", { className: css.row, children: [_jsxs("div", { children: [_jsxs("strong", { children: [t('wbHeader').replace('{n}', String(r.number)), "\u3000", r.title || names] }), _jsxs("p", { children: [r.title ? names : '', " ", r.total ? progress(t, r.done, r.total, r.wrong) : ''] }), r.indexHash && r.indexHash !== book?.index?.review.candidateSha256 && _jsx("p", { children: t('wbStale') }), r.written > r.done && _jsxs("small", { children: [t('wbMixed').replace('{n}', String(r.written)), " ", r.marked ? t('wbChecked') : ''] })] }), cmd(t(states[r.state]), () => open(r.id), r.state === 'ready' || r.state === 'draft')] }, r.id);
    };
    const pageTitle = page ? t('wbHeader').replace('{n}', String(page.number)) : '';
    const chosen = current && _jsxs("div", { className: css.row, children: [_jsx("select", { "aria-label": t('workbooks'), value: current.id, onChange: e => { close(); setSelected(e.target.value); setFiles([]); setStart(1); setSaved(0); }, children: workbooks.map(w => _jsx("option", { value: w.id, children: w.title }, w.id)) }), !lessonId && cmd(t('wbOff'), () => mutate({ action: 'archive', workbookId: current.id, archived: true }))] });
    const directory = _jsxs(_Fragment, { children: [!lessonId && _jsxs(_Fragment, { children: [_jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbSelect'), _jsx("select", { value: bookId, onChange: e => chooseBook(e.target.value), children: eligible.map(b => _jsx("option", { value: b.book.id, children: b.book.title }, b.book.id)) })] }), _jsxs("label", { children: [t('wbName'), _jsx("input", { value: title, maxLength: 120, onChange: e => setTitle(e.target.value) })] }), cmd(t('wbCreate'), () => { const id = crypto.randomUUID(); run(async (signal) => { await call({ action: 'create', title, bookId, id }, signal); await refresh(signal); setSelected(id); setTitle(''); setFiles([]); setStart(1); }); }, true, !title.trim() || !book)] }), all.filter(w => w.archived && w.bookId === bookId).map(w => _jsxs("div", { className: css.row, children: [w.title, " \u00B7 ", t('wbArchived'), cmd(t('wbOn'), () => mutate({ action: 'archive', workbookId: w.id, archived: false }))] }, w.id))] }), chosen, !current && _jsxs("div", { className: css.row, children: [t(lessonId ? 'wbNoBook' : 'wbNoWork'), manage && cmd(t('wbCreate'), manage)] }), current && !lessonId && _jsxs("details", { open: !rows.length, className: css.importer, children: [_jsx("summary", { children: t('wbNew') }), _jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbStart'), _jsx("input", { type: "number", min: 1, max: 9999, value: start, onChange: e => setStart(Number(e.target.value)) })] }), _jsxs("label", { children: [t('wbPhotos'), _jsx("input", { ref: fileInput, type: "file", accept: types, multiple: true, onChange: e => { setFiles(Array.from(e.target.files ?? [])); setSaved(0); } }, current.id)] }), _jsxs("label", { children: [t('wbCamera'), _jsx("input", { type: "file", capture: "environment", accept: types, onChange: e => { setFiles(Array.from(e.target.files ?? [])); setSaved(0); if (fileInput.current)
                                            fileInput.current.value = ''; } })] })] }), _jsx("small", { children: t('wbUploadHelp') }), !!files.length && _jsx("ol", { start: start, children: files.map((f, i) => _jsx("li", { children: f.name }, i)) }), _jsx("p", { children: t('wbVision') }), _jsxs("div", { className: css.row, children: [cmd(t('wbKeep'), () => upload(false), true, !files.length), cmd(t('wbAuto'), () => upload(true), false, !files.length)] })] }), saved > 0 && _jsx("p", { role: "status", children: t('wbPartial').replace('{n}', String(saved)) }), current && _jsxs(_Fragment, { children: [_jsxs("div", { className: css.row, children: [_jsx("h3", { children: t('wbDirectory') }), rows.length > 3 && _jsx("input", { type: "search", placeholder: t('wbFilter'), value: filter, onChange: e => setFilter(e.target.value) })] }), lessonId && !rows.length && _jsxs("div", { className: css.row, children: [t('wbNoPages'), manage && cmd(t('wbNew'), manage)] }), rows.map(listRow)] })] });
    function detail(p) {
        const done = new Set(p.results.filter(r => r.round === p.round).map(r => r.index));
        const edit = mode === 'edit', answering = mode === 'answer', stale = p.indexHash !== book?.index?.review.candidateSha256;
        const outstanding = p.questions.filter((_, i) => !done.has(i));
        const wrong = outstanding.filter(q => q.status === 'wrong').length;
        const skipped = outstanding.filter(q => q.status === 'blank').length;
        const locked = p.state === 'review' || !!p.results.length;
        const patch = (changes) => { setConfirm(undefined); setPage({ ...p, ...changes }); };
        const change = (i, changes) => {
            const q = { ...p.questions[i], ...changes };
            if (changes.response !== undefined || changes.teacher !== undefined || changes.reference !== undefined)
                q.status = suggested(q);
            patch({ questions: p.questions.map((v, j) => j === i ? q : v) });
        };
        const write = { pageId: p.id, revision: p.revision };
        const save = (final) => {
            if (!p.lessons.length || !p.questions.length || !book?.index) {
                setError(t('wbInput'));
                return;
            }
            mutate({ action: 'save', ...write, number: p.number, lessons: p.lessons, indexHash: book.index.review.candidateSha256, title: p.title, date: p.date, questions: p.questions, confirm: final }, final ? 'view' : 'edit');
        };
        const answer = (submit) => mutate({ action: 'answer', ...write, answers: p.questions.map(q => q.response), submit }, submit ? 'edit' : 'view');
        const showImage = _jsxs("div", { className: css.stack, children: [_jsxs("div", { className: css.row, children: [cmd(t('wbShow'), () => setPhoto(photo ? '' : p.sourceId)), photo && _jsx("select", { "aria-label": t('wbImage'), value: photo, onChange: e => setPhoto(e.target.value), children: p.photos.map((v, i) => _jsxs("option", { value: v.id, children: [v.id === p.answerKey ? t('wbKeyPhoto') : t('wbImage'), " ", i + 1] }, v.id)) })] }), photo && src && _jsx("a", { href: src, target: "_blank", rel: "noreferrer", children: _jsx("img", { className: css.photo, alt: pageTitle, src: src }) })] });
        return _jsxs(_Fragment, { children: [_jsxs("div", { className: css.row, children: [_jsxs("h3", { children: [current?.title, " \u00B7 ", pageTitle] }), cmd(t('wbBack'), close)] }), stale && p.indexHash && _jsx("p", { role: "alert", children: t('wbStale') }), p.questions.length > 0 && _jsx("p", { children: progress(t, done.size, p.questions.length, p.results.filter(r => r.round === p.round && r.question.status === 'wrong').length) }), edit ? _jsxs("div", { className: css.stack, children: [showImage, p.state === 'photo' && _jsxs(_Fragment, { children: [_jsx("p", { children: t('wbVision') }), _jsxs("div", { className: css.row, children: [cmd(t('wbRecognize'), () => mutate({ action: 'recognize', ...write }, 'edit'), true), !p.questions.length && cmd(t('wbManual'), () => patch({ questions: [blank(0)], state: 'edit' }))] })] }), p.state !== 'review' && p.state !== 'complete' && _jsxs("details", { children: [_jsx("summary", { children: t('wbPhotos') }), photoField(t('wbPhoto'), 'work'), photoField(t('wbKey'), 'key')] }), _jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbNumber'), _jsx("input", { type: "number", min: 1, max: 9999, value: p.number, onChange: e => patch({ number: Number(e.target.value) }) })] }), _jsxs("label", { children: [t('wbBookTitle'), _jsx("input", { value: p.title, maxLength: 240, onChange: e => patch({ title: e.target.value }) })] })] }), _jsxs("details", { open: !p.lessons.length || stale, children: [_jsxs("summary", { children: [t('wbLesson'), " \u00B7 ", lessons.filter(l => p.lessons.includes(l.id)).map(l => l.title).join(' / ')] }), _jsx("div", { className: css.links, children: lessons.map(l => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: p.lessons.includes(l.id), onChange: e => patch({ lessons: e.target.checked ? [...p.lessons, l.id] : p.lessons.filter(v => v !== l.id) }) }), l.unit, " \u00B7 ", l.title] }, l.id)) })] }), p.submitted === null && _jsxs("label", { children: [t('wbDate'), _jsx("input", { type: "date", value: p.date, onChange: e => patch({ date: e.target.value }) })] }), p.questions.map((q, i) => done.has(i) ? _jsxs("p", { children: [q.number, " \u00B7 ", t(labels[q.status]), " \u00B7 ", q.prompt] }, i) : _jsxs("div", { className: css.question, children: [_jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbQuestion'), _jsx("input", { value: q.number, readOnly: locked, maxLength: 40, onChange: e => change(i, { number: e.target.value }) })] }), !locked && cmd(t('wbRemove'), () => patch({ questions: p.questions.filter((_, j) => i !== j) }))] }), _jsxs("label", { children: [t('wbPrompt'), _jsx("textarea", { readOnly: locked, value: q.prompt, onChange: e => change(i, { prompt: e.target.value }) })] }), _jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbHand'), _jsx("input", { value: q.response, onChange: e => change(i, { response: e.target.value }) })] }), _jsxs("label", { children: [t('wbReference'), _jsx("input", { value: q.reference, onChange: e => change(i, { reference: e.target.value }) })] })] }), _jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbMark'), _jsx("select", { value: q.teacher, onChange: e => { const teacher = e.target.value; if (teacher === 'correct' || teacher === 'wrong' || teacher === 'none' || teacher === 'unclear')
                                                        change(i, { teacher }); }, children: ['none', 'correct', 'wrong', 'unclear'].map(v => _jsx("option", { value: v, children: t(labels[v]) }, v)) })] }), _jsxs("label", { children: [t('wbDecision'), _jsx("select", { value: q.status, onChange: e => { const status = e.target.value; if (status === 'blank' || status === 'correct' || status === 'wrong' || status === 'pending')
                                                        change(i, { status }); }, children: ['blank', 'pending', 'unclear', 'correct', 'wrong'].map(v => _jsx("option", { value: v, disabled: v === 'unclear' || (v === 'blank' ? !!q.response.trim() : !q.response.trim()), children: t(labels[v]) }, v)) })] })] }), q.reference.trim() && q.response.trim() && ['correct', 'wrong'].includes(q.teacher) && (q.teacher === 'correct') !== (q.reference.trim() === q.response.trim()) && _jsx("p", { children: t('wbConflict') })] }, i)), !locked && cmd(t('wbAddQ'), () => patch({ questions: [...p.questions, blank(p.questions.length)] }), false, p.questions.length >= 100), !!p.questions.length && _jsx("div", { className: css.actions, children: confirm === 'save' ? _jsxs(_Fragment, { children: [_jsx("span", { children: t('wbConfirm').replace('{w}', String(wrong)).replace('{n}', String(skipped)) }), cmd(t('wbCancel'), () => setConfirm(undefined)), cmd(t('wbFinal'), () => save(true), true)] }) : _jsxs(_Fragment, { children: [cmd(t('wbSave'), () => save(false)), cmd(t('wbCheck'), () => setConfirm('save'), true)] }) })] }) : mode === 'history' ? _jsxs(_Fragment, { children: [cmd(t('wbCurrent'), () => setMode('view')), p.results.map(r => _jsxs("div", { className: css.question, children: [_jsxs("small", { children: [t('wbDates').replace('{n}', String(r.round + 1)), " \u00B7 ", r.at ? new Date(r.at).toLocaleDateString() : t('wbUnknown')] }), _jsxs("h3", { children: [r.question.number, "\u3000", r.question.prompt] }), _jsxs("p", { children: [t(labels[r.question.status]), " \u00B7 ", r.question.response] }), r.question.reference && _jsxs("p", { children: [t('wbReference'), " \u00B7 ", r.question.reference] })] }, r.round + '-' + r.index))] }) : _jsxs(_Fragment, { children: [!answering && _jsxs("div", { className: css.row, children: [p.state === 'complete' ? (confirm === 'retake' ? _jsxs(_Fragment, { children: [t('wbConfirmRetake'), cmd(t('wbCancel'), () => setConfirm(undefined)), cmd(t('wbRetake'), () => mutate({ action: 'retake', ...write }, 'answer'), true)] }) : cmd(t('wbRetake'), () => setConfirm('retake'), true, stale)) :
                                    cmd(p.state === 'draft' ? t('wbContinuing') : done.size ? t('wbRemaining').replace('{n}', String(outstanding.length)) : t('wbOpen'), () => { setMode('answer'); setPhoto(''); }, true, stale), !!p.results.length && cmd(t('wbHistory'), () => setMode('history'))] }), !answering && _jsxs("details", { children: [_jsx("summary", { children: t('wbParent') }), showImage, p.state !== 'draft' && cmd(t('wbEdit'), () => display(p, 'edit')), p.state === 'ready' && photoField(t('wbPhoto'), 'work')] }), p.questions.map((q, i) => done.has(i) && answering ? null : _jsxs("div", { className: css.question, children: [_jsxs("h3", { children: [q.number, "\u3000", q.prompt] }), answering ? _jsx("textarea", { "aria-label": q.number + ' ' + t('wbAnswer'), placeholder: t('wbAnswer'), value: q.response, onChange: e => change(i, { response: e.target.value }) }) : done.has(i) && _jsx("p", { children: t('wbDone') })] }, i)), answering && _jsxs("div", { className: css.actions, children: [cmd(t('wbSave'), () => answer(false)), cmd(t('wbSubmit'), () => answer(true), true)] })] })] });
    }
    return _jsxs("section", { className: css.root, "aria-label": t('workbooks'), children: [_jsxs("div", { className: css.row, children: [_jsx("h2", { children: t(lessonId ? 'practiceBook' : 'workbooks') }), cmd(t('wbRetry'), () => { if (!eligible.length)
                        onRefresh?.(); run(async (signal) => { await refresh(signal); if (page) {
                        const result = await call({ action: 'page', pageId: page.id }, signal);
                        if (result.page)
                            display(result.page);
                    } }); })] }), error && _jsx("p", { role: "alert", className: css.alert, children: error }), busy && _jsx("progress", { "aria-label": t('loading') }), _jsx("fieldset", { disabled: busy, children: !eligible.length ? _jsx("p", { children: t('wbNeedBook') }) : page ? detail(page) : directory }), audio, mistakes] });
}
//# sourceMappingURL=workbooks.js.map