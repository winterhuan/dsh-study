import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { useProgressiveList } from "../use-progressive-list.js";
import { readFileAsBase64 } from "../client-utils.js";
import css from './workbooks.module.css';
import { KnowledgePointReview } from "./workbook-review.js";
import { AssignMaterials } from "./materials.js";
import { AssignQuestions, SectionPractice } from "./workbook-sections.js";
import { questionRound, settled } from "../../workbooks/schema.js";
import { isUnassignedAssessment } from "../../workbooks/intake-schema.js";
const labels = { correct: 'wbCorrect', wrong: 'wbWrong', partial: 'wbPartlyCorrect', pending: 'wbPending', unclear: 'wbUnclear', blank: 'wbBlank', none: 'wbNone' };
const progress = (t, d, n, w) => t('wbProgress').replace('{d}', String(d)).replace('{n}', String(n)).replace('{w}', String(w));
const states = { photo: 'wbPhotoOnly', edit: 'wbNext', review: 'wbNext', draft: 'wbContinuing', ready: 'wbStateReady', complete: 'wbDone' };
const maxSize = 20 * 1024 * 1024;
const types = 'image/jpeg,image/png,image/webp';
function image(file, t) {
    if (file.size > maxSize || !file.size || !types.split(',').includes(file.type))
        throw new Error(t('wbSize'));
    return readFileAsBase64(file);
}
function blank(i) {
    return { number: String(i + 1), prompt: '', reference: '', response: '', status: 'blank', teacher: 'none' };
}
function suggested(q) {
    if (!q.response.trim())
        return 'blank';
    if (q.responseEvidence?.correctedResponse)
        return q.teacher === 'wrong' ? 'wrong' : 'pending';
    const byKey = q.reference.trim() ? q.reference.trim() === q.response.trim() ? 'correct' : 'wrong' : undefined;
    if (q.teacher === 'unclear' || (byKey && q.teacher !== 'none' && q.teacher !== byKey))
        return 'pending';
    return q.teacher !== 'none' ? q.teacher : byKey === 'correct' ? 'correct' : 'pending';
}
function prepare(p) {
    return { ...p, questions: p.questions.map(q => q.status === 'pending' ? { ...q, status: suggested(q) } : q) };
}
/** Keep each directory and draft bound to the workspace and selected lesson. */
export function Workbooks({ books, sessionId, t, workbook, openWorkbookPaper, lessonId, audio, mistakes, manage, notify, onRefresh }) {
    const eligible = books.filter(b => b.book.enabled !== false && b.book.subject !== 'other' && b.indexState === 'current' && b.index);
    const [catalog, setCatalog] = useState({});
    const [selectedBookId, setBookId] = useState(eligible[0]?.book.id ?? '');
    const bookId = eligible.some(b => b.book.id === selectedBookId) ? selectedBookId : eligible[0]?.book.id ?? '';
    const [selected, setSelected] = useState('');
    const [page, setPage] = useState();
    const [practice, setPractice] = useState();
    const [scans, setScans] = useState(false);
    const [dirty, setDirty] = useState(false);
    const [report, setReport] = useState();
    const zh = t('wbDone') === '已完成';
    const [title, setTitle] = useState('');
    const [filter, setFilter] = useState('');
    const [stateFilter, setStateFilter] = useState('all');
    const [files, setFiles] = useState([]);
    const [start, setStart] = useState(1);
    const [mode, setMode] = useState('view');
    const [photo, setPhoto] = useState('');
    const [src, setSrc] = useState('');
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [confirm, setConfirm] = useState();
    const [saved, setSaved] = useState(0);
    const [selectedPages, setSelectedPages] = useState([]);
    const [plan, setPlan] = useState();
    const [planKind, setPlanKind] = useState('organize');
    const [planPageIds, setPlanPageIds] = useState([]);
    const [intakeDraft, setIntakeDraft] = useState();
    const [acceptedIssues, setAcceptedIssues] = useState([]);
    const [retryUncertain, setRetryUncertain] = useState(false);
    const ref = useRef(null);
    const fileInput = useRef(null);
    const all = catalog.books ?? [];
    const workbooks = all.filter(w => w.bookId === bookId && !w.archived);
    const book = eligible.find(b => b.book.id === bookId);
    const pages = (catalog.pages ?? []).flatMap(p => {
        if (!workbooks.some(w => w.id === p.workbookId))
            return [];
        if (!lessonId)
            return [p];
        if (!p.lessons.includes(lessonId) || p.indexHash !== book?.index?.review.candidateSha256)
            return [];
        const counts = p.byLesson?.[lessonId];
        return counts?.total === 0 ? [] : [{ ...p, ...counts }];
    });
    const workbookId = workbooks.find(w => w.id === selected)?.id ?? workbooks.find(w => pages.some(p => p.workbookId === w.id))?.id ?? workbooks[0]?.id;
    const current = workbooks.find(w => w.id === workbookId);
    const sections = (catalog.sections ?? []).filter(s => s.workbookId === workbookId && (!lessonId || s.lessons.includes(lessonId)));
    const showScans = !sections.length || (!lessonId && scans);
    const rows = pages.filter(p => p.workbookId === workbookId);
    const intakeRows = catalog.intake ?? [];
    const intakeById = new Map(intakeRows.map(row => [row.pageId, row]));
    const jobs = (catalog.jobs ?? []).filter(job => job.workbookId === workbookId);
    const problems = (catalog.problems?.[workbookId ?? ''] ?? []);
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
        setPractice(undefined);
        setPage(undefined);
        setPhoto('');
        setSrc('');
        setMode('view');
        setConfirm(undefined);
        setError('');
        setIntakeDraft(undefined);
        setPlan(undefined);
    }
    function display(p, next) {
        setPractice(undefined);
        setDirty(false);
        setPage(prepare(p));
        setConfirm(undefined);
        const view = next ?? (['photo', 'edit', 'review'].includes(p.state) ? 'edit' : 'view');
        setMode(view);
        setPhoto('');
    }
    function open(id) {
        run(async (signal) => {
            const data = await call({ action: 'page', pageId: id }, signal);
            if (data.page)
                display(data.page);
        });
    }
    function openSection(section, command) {
        run(async (signal) => {
            const data = await call(command ?? { action: 'section', workbookId: section.workbookId, sectionId: section.id }, signal);
            if (data.sectionItems)
                setPractice({ section, items: data.sectionItems });
            if (command) {
                await refresh(signal);
                notify?.(t('wbStored'), true);
            }
        });
    }
    function launchPaper(pageIds, firstMode) {
        if (!openWorkbookPaper || !book || !current || !pageIds.length)
            return;
        run(async (signal) => {
            signal.throwIfAborted();
            await openWorkbookPaper(sessionId, {
                requestId: crypto.randomUUID(),
                paperId: crypto.randomUUID(),
                bookId: book.book.id,
                workbookId: current.id,
                ...(lessonId ? { lessonId } : {}),
                pageIds: pageIds.slice(0, 20),
                firstMode,
                startNow: true,
                onlyUnfinished: true,
            });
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
            const batchId = crypto.randomUUID();
            setSaved(0);
            try {
                for (const file of files) {
                    signal.throwIfAborted();
                    const data = await call({ action: 'upload', workbookId, number: start + added.length, data: await image(file, t), batchId, requestId: crypto.randomUUID(), captureSeq: start + added.length }, signal);
                    if (data.page)
                        added.push(data.page);
                    setSaved(added.length);
                }
                setFiles([]);
                setStart(start + added.length);
                if (fileInput.current)
                    fileInput.current.value = '';
                if (added.length) {
                    await call({ action: 'preflight', workbookId }, signal);
                    if (recognize) {
                        const selected = added.filter(p => p.state === 'photo').map(p => p.id);
                        if (selected.length) {
                            const response = await call({ action: 'plan', workbookId, kind: 'organize', pageIds: selected }, signal);
                            if (response.plan) {
                                setPlan(response.plan);
                                setPlanKind('organize');
                                setPlanPageIds(selected);
                            }
                        }
                    }
                }
            }
            finally {
                if (!signal.aborted)
                    await refresh(signal);
            }
        });
    }
    function selectEligible(kind) {
        const selected = rows.filter(row => {
            const intake = intakeById.get(row.id);
            return kind === 'organize' ? row.state === 'photo' && !!intake?.preflight && intake.approval === 'pending' : canTranscribe(row);
        }).map(row => row.id);
        return selected;
    }
    function previewPlan(kind, ids = selectedPages) {
        if (!workbookId || !ids.length)
            return;
        run(async (signal) => {
            const result = await call({ action: 'plan', workbookId, kind, pageIds: ids }, signal);
            if (result.plan) {
                setPlan(result.plan);
                setPlanKind(kind);
                setPlanPageIds(ids);
            }
        });
    }
    function confirmPlan() {
        if (!workbookId || !plan)
            return;
        run(async (signal) => {
            const result = await call({ action: 'queue', workbookId, kind: planKind, pageIds: planPageIds, requestId: crypto.randomUUID(), indexHash: book?.index?.review.candidateSha256 ?? '', retryUncertain: false }, signal);
            setPlan(undefined);
            setSelectedPages([]);
            setCatalog(result);
            notify?.(t('wbStored'), true);
        });
    }
    function runPreflight() {
        if (!workbookId)
            return;
        run(async (signal) => { await call({ action: 'preflight', workbookId }, signal); await refresh(signal); });
    }
    function openIntake(id) {
        run(async (signal) => {
            const result = await call({ action: 'page', pageId: id }, signal);
            if (!result.page)
                return;
            display(result.page, 'edit');
            setMode('intake');
            setPhoto(result.page.photos.find(item => item.id === result.page?.sourceId)?.id ?? '');
            const record = intakeById.get(id);
            const warnings = record?.preflight?.warnings.length ? ['quality'] : [];
            const duplicates = record?.preflight?.duplicateOf ? ['duplicate'] : [];
            const initial = record?.organization
                ? { ...record.organization, duplicateOf: record.organization.duplicateOf ?? record.preflight?.duplicateOf ?? null, issues: [...new Set([...record.organization.issues, ...warnings, ...duplicates])] }
                : { role: 'practice', section: 'main', printedPage: '', title: '', lessons: [], duplicateOf: record?.preflight?.duplicateOf ?? null, answerFor: [], handwriting: 'unclear', marks: 'unclear', issues: [...warnings, ...duplicates], evidence: record?.preflight?.similarTo ? '与相邻照片版面高度相似，需对照原图确认' : '需对照原图核对页面类型、页码与课文关联' };
            setIntakeDraft(structuredClone(initial));
            setAcceptedIssues(record?.acceptedIssues ?? []);
        });
    }
    function saveIntake() {
        if (!page || !intakeDraft)
            return;
        const record = intakeById.get(page.id);
        if (!record)
            return;
        run(async (signal) => {
            const accepted = [...new Set([...acceptedIssues, ...intakeDraft.issues])];
            const organization = { ...intakeDraft, section: intakeDraft.section.trim() || 'main', evidence: intakeDraft.evidence.trim() || t('wbManualApproved') };
            const response = await call({ action: 'intake-save', pageId: page.id, revision: page.revision, intakeRevision: record.revision, organization, acceptIssues: accepted }, signal);
            if (response.intake)
                setCatalog(value => ({ ...value, intake: [...(value.intake ?? []).filter(row => row.pageId !== page.id), ...response.intake] }));
            await refresh(signal);
            setMode('view');
        });
    }
    function jobCommand(job, action) {
        if (!workbookId)
            return;
        run(async (signal) => {
            const result = await call(action === 'pause' ? { action, workbookId, jobId: job.id } : { action, workbookId, jobId: job.id, retryUncertain }, signal);
            setCatalog(result);
            notify?.(t('wbStored'), true);
        });
    }
    function requestRecapture(kind, problem) {
        if (!workbookId)
            return;
        const pageIds = kind === 'gap' ? problem.pageIds : [problem.pageIds.at(-1)].filter(Boolean);
        run(async (signal) => {
            await call({ action: 'recapture-create', workbookId, kind: kind, pageIds, detail: problem.detail || t(issueNames[kind]) }, signal);
            await refresh(signal);
            notify?.(t('wbRecaptureRequested'), true);
        });
    }
    function canTranscribe(row) {
        const record = intakeById.get(row.id), org = record?.organization;
        const unresolved = [...(org?.issues ?? []), ...(record?.preflight?.warnings.length ? ['quality'] : []), ...(record?.preflight?.duplicateOf ? ['duplicate'] : [])];
        return row.state === 'photo' && !!record && record.pageRevision === row.revision && record.approval !== 'pending' && !!org && ['practice', 'test'].includes(org.role) && !org.duplicateOf && (org.lessons.length > 0 || isUnassignedAssessment(org)) && !!org.printedPage && record.indexHash === book?.index?.review.candidateSha256 && unresolved.every(issue => record.acceptedIssues.includes(issue) || issue === 'lesson' && isUnassignedAssessment(org));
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
    const chooseBook = (id) => { close(); setBookId(id); setSelected(''); setStateFilter('all'); setFilter(''); setFiles([]); setSaved(0); setStart(1); };
    const readyCount = rows.filter(r => r.state === 'ready' || r.state === 'draft').length;
    const doneCount = rows.filter(r => r.state === 'complete').length;
    const editCount = rows.filter(r => r.state === 'edit' || r.state === 'review').length;
    const photoCount = rows.filter(r => r.state === 'photo').length;
    const hasPendingIntake = rows.some(r => { const intake = intakeById.get(r.id); return r.state === 'photo' && (!intake?.preflight || intake.approval === 'pending'); });
    const matchesState = (r) => stateFilter === 'all' || (stateFilter === 'ready' ? r.state === 'ready' || r.state === 'draft' : stateFilter === 'edit' ? r.state === 'edit' || r.state === 'review' : r.state === stateFilter);
    const visibleRows = rows.filter(r => {
        if (!matchesState(r))
            return false;
        if (!filter)
            return true;
        const names = lessons.filter(l => r.lessons.includes(l.id)).map(l => l.title).join(' · ');
        return [r.title, names, current?.title, String(r.number)].join(' ').toLowerCase().includes(filter.toLowerCase());
    });
    const pagedRows = useProgressiveList(visibleRows, [bookId, workbookId, stateFilter, filter, lessonId], 30);
    const practicePages = rows.filter(r => r.total > 0 && (r.state === 'ready' || r.state === 'draft' || r.state === 'complete'));
    const unfinishedPages = practicePages.filter(r => r.done < r.total);
    const paperPages = (unfinishedPages.length ? unfinishedPages : practicePages).slice(0, 20);
    const paperCount = paperPages.reduce((sum, r) => sum + Math.max(0, r.total - r.done), 0) || paperPages.reduce((sum, r) => sum + r.total, 0);
    const canStartPaper = !!openWorkbookPaper && !!book && !!current && paperPages.length > 0;
    const openPage = (r) => open(r.id);
    const listRow = (r) => {
        const names = lessons.filter(l => r.lessons.includes(l.id)).map(l => l.title).join(' · ');
        const intake = intakeById.get(r.id), org = intake?.organization;
        const tone = r.state === 'complete' ? 'success' : r.state === 'ready' || r.state === 'draft' ? 'info' : r.state === 'edit' || r.state === 'review' ? 'warn' : 'neutral';
        return _jsxs("div", { className: css.pageRow, children: [!lessonId && _jsx("label", { className: css.pageSelect, children: _jsx("input", { type: "checkbox", checked: selectedPages.includes(r.id), onChange: event => setSelectedPages(ids => event.target.checked ? [...new Set([...ids, r.id])] : ids.filter(id => id !== r.id)), "aria-label": t('wbHeader').replace('{n}', String(r.number)) }) }), _jsxs("div", { className: css.pageInfo, children: [_jsxs("div", { className: css.pageTitleLine, children: [_jsxs("strong", { children: [t('wbHeader').replace('{n}', String(r.number)), r.title ? `　${r.title}` : names && !lessonId ? `　${names}` : ''] }), _jsx("span", { className: css.statePill, "data-tone": tone, children: t(states[r.state]) })] }), _jsxs("div", { className: css.pageSubLine, children: [org?.printedPage && _jsxs("span", { children: [org.section, " \u00B7 ", org.printedPage] }), r.title && names && !lessonId && _jsx("span", { children: names }), r.total > 0 && _jsx("span", { children: progress(t, r.done, r.total, r.wrong) }), !lessonId && intake && intake.approval === 'pending' && _jsx("span", { children: t(intake.preflight ? 'wbNeedsReview' : 'wbNoPreflight') }), r.written > r.done && _jsxs("span", { children: [t('wbMixed').replace('{n}', String(r.written)), r.marked ? ` · ${t('wbChecked')}` : ''] })] }), r.indexHash && r.indexHash !== book?.index?.review.candidateSha256 && _jsx("p", { className: css.warnNote, children: t('wbStale') }), !!intake?.message && _jsx("p", { className: css.warnNote, children: intake.message })] }), _jsxs("div", { className: css.pageActions, children: [lessonId && openWorkbookPaper && r.total > 0 && (r.state === 'ready' || r.state === 'draft' || r.state === 'complete')
                            ? _jsxs(_Fragment, { children: [cmd(t('wbStartPaper'), () => launchPaper([r.id], 'online'), true), cmd(t('wbPageManage'), () => openPage(r))] })
                            : cmd(r.state === 'photo' && intake?.preflight && intake.approval === 'pending' && !lessonId ? t('wbReviewIntake') : t(states[r.state]), () => r.state === 'photo' && intake?.preflight && !lessonId ? openIntake(r.id) : open(r.id), r.state === 'ready' || r.state === 'draft'), lessonId && canTranscribe(r) && cmd(t('wbTranscribe'), () => previewPlan('transcribe', [r.id]), true)] })] }, r.id);
    };
    const issueNames = { duplicate: 'wbIssueDuplicate', number: 'wbIssueNumber', gap: 'wbIssueGap', order: 'wbIssueOrder', spread: 'wbIssueSpread', quality: 'wbIssueQuality', lesson: 'wbIssueLesson', review: 'wbIssueReview', handwriting: 'wbIssueHandwriting' };
    const roleNames = { practice: 'wbRolePractice', test: 'wbRoleTest', answer_key: 'wbRoleAnswer', cover: 'wbRoleCover', toc: 'wbRoleToc', blank: 'wbRoleBlank', foreign: 'wbRoleForeign', spread: 'wbRoleSpread' };
    const jobsByState = { queued: 'wbJobQueued', organizing: 'wbJobRunning', recognizing: 'wbJobRunning', reviewing: 'wbJobRunning', idle: 'wbJobIdle', paused: 'wbJobPaused', failed: 'wbJobFailed' };
    const pageTitle = page ? t('wbHeader').replace('{n}', String(page.number)) : '';
    const chosen = current && _jsxs("div", { className: css.selectorField, children: [_jsx("select", { "aria-label": t('workbooks'), value: current.id, onChange: e => { close(); setSelected(e.target.value); setStateFilter('all'); setFiles([]); setStart(1); setSaved(0); }, children: workbooks.map(w => _jsx("option", { value: w.id, children: w.title }, w.id)) }), !lessonId && cmd(t('wbOff'), () => mutate({ action: 'archive', workbookId: current.id, archived: true }))] });
    const directory = _jsxs(_Fragment, { children: [!lessonId && _jsxs("div", { className: css.selectorCard, children: [_jsxs("div", { className: css.selectorTop, children: [_jsxs("label", { className: css.selectorBook, children: [t('wbSelect'), _jsx("select", { value: bookId, onChange: e => chooseBook(e.target.value), children: eligible.map(b => _jsx("option", { value: b.book.id, children: b.book.title }, b.book.id)) })] }), chosen] }), _jsxs("details", { open: !current, className: css.fold, children: [_jsx("summary", { children: t('wbAddBookSection') }), _jsxs("div", { className: css.foldBody, children: [_jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbName'), _jsx("input", { value: title, maxLength: 120, onChange: e => setTitle(e.target.value) })] }), cmd(t('wbCreate'), () => { const id = crypto.randomUUID(); run(async (signal) => { await call({ action: 'create', title, bookId, id }, signal); await refresh(signal); setSelected(id); setTitle(''); setFiles([]); setStart(1); }); }, true, !title.trim() || !book)] }), all.filter(w => w.archived && w.bookId === bookId).map(w => _jsxs("div", { className: css.row, children: [w.title, " \u00B7 ", t('wbArchived'), cmd(t('wbOn'), () => mutate({ action: 'archive', workbookId: w.id, archived: false }))] }, w.id))] })] })] }), lessonId && chosen, !!sections.length && _jsxs(_Fragment, { children: [_jsxs("div", { className: css.row, children: [_jsx("h3", { children: zh ? '练习章节' : 'Practice sections' }), !lessonId && cmd(scans ? (zh ? '返回章节' : 'Back to sections') : (zh ? '管理扫描资料' : 'Manage scans'), () => setScans(!scans))] }), !showScans && _jsxs("div", { className: css.lessonPageList, children: [_jsx("strong", { children: progress(t, sections.reduce((n, s) => n + s.done, 0), sections.reduce((n, s) => n + s.total, 0), sections.reduce((n, s) => n + s.wrong, 0)) }), sections.map(s => _jsxs("div", { className: css.pageRow, children: [_jsxs("div", { className: css.pageInfo, children: [_jsx("strong", { children: s.scope.kind === 'pending' && !zh ? 'Unassigned' : s.title }), _jsx("span", { className: css.pageSubLine, children: progress(t, s.done, s.total, s.wrong) })] }), !s.total || s.editing || s.scope.kind === 'pending' ? cmd(t('wbPageManage'), () => open(s.pageIds.find(id => rows.some(r => r.id === id && r.state === 'edit')) ?? s.pageIds[0])) :
                                        cmd(t(s.review ? 'wbCheck' : s.done === s.total ? 'wbDone' : s.written || s.done ? 'wbContinuing' : 'wbOpen'), () => openSection(s), s.done < s.total)] }, s.id)), lessonId && canStartPaper && _jsxs("div", { className: css.toolButtons, children: [cmd(t('wbStartLessonPaper').replace('{n}', String(paperCount)), () => launchPaper(paperPages.map(r => r.id), 'online')), cmd(t('wbPrintLessonPaper'), () => launchPaper(paperPages.map(r => r.id), 'paper'))] })] })] }), showScans && _jsxs(_Fragment, { children: [!lessonId && current && book?.index && rows.length > 0 && _jsxs("div", { className: css.row, children: [cmd(zh ? '核对历史关联' : 'Reconcile historical links', () => run(async (signal) => {
                                const { reconciled } = await call({ action: 'reconcile', workbookId: current.id, indexHash: book.index.review.candidateSha256 }, signal);
                                if (reconciled) {
                                    const { sources, pages, unresolved } = reconciled;
                                    setReport({ id: current.id, message: zh ? `补回 ${sources} 道错题来源，更新 ${pages} 页，${unresolved} 页待核对` : `${sources} sources restored, ${pages} pages updated, ${unresolved} pages need review` });
                                }
                                await refresh(signal);
                            })), report?.id === current.id && _jsx("span", { role: "status", children: report.message })] }), !current && _jsxs("div", { className: css.emptyCard, children: [t(lessonId ? 'wbNoBook' : 'wbNoWork'), manage && cmd(t('wbCreate'), manage)] }), current && !lessonId && rows.length > 0 && _jsx("div", { className: css.metrics, children: [['wbStatTotal', rows.length], ['wbStatDone', doneCount], ['wbStatReady', readyCount], ['wbStatPending', editCount], ['wbStatPhoto', photoCount]].map(([key, count]) => _jsxs("div", { children: [_jsx("span", { children: t(key) }), _jsx("strong", { children: count })] }, key)) }), current && !lessonId && _jsxs(_Fragment, { children: [jobs.map(job => _jsxs("div", { className: css.noticeCard, children: [_jsxs("div", { children: [_jsxs("strong", { children: [t(jobsByState[job.state]), " \u00B7 ", job.items.filter(item => item.phase === 'done').length, "/", job.items.length] }), !!job.message && _jsx("p", { children: job.message })] }), job.state === 'paused' || job.state === 'failed' ? _jsxs(_Fragment, { children: [job.items.some(item => ['blocked', 'running'].includes(item.phase)) && _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: retryUncertain, onChange: event => setRetryUncertain(event.target.checked) }), t('wbRetryCharge')] }), cmd(t('wbResume'), () => jobCommand(job, 'resume'), true, !retryUncertain && job.items.some(item => ['blocked', 'running'].includes(item.phase)))] }) : !['idle'].includes(job.state) && cmd(t('wbPause'), () => jobCommand(job, 'pause'))] }, job.id)), problems.length > 0 && _jsxs("div", { className: css.noticeCard, children: [_jsx("h3", { children: t('wbIssue') }), [...new Set(problems.map(problem => problem.kind))].map(kind => { const issue = problems.find(problem => problem.kind === kind); const canRequest = ['gap', 'number', 'order', 'spread', 'quality', 'review'].includes(kind); return _jsxs("div", { className: css.row, children: [_jsxs("strong", { children: [t(issueNames[kind]), " \u00B7 ", new Set(problems.filter(problem => problem.kind === kind).flatMap(problem => problem.pageIds)).size] }), _jsxs("div", { className: css.pageActions, children: [cmd(t('wbReviewIntake'), () => { const first = issue.pageIds[0]; if (first)
                                                        openIntake(first); }), canRequest && cmd(t('wbRequestRecapture'), () => requestRecapture(kind, issue))] })] }, kind); })] }), _jsxs("div", { className: css.toolsGroup, children: [_jsxs("details", { open: hasPendingIntake, className: css.fold, children: [_jsxs("summary", { children: [t('wbBatchTools'), selectedPages.length > 0 ? ` · ${t('wbSelected').replace('{n}', String(selectedPages.length))}` : ''] }), _jsx("div", { className: css.foldBody, children: _jsxs("div", { className: css.toolButtons, children: [cmd(t('wbPreflight'), runPreflight), cmd(t('wbSelectAll'), () => setSelectedPages(selectEligible('organize'))), cmd(t('wbTrial'), () => previewPlan('organize', selectEligible('organize').slice(0, 5))), cmd(t('wbOrganize'), () => previewPlan('organize', selectedPages.length ? selectedPages : selectEligible('organize'))), cmd(t('wbTranscribe'), () => previewPlan('transcribe', selectedPages.length ? selectedPages : selectEligible('transcribe'))), _jsx("small", { children: t('wbSelected').replace('{n}', String(selectedPages.length)) })] }) })] }), _jsxs("details", { open: !rows.length, className: css.fold, children: [_jsx("summary", { children: t('wbNew') }), _jsxs("div", { className: css.foldBody, children: [_jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbStart'), _jsx("input", { type: "number", min: 1, max: 9999, value: start, onChange: e => setStart(Number(e.target.value)) })] }), _jsxs("label", { children: [t('wbPhotos'), _jsx("input", { ref: fileInput, type: "file", accept: types, multiple: true, onChange: e => { setFiles(Array.from(e.target.files ?? [])); setSaved(0); } }, current.id)] }), _jsxs("label", { children: [t('wbCamera'), _jsx("input", { type: "file", capture: "environment", accept: types, onChange: e => { setFiles(Array.from(e.target.files ?? [])); setSaved(0); if (fileInput.current)
                                                                            fileInput.current.value = ''; } })] })] }), _jsx("small", { children: t('wbUploadHelp') }), !!files.length && _jsx("ol", { start: start, children: files.map((f, i) => _jsx("li", { children: f.name }, i)) }), _jsx("p", { children: t('wbVision') }), _jsxs("div", { className: css.toolButtons, children: [cmd(t('wbKeep'), () => upload(false), true, !files.length), cmd(t('wbAuto'), () => upload(true), false, !files.length)] })] })] })] })] }), saved > 0 && _jsx("p", { role: "status", children: t('wbPartial').replace('{n}', String(saved)) }), current && _jsxs("div", { className: lessonId ? css.lessonDirectory : css.directoryCard, children: [_jsxs("div", { className: css.directoryHead, children: [_jsxs("div", { className: css.row, children: [_jsx("h3", { children: t('wbDirectory') }), rows.length > 3 && _jsx("input", { className: css.filterInput, type: "search", placeholder: t('wbFilter'), value: filter, onChange: e => setFilter(e.target.value) })] }), !lessonId && rows.length > 0 && _jsx("div", { className: css.stateFilters, role: "group", "aria-label": t('wbFilterState'), children: [
                                            ['all', t('wbFilterAll'), rows.length],
                                            ['ready', t('wbStatReady'), readyCount],
                                            ['complete', t('wbStatDone'), doneCount],
                                            ['edit', t('wbStatPending'), editCount],
                                            ['photo', t('wbStatPhoto'), photoCount],
                                        ].map(([key, label, count]) => _jsxs(Button, { size: "sm", variant: stateFilter === key ? 'primary' : 'outline', "aria-pressed": stateFilter === key, onClick: () => setStateFilter(key), children: [label, " (", count, ")"] }, key)) })] }), lessonId && !rows.length && _jsxs("div", { className: css.row, children: [t('wbNoPages'), manage && cmd(t('wbNew'), manage)] }), lessonId && canStartPaper && _jsxs("div", { className: css.noticeCard, children: [_jsxs("div", { children: [_jsx("strong", { children: t('wbStartLessonPaper').replace('{n}', String(paperCount)) }), _jsx("p", { children: t('wbPaperHint') })] }), _jsxs("div", { className: css.pageActions, children: [cmd(t('wbStartLessonPaper').replace('{n}', String(paperCount)), () => launchPaper(paperPages.map(r => r.id), 'online'), true), cmd(t('wbPrintLessonPaper'), () => launchPaper(paperPages.map(r => r.id), 'paper'))] })] }), !lessonId && rows.length > 0 && !visibleRows.length && _jsx("p", { className: css.emptyInline, children: t('searchEmpty') }), _jsx("div", { className: lessonId ? css.lessonPageList : css.pageList, children: pagedRows.visible.map(listRow) }), pagedRows.hasMore && _jsxs("div", { className: css.row, children: [cmd(`${t('wbShowMore')} · ${pagedRows.visibleCount}/${pagedRows.total}`, pagedRows.showMore), cmd(t('wbShowAll'), pagedRows.showAll)] })] })] })] });
    function detail(p) {
        const done = settled(p);
        const edit = mode === 'edit', answering = mode === 'answer', stale = p.indexHash !== book?.index?.review.candidateSha256;
        const outstanding = p.questions.filter((_, i) => !done.has(i));
        const wrong = outstanding.filter(q => q.status === 'wrong' || q.status === 'partial').length;
        const skipped = outstanding.filter(q => q.status === 'blank').length;
        const locked = p.state === 'review' || !!p.results.length;
        const patch = (changes) => { setDirty(true); setConfirm(undefined); setPage({ ...p, ...changes }); };
        const change = (i, changes) => {
            const q = { ...p.questions[i], ...changes };
            if (changes.response !== undefined || changes.teacher !== undefined || changes.reference !== undefined)
                q.status = suggested(q);
            patch({ questions: p.questions.map((v, j) => j === i ? q : v) });
        };
        const write = { pageId: p.id, revision: p.revision };
        const save = (final) => {
            if (!p.questions.length || !book?.index) {
                setError(t('wbInput'));
                return;
            }
            mutate({ action: 'save', ...write, number: p.number, lessons: p.lessons, indexHash: book.index.review.candidateSha256, title: p.title, date: p.date, questions: p.questions, confirm: final }, final ? 'view' : 'edit');
        };
        const answer = (submit) => mutate({ action: 'answer', ...write, answers: p.questions.map(q => q.response), submit }, submit ? 'edit' : 'view');
        const historyPhoto = p.photos.find(item => item.id === p.sourceId) ?? p.photos[0];
        const showImage = historyPhoto && _jsxs("div", { className: css.stack, children: [_jsxs("div", { className: css.row, children: [cmd(t('wbShow'), () => setPhoto(photo ? '' : historyPhoto.id)), photo && _jsx("select", { "aria-label": t('wbImage'), value: photo, onChange: e => setPhoto(e.target.value), children: p.photos.map((v, i) => _jsxs("option", { value: v.id, children: [v.id === p.answerKey ? t('wbKeyPhoto') : t('wbImage'), " ", i + 1] }, v.id)) })] }), photo && src && _jsx("a", { href: src, target: "_blank", rel: "noreferrer", children: _jsx("img", { className: css.photo, alt: pageTitle, src: src }) })] });
        const organization = intakeById.get(p.id)?.organization;
        const shownTitle = organization?.printedPage ? `${current?.title} · ${organization.section} · ${organization.printedPage}` : `${current?.title} · ${pageTitle}`;
        return _jsxs(_Fragment, { children: [_jsxs("div", { className: css.row, children: [_jsx("h3", { children: shownTitle }), cmd(t('wbBack'), close)] }), stale && p.indexHash && _jsx("p", { role: "alert", children: t('wbStale') }), !dirty && !lessonId && book?.index && p.questions.length > 0 && p.state !== 'draft' && p.state !== 'photo' && (edit || mode === 'view') && _jsx(KnowledgePointReview, { book: book, page: p, zh: zh, save: (lessons, attributions) => mutate({ action: 'review-skills', ...write, indexHash: book.index.review.candidateSha256, lessons, attributions }, mode) }, `${p.id}:${p.revision}:${book.index.review.candidateSha256}`), !dirty && !lessonId && book?.index && !!p.questions.length && (edit || mode === 'view') && _jsx(AssignQuestions, { page: p, lessons: lessons, units: (catalog.units ?? []).filter(u => u.bookId === bookId), zh: zh, t: t, save: assignments => mutate({ action: 'assign', ...write, assignments, indexHash: book.index.review.candidateSha256 }, mode) }, `${p.id}:${p.revision}`), !dirty && !lessonId && !!p.questions.length && (edit || mode === 'view') && _jsx(AssignMaterials, { page: p, pages: rows, zh: zh, save: (index, pageIds) => mutate({ action: 'materials', ...write, index, pageIds }, mode) }, p.id + '/' + p.revision), p.questions.length > 0 && _jsx("p", { children: progress(t, done.size, p.questions.length, p.results.filter(r => r.round === questionRound(p, r.index) && (r.question.status === 'wrong' || r.question.status === 'partial')).length) }), mode === 'intake' && intakeDraft ? _jsxs("div", { className: css.stack, children: [showImage, _jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbRole'), _jsx("select", { value: intakeDraft.role, onChange: event => { const role = event.target.value; setIntakeDraft({ ...intakeDraft, role, lessons: ['practice', 'test'].includes(role) ? intakeDraft.lessons : [], answerFor: role === 'answer_key' ? intakeDraft.answerFor : [] }); }, children: Object.keys(roleNames).map(role => _jsx("option", { value: role, children: t(roleNames[role]) }, role)) })] }), _jsxs("label", { children: [t('wbSection'), _jsx("input", { value: intakeDraft.section, maxLength: 80, onChange: event => setIntakeDraft({ ...intakeDraft, section: event.target.value }) })] }), _jsxs("label", { children: [t('wbPrintedPage'), _jsx("input", { value: intakeDraft.printedPage, maxLength: 40, onChange: event => setIntakeDraft({ ...intakeDraft, printedPage: event.target.value }) })] })] }), _jsxs("label", { children: [t('wbBookTitle'), _jsx("input", { value: intakeDraft.title, maxLength: 240, onChange: event => setIntakeDraft({ ...intakeDraft, title: event.target.value }) })] }), (intakeDraft.role === 'practice' || intakeDraft.role === 'test') && _jsxs("details", { open: true, children: [_jsx("summary", { children: t('wbLesson') }), _jsx("div", { className: css.links, children: lessons.map(lesson => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: intakeDraft.lessons.includes(lesson.id), onChange: event => setIntakeDraft({ ...intakeDraft, lessons: event.target.checked ? [...new Set([...intakeDraft.lessons, lesson.id])] : intakeDraft.lessons.filter(id => id !== lesson.id) }) }), lesson.unit, " \u00B7 ", lesson.title] }, lesson.id)) })] }), (intakeDraft.role === 'practice' || intakeDraft.role === 'test') && _jsxs("label", { children: [t('wbDuplicateOf'), _jsxs("select", { value: intakeDraft.duplicateOf ?? '', onChange: event => setIntakeDraft({ ...intakeDraft, duplicateOf: event.target.value || null }), children: [_jsx("option", { value: "", children: t('wbStateNone') }), rows.filter(row => row.id !== p.id).map(row => _jsxs("option", { value: row.id, children: [t('wbHeader').replace('{n}', String(row.number)), " \u00B7 ", intakeById.get(row.id)?.organization?.printedPage || ''] }, row.id))] })] }), intakeDraft.role === 'spread' && intakeById.get(p.id)?.approval === 'manual' && _jsxs("div", { className: css.row, children: [cmd(t('wbSplitLeftRight'), () => run(async (signal) => { await call({ action: 'split-spread', pageId: p.id, revision: p.revision, intakeRevision: intakeById.get(p.id).revision, axis: 'vertical' }, signal); await refresh(signal); close(); })), cmd(t('wbSplitTopBottom'), () => run(async (signal) => { await call({ action: 'split-spread', pageId: p.id, revision: p.revision, intakeRevision: intakeById.get(p.id).revision, axis: 'horizontal' }, signal); await refresh(signal); close(); }))] }), intakeDraft.role === 'answer_key' && _jsxs("div", { className: css.stack, children: [intakeDraft.answerFor.map((range, index) => _jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbSection'), _jsx("input", { value: range.section, onChange: event => setIntakeDraft({ ...intakeDraft, answerFor: intakeDraft.answerFor.map((item, i) => i === index ? { ...item, section: event.target.value } : item) }) })] }), _jsxs("label", { children: [t('wbRangeStart'), _jsx("input", { type: "number", min: 1, value: range.from, onChange: event => setIntakeDraft({ ...intakeDraft, answerFor: intakeDraft.answerFor.map((item, i) => i === index ? { ...item, from: Math.max(1, Number(event.target.value)) } : item) }) })] }), _jsxs("label", { children: [t('wbRangeEnd'), _jsx("input", { type: "number", min: 1, value: range.to, onChange: event => setIntakeDraft({ ...intakeDraft, answerFor: intakeDraft.answerFor.map((item, i) => i === index ? { ...item, to: Math.max(1, Number(event.target.value)) } : item) }) })] }), cmd(t('wbRemoveRange'), () => setIntakeDraft({ ...intakeDraft, answerFor: intakeDraft.answerFor.filter((_, i) => i !== index) }))] }, index)), cmd(t('wbAddRange'), () => setIntakeDraft({ ...intakeDraft, answerFor: [...intakeDraft.answerFor, { section: intakeDraft.section || 'main', from: 1, to: 1 }] }))] }), _jsx("div", { className: css.row, children: [['handwriting', 'wbHandwriting'], ['marks', 'wbMarks']].map(([field, label]) => _jsxs("label", { children: [t(label), _jsx("select", { value: intakeDraft[field], onChange: event => setIntakeDraft({ ...intakeDraft, [field]: event.target.value }), children: ['none', 'present', 'unclear'].map(value => _jsx("option", { value: value, children: t(value === 'none' ? 'wbStateNone' : value === 'present' ? 'wbStatePresent' : 'wbStateUnclear') }, value)) })] }, field)) }), intakeDraft.issues.length > 0 && _jsxs("fieldset", { className: css.issueList, children: [_jsx("legend", { children: t('wbIssue') }), intakeDraft.issues.map(issue => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: acceptedIssues.includes(issue), onChange: event => setAcceptedIssues(items => event.target.checked ? [...new Set([...items, issue])] : items.filter(value => value !== issue)) }), t(issueNames[issue]), " \u00B7 ", t('wbAcceptIssue')] }, issue))] }), _jsxs("label", { children: [t('wbEvidence'), _jsx("textarea", { value: intakeDraft.evidence, maxLength: 3000, onChange: event => setIntakeDraft({ ...intakeDraft, evidence: event.target.value }) })] }), _jsx("div", { className: css.actions, children: cmd(t('wbSaveIntake'), saveIntake, true) })] }) : edit ? _jsxs("div", { className: css.stack, children: [showImage, p.state === 'photo' && _jsxs(_Fragment, { children: [_jsx("p", { children: t('wbVision') }), _jsxs("div", { className: css.row, children: [(() => {
                                            const summary = (catalog.pages ?? []).find(row => row.id === p.id);
                                            return summary && canTranscribe(summary)
                                                ? cmd(t('wbTranscribe'), () => previewPlan('transcribe', [p.id]), true)
                                                : cmd(t('wbReviewIntake'), () => openIntake(p.id), true);
                                        })(), !p.questions.length && cmd(t('wbManual'), () => patch({ questions: [blank(0)], state: 'edit' }))] })] }), p.state !== 'review' && p.state !== 'complete' && _jsxs("details", { children: [_jsx("summary", { children: t('wbPhotos') }), photoField(t('wbPhoto'), 'work'), photoField(t('wbKey'), 'key')] }), _jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbNumber'), _jsx("input", { type: "number", min: 1, max: 9999, value: p.number, onChange: e => patch({ number: Number(e.target.value) }) })] }), _jsxs("label", { children: [t('wbBookTitle'), _jsx("input", { value: p.title, maxLength: 240, onChange: e => patch({ title: e.target.value }) })] })] }), !p.results.length && _jsxs("details", { open: !p.lessons.length || stale, children: [_jsxs("summary", { children: [t('wbLesson'), " \u00B7 ", lessons.filter(l => p.lessons.includes(l.id)).map(l => l.title).join(' / ')] }), _jsx("div", { className: css.links, children: lessons.map(l => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: p.lessons.includes(l.id), onChange: e => patch({ lessons: e.target.checked ? [...p.lessons, l.id] : p.lessons.filter(v => v !== l.id) }) }), l.unit, " \u00B7 ", l.title] }, l.id)) })] }), p.submitted === null && _jsxs("label", { children: [t('wbDate'), _jsx("input", { type: "date", value: p.date, onChange: e => patch({ date: e.target.value }) })] }), p.questions.map((q, i) => done.has(i) ? _jsxs("p", { children: [q.number, " \u00B7 ", t(labels[q.status]), " \u00B7 ", q.prompt] }, i) : _jsxs("div", { className: css.question, children: [_jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbQuestion'), _jsx("input", { value: q.number, readOnly: locked, maxLength: 40, onChange: e => change(i, { number: e.target.value }) })] }), !locked && cmd(t('wbRemove'), () => patch({ questions: p.questions.filter((_, j) => i !== j) }))] }), _jsxs("label", { children: [t('wbPrompt'), _jsx("textarea", { readOnly: locked, value: q.prompt, onChange: e => change(i, { prompt: e.target.value }) })] }), _jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbHand'), _jsx("input", { value: q.response, onChange: e => change(i, { response: e.target.value }) })] }), _jsxs("label", { children: [t('wbReference'), _jsx("input", { value: q.reference, onChange: e => change(i, { reference: e.target.value }) })] })] }), q.responseEvidence && _jsxs("p", { children: [t('wbFirst'), " \u00B7 ", q.responseEvidence.firstResponse ?? t('wbUnknownFirst'), " ", q.responseEvidence.correctedResponse && _jsxs(_Fragment, { children: [t('wbCorrection'), " \u00B7 ", q.responseEvidence.correctedResponse] })] }), _jsxs("div", { className: css.row, children: [_jsxs("label", { children: [t('wbMark'), _jsx("select", { value: q.teacher, onChange: e => { const teacher = e.target.value; if (teacher === 'correct' || teacher === 'wrong' || teacher === 'none' || teacher === 'unclear')
                                                        change(i, { teacher }); }, children: ['none', 'correct', 'wrong', 'unclear'].map(v => _jsx("option", { value: v, children: t(labels[v]) }, v)) })] }), _jsxs("label", { children: [t('wbDecision'), _jsx("select", { value: q.status, onChange: e => { const status = e.target.value; if (status === 'blank' || status === 'correct' || status === 'wrong' || status === 'partial' || status === 'pending')
                                                        change(i, { status }); }, children: ['blank', 'pending', 'unclear', 'correct', 'partial', 'wrong'].map(v => _jsx("option", { value: v, disabled: v === 'unclear' || (v === 'blank' ? !!q.response.trim() : !q.response.trim()), children: t(labels[v]) }, v)) })] })] }), q.reference.trim() && q.response.trim() && ['correct', 'wrong'].includes(q.teacher) && (q.teacher === 'correct') !== (q.reference.trim() === q.response.trim()) && _jsx("p", { children: t('wbConflict') })] }, i)), !locked && cmd(t('wbAddQ'), () => patch({ questions: [...p.questions, blank(p.questions.length)] }), false, p.questions.length >= 100), !!p.questions.length && _jsx("div", { className: css.actions, children: confirm === 'save' ? _jsxs(_Fragment, { children: [_jsx("span", { children: t('wbConfirm').replace('{w}', String(wrong)).replace('{n}', String(skipped)) }), cmd(t('wbCancel'), () => setConfirm(undefined)), cmd(t('wbFinal'), () => save(true), true)] }) : _jsxs(_Fragment, { children: [cmd(t('wbSave'), () => save(false)), cmd(t('wbCheck'), () => setConfirm('save'), true)] }) })] }) : mode === 'history' ? _jsxs(_Fragment, { children: [cmd(t('wbCurrent'), () => setMode('view')), [...p.results].sort((a, b) => b.round - a.round || a.index - b.index).map(r => _jsxs("div", { className: css.question, children: [_jsxs("small", { children: [t('wbDates').replace('{n}', String(r.round + 1)), " \u00B7 ", r.at ? new Date(r.at).toLocaleDateString() : t('wbUnknown')] }), _jsxs("h3", { children: [r.question.number, "\u3000", r.question.prompt] }), _jsxs("p", { children: [t(labels[r.question.status]), " \u00B7 ", r.question.response] }), r.question.reference && _jsxs("p", { children: [t('wbReference'), " \u00B7 ", r.question.reference] })] }, r.round + '-' + r.index))] }) : _jsxs(_Fragment, { children: [!answering && openWorkbookPaper && p.questions.length > 0 && p.state !== 'review' && _jsxs("div", { className: css.row, children: [cmd(t('wbStartPaper'), () => launchPaper([p.id], 'online'), true, stale), cmd(t('wbPageManage'), () => display(p, p.state === 'photo' || p.state === 'edit' || p.state === 'review' ? 'edit' : 'view')), !!p.results.length && cmd(t('wbHistory'), () => setMode('history'))] }), !answering && !(openWorkbookPaper && p.questions.length > 0 && p.state !== 'review') && _jsxs("div", { className: css.row, children: [p.state === 'complete' ? (confirm === 'retake' ? _jsxs(_Fragment, { children: [t('wbConfirmRetake'), cmd(t('wbCancel'), () => setConfirm(undefined)), cmd(t('wbRetake'), () => mutate({ action: 'retake', ...write }, 'answer'), true)] }) : cmd(t('wbRetake'), () => setConfirm('retake'), true, stale)) :
                                    cmd(p.state === 'draft' ? t('wbContinuing') : done.size ? t('wbRemaining').replace('{n}', String(outstanding.length)) : t('wbOpen'), () => { setMode('answer'); setPhoto(''); }, true, stale), !!p.results.length && cmd(t('wbHistory'), () => setMode('history'))] }), !answering && _jsxs("details", { children: [_jsx("summary", { children: t('wbParent') }), showImage, p.state !== 'draft' && cmd(t('wbEdit'), () => display(p, 'edit')), p.state === 'ready' && photoField(t('wbPhoto'), 'work')] }), p.questions.map((q, i) => done.has(i) && answering ? null : _jsxs("div", { className: css.question, children: [_jsxs("h3", { children: [q.number, "\u3000", q.prompt] }), answering ? _jsx("textarea", { "aria-label": q.number + ' ' + t('wbAnswer'), placeholder: t('wbAnswer'), value: q.response, onChange: e => change(i, { response: e.target.value }) }) : done.has(i) && _jsx("p", { children: t('wbDone') })] }, i)), answering && _jsxs("div", { className: css.actions, children: [cmd(t('wbSave'), () => answer(false)), cmd(t('wbSubmit'), () => answer(true), true)] })] })] });
    }
    const initialLoading = busy && catalog.books === undefined;
    return _jsxs("section", { className: `${css.root} study-surface`, "aria-label": t('workbooks'), children: [_jsxs("div", { className: css.row, children: [_jsx("h2", { children: t(lessonId ? 'practiceBook' : 'workbooks') }), cmd(t('wbRetry'), () => { if (!eligible.length)
                        onRefresh?.(); run(async (signal) => { await refresh(signal); if (page) {
                        const result = await call({ action: 'page', pageId: page.id }, signal);
                        if (result.page)
                            display(result.page);
                    } }); })] }), error && _jsx("p", { role: "alert", className: css.alert, children: error }), initialLoading ? _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('loading'), children: _jsx("span", {}) }) : _jsx("fieldset", { disabled: busy, children: !eligible.length ? _jsx("p", { children: t('wbNeedBook') }) : page ? detail(page) : practice ?
                    _jsx(SectionPractice, { ...practice, t: t, zh: zh, read: async (pageId, photoId, signal) => (await call({ action: 'image', pageId, photoId }, signal)).image, submit: c => openSection(practice.section, c), back: close, open: open }, practice.section.id + practice.items.map(i => i.revision).join(',')) : directory }), plan && _jsxs("div", { className: css.question, children: [_jsx("strong", { children: t('wbPlanTitle') }), _jsx("p", { children: t('wbModelCalls').replace('{n}', String(plan.scanCalls)) }), _jsxs("p", { children: [t('wbReviewCalls').replace('{min}', String(plan.minReviewCalls)).replace('{max}', String(plan.maxReviewCalls)), " \u00B7 ", plan.reviewModel] }), _jsx("p", { children: t('wbReviewReserve').replace('{n}', (plan.maxReviewCalls * plan.reviewReserveUsd).toFixed(2)) }), !plan.configured && _jsx("p", { role: "alert", children: t('wbBudgetUnavailable') }), cmd(t('wbQueue'), confirmPlan, true, !plan.configured), cmd(t('wbCancel'), () => setPlan(undefined))] }), audio, mistakes] });
}
//# sourceMappingURL=workbooks.js.map