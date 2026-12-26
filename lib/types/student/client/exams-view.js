import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Study paper authoring, attempts and parent review inside DSH's existing main panel. */
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { knowledgeAddress } from "./resource.js";
import { AttemptSession } from "./exams-attempt-session.js";
import { examAddress } from "./exams-resource.js";
import { sameSessionList, selectStudentSessions, useLibraryWorkspace } from "./library-workspace.js";
import { TextDiffView, useBeforeUnloadGuard } from "./client-utils.js";
import { ANSWER_RULE_DEFS, ExamDraftEditor, ExamSetup, questionAnswerRules } from "./exams-setup.js";
import { ExamMathText, ExamPaper, QuestionAnswerArea, QuestionPassage, printExam } from "./exams-paper.js";
import { MathSymbolBar } from "./math-symbol-bar.js";
import { MathDiagramSvg } from "./math-diagram-svg.js";
import { MathColumnCalcInput } from "./math-column-calc.js";
import { diagnoseColumnWork, parseColumnArithmetic, parseColumnWorkAnswer } from "../exams/column-calc.js";
import { examQuestionCropRect } from "../exams/crop.js";
import { examQuestionPage } from "../exams/schema.js";
import { WORKBOOK_ORAL_DONE_ANSWER, WORKBOOK_VISUAL_DONE_ANSWER } from "../exams/workbook-paper.js";
import { setCompanionExamQuiet } from "./companion/companion-bus.js";
import { ExamListeningPrompt } from "./exams-audio.js";
import { DictationPlayer } from "./dictation-player.js";
import { diffEnglishSpelling, diffLearnerText } from "./text-diff.js";
import { profileAddress } from "./profile-resource.js";
import css from './exams.module.css';
const SchoolPaperManager = lazy(() => import("./school-papers-view.js").then(module => ({ default: module.SchoolPaperManager })));
function isVersion(value) { return 'version' in value; }
function isAttempt(value) { return 'id' in value; }
function emptyReview(version) { return version.questions.map(question => ({ questionId: question.id, response: '', status: 'pending', score: null, reason: '' })); }
function pendingCount(rows) { return rows.filter(row => row.score === null || row.status === 'pending' || row.status === 'unreadable').length; }
function resultPoints(rows) { return rows.reduce((sum, row) => sum + (row.score ?? 0), 0); }
function subjectName(value, t) { return t(value); }
function trueFalseOptions(question, t) {
    const accepted = question.acceptedAnswers.map(item => item.trim().toLowerCase());
    if (accepted.some(item => item === '正确' || item === '错误'))
        return ['正确', '错误'];
    if (accepted.some(item => item === '对' || item === '错'))
        return ['对', '错'];
    if (accepted.some(item => item === 'true' || item === 'false'))
        return ['True', 'False'];
    if (accepted.some(item => item === '√' || item === '×'))
        return ['√', '×'];
    return [t('trueOption'), t('falseOption')];
}
function formatElapsed(seconds) {
    const clamped = Math.max(0, Math.floor(seconds));
    return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}
const workbookScanCache = new Map();
function WorkbookScanToggle({ sessionId, pageId, photoId, workbookImage, t }) {
    const key = `${pageId}:${photoId}`;
    const [src, setSrc] = useState(() => workbookScanCache.get(key) ?? '');
    useEffect(() => { setSrc(workbookScanCache.get(key) ?? ''); }, [key]);
    const toggle = () => {
        if (src) {
            setSrc('');
            return;
        }
        void workbookImage(sessionId, pageId, photoId).then(image => {
            const data = `data:${image.mediaType};base64,${image.data}`;
            workbookScanCache.set(key, data);
            setSrc(data);
        }).catch(() => setSrc(''));
    };
    return _jsxs("div", { className: css.scanToggle, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: toggle, children: t(src ? 'wbHideScan' : 'wbShowScan') }), src && _jsx("img", { className: css.scanPhoto, alt: t('wbShowScan'), src: src })] });
}
/** Select one workspace Session and keep it stable while exam records refresh. */
export function ExamsPage(props) {
    const navigation = props.useNavigation(value => value);
    const sessions = props.useSessions(selectStudentSessions, sameSessionList);
    const source = navigation.sessionId ?? (props.initialAttemptId ? sessions[0]?.id : undefined);
    const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions, source);
    const initialAttemptId = navigation.attemptId ?? props.initialAttemptId;
    const initialVersionId = navigation.versionId;
    return session ? _jsx(ExamsWorkspace, { props: props, session: session, workspaces: workspaces, selectWorkspace: selectWorkspace, ...(initialAttemptId ? { initialAttemptId } : {}), ...(initialVersionId ? { initialVersionId } : {}), navigationSequence: navigation.sequence }, session.cwd) : _jsx("main", { className: css.root, children: _jsxs("div", { className: css.page, children: [_jsx("h1", { children: props.t('title') }), _jsx("p", { children: props.t('empty') })] }) });
}
function ExamsWorkspace({ props, session, workspaces, selectWorkspace, initialAttemptId, initialVersionId, navigationSequence }) {
    const { examActions, t, useResource } = props;
    const [view, setView] = useState('list');
    const [version, setVersion] = useState(undefined), [versionId, setVersionId] = useState(''), [versionRevision, setVersionRevision] = useState(0), [sealed, setSealed] = useState(false);
    const [attempt, setAttempt] = useState(undefined), [review, setReview] = useState([]);
    const [corrections, setCorrections] = useState(false);
    const [refresh, setRefresh] = useState(0), [catalogRefresh] = useState(0);
    const [error, setError] = useState(''), [busy, setBusy] = useState(false), lock = useRef(false);
    const [retryGeneration, setRetryGeneration] = useState(false);
    const [tab, setTab] = useState('student'), [pairing, setPairing] = useState(undefined);
    const [answerDrafts, setAnswerDrafts] = useState({}), [hints, setHints] = useState({});
    const [dateDraft, setDateDraft] = useState(''), [durationDraft, setDurationDraft] = useState('');
    const [retryTranscription, setRetryTranscription] = useState(false);
    const [confirmSubmit, setConfirmSubmit] = useState(false);
    const profileResource = useResource(profileAddress(session.id, {}, catalogRefresh));
    const learnerGrade = profileResource.value?.profile?.fields?.grade;
    const [pendingStart, setPendingStart] = useState();
    const [elapsedSeconds, setElapsedSeconds] = useState(0);
    const requestIds = useRef(new Map());
    const transcriptionRequests = useRef(new Map());
    const active = useRef(undefined);
    useEffect(() => () => active.current?.close(), []);
    const printRef = useRef(null);
    const catalog = useResource(knowledgeAddress(session.id, { kind: 'catalog' }, catalogRefresh));
    const records = useResource(examAddress(session.id, { kind: 'list' }, refresh));
    const model = records.value?.papers && records.value.attempts ? { papers: records.value.papers, attempts: records.value.attempts, ...(records.value.workspaceId ? { workspaceId: records.value.workspaceId } : {}) } : { papers: [], attempts: [] };
    const books = catalog.value?.kind === 'catalog' ? catalog.value.books.filter(book => book.index && book.indexState === 'current' && book.book.enabled !== false) : [];
    const answers = new Map((attempt?.answers ?? []).map(row => [row.questionId, row.response]));
    const photoByPage = useMemo(() => new Map((attempt?.photos ?? []).filter(photo => photo.state === 'selected').map(photo => [photo.pageNumber, photo])), [attempt?.photos]);
    async function run(action) {
        if (lock.current)
            return false;
        lock.current = true;
        setBusy(true);
        setError('');
        try {
            await action();
            return true;
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('failed'));
            return false;
        }
        finally {
            lock.current = false;
            setBusy(false);
        }
    }
    function requestId(key) { if (!requestIds.current.has(key))
        requestIds.current.set(key, crypto.randomUUID()); return requestIds.current.get(key); }
    function applyVersionReceipt(receipt, options) {
        setVersion(receipt.version);
        setVersionId(receipt.versionId);
        setVersionRevision(receipt.revision);
        setSealed(options?.sealed ?? receipt.sealed);
        if (options?.tab)
            setTab(options.tab);
        if (options?.openPaper)
            setView('paper');
        if (options?.refresh)
            setRefresh(value => value + 1);
    }
    const isReviewDirty = (target) => !!target && (JSON.stringify(review) !== JSON.stringify(target.review) || dateDraft !== (target.actualDate ?? '') || durationDraft !== (target.durationMinutes?.toString() ?? ''));
    function startSetup() {
        setPendingStart(undefined);
        setVersion(undefined);
        setVersionId('');
        setVersionRevision(0);
        setSealed(false);
        setAttempt(undefined);
        setReview([]);
        setAnswerDrafts({});
        setTab('rubric');
        setView('setup');
    }
    async function saveDraft(announce = false) {
        if (!session || !version)
            throw new Error(t('failed'));
        const key = `draft:${version.paperId}:${versionId}:${versionRevision}:${JSON.stringify(version)}`;
        const result = await examActions.command(session.id, { action: 'save-draft', requestId: requestId(key), version, ...(versionId ? { versionId, revision: versionRevision } : {}) });
        if (!isVersion(result))
            throw new Error(t('failed'));
        requestIds.current.delete(key);
        applyVersionReceipt(result, { sealed: false, refresh: true });
        if (announce)
            props.notify?.(t('savedDraftNotice'), true);
        return result;
    }
    async function seal(revision) {
        if (!session || !versionId || !version)
            return;
        const result = await examActions.command(session.id, { action: 'seal', requestId: requestId(`seal:${versionId}:${revision}`), paperId: version.paperId, versionId, revision });
        if (!isVersion(result))
            throw new Error(t('failed'));
        applyVersionReceipt(result, { sealed: true, refresh: true });
        props.notify?.(t('sealedNotice'), true);
    }
    function requestStart(paperId, selectedVersionId, mode) {
        const hasExisting = model.attempts.some(item => item.versionId === selectedVersionId && item.mode === mode);
        if (!hasExisting) {
            void run(() => begin(paperId, selectedVersionId, mode));
            return;
        }
        setPendingStart({ paperId, versionId: selectedVersionId, mode });
    }
    async function begin(paperId, selectedVersionId, selectedMode) {
        if (!session)
            return;
        const key = `start:${selectedVersionId}:${selectedMode}`;
        const result = await examActions.command(session.id, { action: 'start', requestId: requestId(key), paperId, versionId: selectedVersionId, mode: selectedMode });
        if (!isAttempt(result))
            throw new Error(t('failed'));
        requestIds.current.delete(key);
        setPendingStart(undefined);
        openAttempt(result, version);
        setReview(result.review.length ? result.review : version ? emptyReview(version) : []);
        setView(selectedMode === 'online' ? 'attempt' : 'print');
        setRefresh(value => value + 1);
        setDateDraft(result.actualDate ?? '');
        setDurationDraft(result.durationMinutes?.toString() ?? '');
    }
    async function openVersionById(targetVersionId) {
        if (!session)
            return;
        const result = await examActions.command(session.id, { action: 'get-version', versionId: targetVersionId });
        if (!isVersion(result))
            throw new Error(t('failed'));
        setPendingStart(undefined);
        applyVersionReceipt(result, { tab: result.sealed ? 'student' : 'rubric', openPaper: true });
    }
    async function loadAttempt(id) {
        if (!session)
            return;
        const value = await examActions.command(session.id, { action: 'get-attempt', attemptId: id });
        if (!isAttempt(value))
            throw new Error(t('failed'));
        setPendingStart(undefined);
        const versionReply = await examActions.command(session.id, { action: 'get-version', versionId: value.versionId });
        if (!isVersion(versionReply))
            throw new Error(t('failed'));
        applyVersionReceipt({ ...versionReply, versionId: value.versionId });
        openAttempt(value, versionReply.version);
        setReview(value.review.length ? value.review : emptyReview(versionReply.version));
        setDateDraft(value.actualDate ?? '');
        setDurationDraft(value.durationMinutes?.toString() ?? '');
        setView(value.state === 'confirmed' ? 'result' : value.mode === 'paper' && value.state === 'in-progress' ? 'print' : value.state === 'review' || value.state === 'submitted' || value.mode === 'paper' ? 'review' : 'attempt');
    }
    const loadedNavigation = useRef(-1);
    function openAttempt(value, paper) {
        active.current?.close();
        const queue = new AttemptSession(value.workspaceId ?? model.workspaceId ?? session.cwd, value, async (attemptId, entry) => {
            const result = await examActions.command(session.id, { action: 'answer', attemptId, ...entry });
            if (!isAttempt(result) || result.id !== attemptId)
                throw new Error(t('failed'));
            return result;
        }, () => {
            if (active.current !== queue)
                return;
            setAnswerDrafts(queue.drafts);
            setAttempt(queue.current);
        }, reason => { if (active.current === queue)
            setError(reason instanceof Error ? reason.message : t('failed')); });
        active.current = queue;
        setAttempt(value);
        setConfirmSubmit(false);
        setHints(Object.fromEntries(paper.questions.filter(q => value.hintedQuestionIds.includes(q.id)).map(q => [q.id, q.hint])));
        setAnswerDrafts(queue.drafts);
        if (queue.dirty) {
            props.notify?.(t('restoredAnswers'), true);
            queue.schedule();
        }
    }
    function edit(questionId, response) {
        if (lock.current)
            return;
        setConfirmSubmit(false);
        active.current?.edit(questionId, response);
    }
    async function flushBeforeLeave() {
        if (view === 'attempt')
            await active.current?.flush();
        else if (view === 'review' && version && isReviewDirty(attempt))
            await saveReview();
        else if (view === 'paper' && version && !sealed)
            await saveDraft();
    }
    useEffect(() => {
        if (busy || (!initialAttemptId && !initialVersionId) || loadedNavigation.current === navigationSequence)
            return;
        loadedNavigation.current = navigationSequence;
        if (initialAttemptId) {
            void run(async () => { await flushBeforeLeave(); await loadAttempt(initialAttemptId); });
            return;
        }
        if (initialVersionId) {
            void run(async () => { await flushBeforeLeave(); await openVersionById(initialVersionId); });
        }
    }, [initialAttemptId, initialVersionId, navigationSequence, session.id, busy]);
    async function attemptCmd(key, command) {
        const result = await examActions.command(session.id, command);
        if (!isAttempt(result))
            throw new Error(t('failed'));
        requestIds.current.delete(key);
        setAttempt(result);
        setReview(result.review);
        return result;
    }
    async function submitAttempt() {
        if (!attempt)
            return;
        await flushBeforeLeave();
        const key = `submit:${attempt.id}`;
        await attemptCmd(key, { action: 'submit', requestId: requestId(key), attemptId: attempt.id });
        setView('review');
    }
    async function saveReview(announce = false) {
        if (!session || !attempt)
            throw new Error(t('failed'));
        const key = `review:${attempt.id}:${attempt.rowRevision}:${JSON.stringify(review)}:${dateDraft}:${durationDraft}`;
        const result = await attemptCmd(key, { action: 'review', requestId: requestId(key), attemptId: attempt.id, revision: attempt.rowRevision, actualDate: dateDraft || null, durationMinutes: durationDraft === '' ? null : Number(durationDraft), answers: review });
        setDateDraft(result.actualDate ?? '');
        setDurationDraft(result.durationMinutes?.toString() ?? '');
        if (announce)
            props.notify?.(t('reviewSavedNotice'), true);
        return result;
    }
    async function confirmResult() {
        if (!session || !attempt)
            return;
        const current = isReviewDirty(attempt) ? await saveReview() : attempt;
        const confirmKey = `confirm:${current.id}:${current.rowRevision}`;
        await attemptCmd(confirmKey, { action: 'confirm', requestId: requestId(confirmKey), attemptId: current.id, revision: current.rowRevision });
        setView('result');
        setRefresh(v => v + 1);
        props.notify?.(t('resultSaved'), true);
    }
    async function selectPhoto(pageNumber, photoId) {
        if (!attempt)
            return;
        const key = `select-photo:${attempt.id}:${attempt.rowRevision}:${pageNumber}:${photoId}`;
        await attemptCmd(key, { action: 'select-photo', requestId: requestId(key), attemptId: attempt.id, pageNumber, photoId, revision: attempt.rowRevision });
    }
    const updateReviewRow = (questionId, updater) => setReview(value => value.map(row => row.questionId === questionId ? updater(row) : row));
    async function transcribeAttempt() {
        if (!attempt)
            return;
        const key = `transcription:${attempt.id}:${attempt.rowRevision}`;
        let request = transcriptionRequests.current.get(key);
        if (!request) {
            request = crypto.randomUUID();
            transcriptionRequests.current.set(key, request);
        }
        try {
            const result = await examActions.recognize(session.id, attempt.id, request, attempt.rowRevision, retryTranscription);
            transcriptionRequests.current.delete(key);
            setRetryTranscription(false);
            setAttempt(result);
            setReview(result.review);
        }
        catch (error) {
            transcriptionRequests.current.delete(key);
            setRetryTranscription(true);
            throw error;
        }
    }
    useBeforeUnloadGuard(view === 'attempt' && !!active.current?.dirty);
    useEffect(() => {
        if (!attempt || !records.value?.attempts)
            return;
        const latest = records.value.attempts.find(item => item.id === attempt.id);
        if (!latest || latest.rowRevision <= attempt.rowRevision)
            return;
        if (view === 'review' && isReviewDirty(attempt)) {
            setError(t('conflict'));
            return;
        }
        setAttempt(latest);
        if (view === 'review') {
            setReview(latest.review);
            setDateDraft(latest.actualDate ?? '');
            setDurationDraft(latest.durationMinutes?.toString() ?? '');
        }
        if (view === 'attempt') {
            active.current?.update(latest);
            if (version)
                setHints(Object.fromEntries(version.questions.filter(q => latest.hintedQuestionIds.includes(q.id)).map(q => [q.id, q.hint])));
            if (latest.state !== 'in-progress') {
                setReview(latest.review);
                setView('review');
            }
        }
        if (latest.state === 'confirmed')
            setView('result');
    }, [records.value?.attempts, attempt?.id]);
    useEffect(() => {
        if (!pairing)
            return;
        const wait = pairing.expiresAt - Date.now();
        if (wait <= 0) {
            setPairing(undefined);
            return;
        }
        const timer = window.setTimeout(() => setPairing(undefined), wait);
        return () => window.clearTimeout(timer);
    }, [pairing]);
    useEffect(() => {
        // All attempts use the test's own hint policy, never a chat question's hint.
        setCompanionExamQuiet(view === 'attempt');
        return () => setCompanionExamQuiet(false);
    }, [view, version?.rules.kind]);
    useEffect(() => {
        if (view !== 'attempt' || !attempt) {
            setElapsedSeconds(0);
            return;
        }
        const startAt = attempt.startedAt || Date.now();
        const sync = () => setElapsedSeconds(Math.max(0, Math.floor((Date.now() - startAt) / 1000)));
        sync();
        const timer = window.setInterval(sync, 1000);
        return () => window.clearInterval(timer);
    }, [view, attempt?.id, attempt?.startedAt]);
    async function backToList() {
        setConfirmSubmit(false);
        await flushBeforeLeave();
        active.current?.close();
        setPendingStart(undefined);
        setRefresh(value => value + 1);
        setView('list');
    }
    const answeredCount = version ? version.questions.filter(question => (answerDrafts[question.id] ?? answers.get(question.id) ?? '').trim().length > 0).length : 0;
    const unansweredCount = version ? version.questions.length - answeredCount : 0;
    const titleBar = _jsxs("header", { className: css.header, children: [_jsxs("div", { children: [_jsx("h1", { children: t('title') }), _jsx("p", { children: view === 'attempt' ? t('focusExitHint') : t('intro') })] }), _jsxs("div", { className: css.actions, children: [view !== 'list' && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void run(backToList), children: t('back') }), view !== 'attempt' && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRefresh(value => value + 1), children: t('refresh') }), view === 'list' && _jsx(Button, { variant: "primary", onClick: startSetup, children: t('create') })] })] });
    return _jsx("main", { className: css.root, children: _jsxs("div", { className: css.page, children: [titleBar, pendingStart && _jsxs("section", { className: css.confirmBox, role: "alert", children: [_jsx("p", { children: t('retakeHelp') }), _jsx("p", { children: t(pendingStart.mode) }), _jsxs("div", { className: css.actions, children: [model.attempts.filter(item => item.versionId === pendingStart.versionId && item.mode === pendingStart.mode && item.state === 'in-progress').slice(0, 1).map(item => _jsxs(Button, { variant: "outline", disabled: busy, onClick: () => void run(async () => { await loadAttempt(item.id); setPendingStart(undefined); }), children: [t('continueAnswering'), " \u00B7 ", item.code] }, item.id)), _jsx(Button, { autoFocus: true, variant: "primary", disabled: busy, onClick: () => void run(() => begin(pendingStart.paperId, pendingStart.versionId, pendingStart.mode)), children: t('confirmStart') }), _jsx(Button, { variant: "ghost", disabled: busy, onClick: () => setPendingStart(undefined), children: t('cancel') })] })] }), workspaces.length > 1 && view !== 'attempt' && _jsxs("label", { className: css.workspace, children: [t('workspace'), _jsx("select", { value: session.cwd, disabled: busy, onChange: event => { const cwd = event.target.value; void run(async () => { await flushBeforeLeave(); selectWorkspace(cwd); }); }, children: workspaces.map(item => _jsx("option", { value: item.cwd, children: item.cwd }, item.id)) })] }), error && _jsx("p", { className: css.error, role: "alert", children: error }), records.status === 'failed' && _jsx("p", { className: css.error, role: "alert", children: records.failure?.message ?? t('failed') }), view === 'list' && _jsxs("section", { className: css.stack, children: [_jsx(Suspense, { fallback: null, children: _jsx(SchoolPaperManager, { sessionId: session.id, actions: examActions, t: t, run: run, busy: busy }, session.id) }), _jsxs("section", { children: [_jsx("span", { className: css.roleTag, children: t('studentSection') }), _jsx("h2", { children: t('attempts') }), records.status !== 'failed' && !model.attempts.length && _jsx("p", { className: css.note, children: t('none') }), model.attempts.map(item => _jsxs("article", { className: css.row, children: [_jsxs("div", { children: [_jsx("strong", { children: item.title }), _jsxs("small", { children: [item.code, " \u00B7 v", item.versionNumber, " \u00B7 ", t(item.mode)] })] }), _jsx("span", { className: css.state, children: t({ 'in-progress': 'inProgress', 'awaiting-pages': 'awaitingPages', review: 'review', confirmed: 'confirmed', submitted: 'submitted' }[item.state]) }), item.result && _jsxs("b", { children: [item.result.score, " / ", item.result.totalPoints] }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(() => loadAttempt(item.id)), children: t(item.state === 'confirmed' ? 'result' : item.state === 'in-progress' ? item.mode === 'online' ? 'continueAnswering' : 'reprint' : item.state === 'awaiting-pages' ? 'viewUploads' : 'manualReview') }), item.mode === 'paper' && item.state !== 'in-progress' && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => void run(async () => { await loadAttempt(item.id); setView('print'); }), children: t('reprint') })] }, item.id))] }), _jsxs("section", { children: [_jsx("span", { className: css.roleTag, children: t('parentSection') }), _jsx("h2", { children: t('papers') }), records.status !== 'failed' && !model.papers.length && _jsx("p", { className: css.note, children: t('empty') }), model.papers.map(card => _jsxs("article", { className: css.row, children: [_jsxs("div", { children: [_jsx("strong", { children: card.title }), _jsxs("small", { children: [subjectName(card.subject, t), " \u00B7 v", card.versionNumber, " \u00B7 ", t('paperStats').replace('{n}', String(card.questionCount)).replace('{p}', String(card.totalPoints))] })] }), _jsx("span", { className: css.state, children: t(card.sealed ? 'sealed' : 'draft') }), _jsxs("div", { className: css.actions, children: [card.latestAttemptId && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => void run(() => loadAttempt(card.latestAttemptId)), children: t('attempts') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => void run(() => openVersionById(card.versionId)), children: t(card.sealed ? 'preview' : 'edit') })] })] }, card.id))] })] }), view === 'setup' && _jsx(ExamSetup, { books: books, busy: busy, retryGeneration: retryGeneration, ...(props.onManageBooks ? { onManageBooks: props.onManageBooks } : {}), ...(examActions.createChineseSheet ? { createChineseSheet: request => { void run(async () => { applyVersionReceipt(await examActions.createChineseSheet(session.id, request), { sealed: false, tab: 'rubric', openPaper: true, refresh: true }); }); } } : {}), ...(examActions.listChineseWordbook ? { listChineseWordbook: bookId => examActions.listChineseWordbook(session.id, bookId) } : {}), ...(examActions.listChinesePassages ? { listChinesePassages: (bookId, lessonId) => examActions.listChinesePassages(session.id, bookId, lessonId) } : {}), ...(examActions.listChineseMistakes ? { listChineseMistakes: () => examActions.listChineseMistakes(session.id) } : {}), ...(examActions.createEnglishSheet ? { createEnglishSheet: request => { void run(async () => { applyVersionReceipt(await examActions.createEnglishSheet(session.id, request), { sealed: false, tab: 'rubric', openPaper: true, refresh: true }); }); } } : {}), ...(examActions.listEnglishWordbook ? { listEnglishWordbook: bookId => examActions.listEnglishWordbook(session.id, bookId) } : {}), ...(examActions.listEnglishMistakes ? { listEnglishMistakes: () => examActions.listEnglishMistakes(session.id) } : {}), learnerGrade: learnerGrade, createMentalMathDraft: draft => { void run(async () => { const result = await examActions.command(session.id, { action: 'save-draft', requestId: crypto.randomUUID(), version: draft }); if (!isVersion(result))
                        throw new Error(t('failed')); applyVersionReceipt(result, { sealed: false, tab: 'rubric', openPaper: true, refresh: true }); }); }, t: t, generate: request => { setRetryGeneration(false); void run(async () => { applyVersionReceipt(await examActions.generate(session.id, request), { sealed: false, openPaper: true, refresh: true }); }).then(success => { if (!success)
                        setRetryGeneration(true); }); } }), version && view === 'paper' && _jsxs("section", { className: css.stack, children: [_jsxs("div", { className: css.between, children: [_jsxs("div", { children: [_jsx("h2", { children: version.title }), _jsxs("p", { children: [version.scopeTitle, " \u00B7 ", t('paperStats').replace('{n}', String(version.questions.length)).replace('{p}', String(version.totalPoints)), " \u00B7 v", versionRevision ? model.papers.find(card => card.id === version.paperId)?.versionNumber ?? '' : ''] })] }), _jsx(SegmentedControl, { id: "exam-preview", label: t('preview'), value: tab, onChange: setTab, options: [{ value: 'student', label: t('studentPaper') }, { value: 'rubric', label: t('answerGuide') }] })] }), tab === 'student' ? _jsxs(_Fragment, { children: [_jsxs("div", { className: css.paperPreview, children: [_jsx("h2", { children: version.title }), _jsxs("p", { children: [version.scopeTitle, " \u00B7 ", t('paperStats').replace('{n}', String(version.questions.length)).replace('{p}', String(version.totalPoints))] }), version.questions.map((question, index) => (_jsxs("article", { className: css.question, children: [_jsx(QuestionPassage, { version: version, question: question, prevQuestion: index > 0 ? version.questions[index - 1] : undefined, t: t }), _jsxs("h3", { children: [index + 1, "."] }), _jsx(ExamMathText, { text: question.prompt, t: t }), question.mathDiagram && _jsx(MathDiagramSvg, { diagram: question.mathDiagram }), _jsx(ExamListeningPrompt, { question: question, bookId: version.bookId, sessionId: session.id, useResource: (useResource), synthesizeSpeech: examActions.synthesizeSpeech, t: t }), _jsxs("small", { children: [question.maxPoints, " ", t('points')] }), question.options.map((option, optionIndex) => _jsxs("div", { children: [_jsxs("span", { children: [String.fromCharCode(65 + optionIndex), ". "] }), _jsx(ExamMathText, { text: option, t: t })] }, `${optionIndex}:${option}`)), _jsx(QuestionAnswerArea, { question: question, t: t })] }, question.id)))] }), _jsx("p", { className: css.note, children: t('studentPrint') })] })
                            : _jsx(ExamDraftEditor, { sessionId: session.id, transcript: examActions.transcript, version: version, disabled: sealed, ...(books.find(book => book.book.id === version.bookId) ? { book: books.find(book => book.book.id === version.bookId) } : {}), change: setVersion, t: t }), _jsx("div", { className: css.actions, children: sealed ? _jsxs(_Fragment, { children: [_jsx(Button, { variant: "primary", disabled: busy, onClick: () => requestStart(version.paperId, versionId, version.firstMode), children: t(version.firstMode === 'online' ? 'startOnline' : 'startPaper') }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => requestStart(version.paperId, versionId, version.firstMode === 'online' ? 'paper' : 'online'), children: t(version.firstMode === 'online' ? 'startPaper' : 'startOnline') }), _jsx(Button, { variant: "ghost", disabled: busy, onClick: () => void run(async () => { const key = `new-version:${version.paperId}:${versionId}`; const next = await examActions.command(session.id, { action: 'new-version', requestId: requestId(key), paperId: version.paperId, versionId }); if (!isVersion(next))
                                            throw new Error(t('failed')); requestIds.current.delete(key); applyVersionReceipt(next, { sealed: false, tab: 'rubric' }); }), children: t('newVersion') })] }) : _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(() => saveDraft(true)), children: t('save') }), _jsx(Button, { variant: "primary", disabled: busy, onClick: () => void run(async () => { const saved = await saveDraft(); await seal(saved.revision); }), children: t('seal') })] }) })] }), view === 'attempt' && version && attempt && _jsxs("section", { className: css.stack, children: [_jsxs("div", { className: css.attemptBar, children: [_jsxs("div", { children: [_jsx("h2", { children: version.title }), _jsxs("p", { children: [attempt.code, " \u00B7 v", attempt.versionNumber, " \u00B7 ", t('online')] })] }), _jsxs("div", { className: css.actions, children: [_jsx("span", { className: css.state, children: t('answeredProgress').replace('{done}', String(answeredCount)).replace('{total}', String(version.questions.length)) }), _jsx("span", { className: css.state, children: t('elapsedTime').replace('{time}', formatElapsed(elapsedSeconds)) }), version.rules.timeLimitMinutes !== null && version.rules.timeLimitMinutes > 0 && _jsx("span", { className: css.state, children: t('timeLimitHint').replace('{n}', String(version.rules.timeLimitMinutes)) })] }), _jsx("div", { className: css.progressTrack, role: "progressbar", "aria-label": t('answeredProgress').replace('{done}', String(answeredCount)).replace('{total}', String(version.questions.length)), "aria-valuemin": 0, "aria-valuemax": version.questions.length, "aria-valuenow": answeredCount, children: _jsx("span", { style: { width: `${version.questions.length ? Math.round(answeredCount / version.questions.length * 100) : 0}%` } }) })] }), _jsx(OptionalDictationPlayer, { version: version, sessionId: session.id, synthesizeSpeech: examActions.synthesizeSpeech, learnerGrade: learnerGrade, t: t }), version.questions.map((question, index) => (_jsxs("article", { className: css.question, children: [_jsx(QuestionPassage, { version: version, question: question, prevQuestion: index > 0 ? version.questions[index - 1] : undefined, labeled: true, t: t }), _jsxs("div", { className: css.between, children: [_jsxs("div", { children: [_jsxs("h3", { children: [index + 1, "."] }), _jsx(ExamMathText, { text: question.prompt, t: t }), question.mathDiagram && _jsx(MathDiagramSvg, { diagram: question.mathDiagram })] }), _jsx(ExamListeningPrompt, { question: question, bookId: version.bookId, sessionId: session.id, useResource: (useResource), synthesizeSpeech: examActions.synthesizeSpeech, t: t }), _jsxs("small", { children: [question.maxPoints, " ", t('points')] })] }), question.workbookRef && examActions.workbookImage && _jsx(WorkbookScanToggle, { sessionId: session.id, pageId: question.workbookRef.pageId, photoId: question.workbookRef.photoId, workbookImage: examActions.workbookImage, t: t }), question.workbookRef && (question.workbookRef.mode === 'oral' || question.workbookRef.mode === 'visual') ? (() => {
                                    const mode = question.workbookRef.mode;
                                    const doneAnswer = mode === 'oral' ? WORKBOOK_ORAL_DONE_ANSWER : WORKBOOK_VISUAL_DONE_ANSWER;
                                    const current = answerDrafts[question.id] ?? answers.get(question.id) ?? '';
                                    const marked = current.trim() === doneAnswer;
                                    const note = marked ? '' : current;
                                    return _jsxs("div", { className: css.wbActivity, children: [_jsx("small", { className: css.wbTag, children: t(mode === 'oral' ? 'wbOralTag' : 'wbVisualTag') }), _jsx(Button, { size: "sm", variant: marked ? 'primary' : 'outline', disabled: busy, onClick: () => edit(question.id, marked ? '' : doneAnswer), children: marked ? t('wbMarkedDone') : mode === 'oral' ? t('wbMarkOralDone') : t('wbMarkVisualDone') }), _jsxs("details", { className: css.wbNote, children: [_jsx("summary", { children: t('wbOptionalNote') }), _jsx("textarea", { "aria-label": t('wbOptionalNote'), value: note, onChange: next => edit(question.id, next.target.value), onBlur: () => { void active.current?.flush().catch(reason => setError(reason instanceof Error ? reason.message : t('failed'))); } })] })] });
                                })() : question.kind === 'single-choice' || question.kind === 'true-false' ? _jsx("div", { className: css.choice, children: (question.kind === 'single-choice' ? question.options : trueFalseOptions(question, t)).map((option, optionIndex) => _jsxs("label", { children: [_jsx("input", { type: "radio", name: question.id, checked: (answerDrafts[question.id] ?? answers.get(question.id) ?? '') === option, onChange: () => edit(question.id, option) }), _jsx(ExamMathText, { text: option, t: t })] }, `${optionIndex}:${option}`)) }) : _jsx(ExamTextAnswerInput, { subject: version.subject, question: question, value: answerDrafts[question.id] ?? answers.get(question.id) ?? '', onChange: next => edit(question.id, next), onBlur: () => { void active.current?.flush().catch(reason => setError(reason instanceof Error ? reason.message : t('failed'))); }, t: t }), version.rules.hintsAllowed && !Object.hasOwn(hints, question.id) && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void run(async () => { const key = `hint:${attempt.id}:${question.id}:${attempt.rowRevision}`; const result = await examActions.command(session.id, { action: 'hint', requestId: requestId(key), attemptId: attempt.id, questionId: question.id }); if (!('hint' in result) || result.attemptId !== attempt.id || active.current?.current.id !== attempt.id)
                                        throw new Error(t('failed')); requestIds.current.delete(key); setHints(value => ({ ...value, [question.id]: result.hint })); setRefresh(value => value + 1); }), children: t('useHint') }), hints[question.id] && _jsx("div", { className: css.note, children: _jsx(ExamMathText, { text: hints[question.id], t: t }) }), attempt.feedback?.find(item => item.questionId === question.id) && _jsxs("p", { className: css.note, children: [t(attempt.feedback.find(item => item.questionId === question.id).status), " \u00B7 ", attempt.feedback.find(item => item.questionId === question.id).reason] })] }, question.id))), confirmSubmit && unansweredCount > 0 ? _jsxs("div", { className: css.confirmBox, role: "alert", children: [_jsx("p", { children: t('unansweredWarn').replace('{n}', String(unansweredCount)) }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { variant: "primary", disabled: busy, onClick: () => { setConfirmSubmit(false); void run(submitAttempt); }, children: t('submitConfirm') }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => setConfirmSubmit(false), children: t('continueAnswering') })] })] }) : _jsx(Button, { variant: "primary", disabled: busy, onClick: () => { if (unansweredCount > 0)
                                setConfirmSubmit(true);
                            else
                                void run(submitAttempt); }, children: t('submit') })] }), view === 'print' && version && attempt && _jsxs("section", { className: css.stack, children: [_jsx(OptionalDictationPlayer, { version: version, sessionId: session.id, synthesizeSpeech: examActions.synthesizeSpeech, learnerGrade: learnerGrade, t: t }), _jsx("p", { className: css.note, children: t('printHelp') }), !model.workspaceId && _jsx("p", { className: css.error, role: "status", children: t('workspaceQrPending') }), _jsx("div", { ref: printRef, children: _jsx(ExamPaper, { version: version, attempt: attempt, ...(model.workspaceId ? { workspaceId: model.workspaceId } : {}), t: t }) }), _jsxs("div", { className: css.screenOnly + ' ' + css.actions, children: [_jsx(Button, { disabled: !model.workspaceId, onClick: () => void run(async () => { if (!printRef.current)
                                        throw new Error(t('failed')); await printExam(printRef.current, t); }), children: t('print') }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(async () => { setPairing(await examActions.pair(session.id)); }), children: t('phoneGrant') }), _jsx(Button, { variant: "ghost", disabled: busy, onClick: () => void run(backToList), children: t('back') })] }), pairing && _jsxs("section", { className: css.qr, children: [_jsx(QRCodeSVG, { title: t('phoneGrant'), size: 200, value: JSON.stringify(pairing) }), _jsx("p", { children: t('phoneGrantHelp') }), _jsx("textarea", { readOnly: true, value: JSON.stringify(pairing) })] })] }), attempt && version && view === 'review' && _jsxs("section", { className: css.stack, children: [_jsxs("div", { children: [_jsx("h2", { children: t('reviewTitle') }), _jsxs("p", { children: [attempt.code, " \u00B7 ", attempt.title] })] }), attempt.mode === 'paper' && _jsxs("section", { className: css.section, children: [_jsxs("div", { className: css.between, children: [_jsx("h3", { children: t('uploadState') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy || attempt.state !== 'awaiting-pages' || photoByPage.size < attempt.expectedPageCount, onClick: () => void run(() => { const key = `prepare-review:${attempt.id}`; return attemptCmd(key, { action: 'recognize', requestId: requestId(key), attemptId: attempt.id }); }), children: t('prepareReview') }), attempt.state === 'review' && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(transcribeAttempt), children: t(retryTranscription ? 'retryTranscription' : 'transcribe') })] }), Array.from({ length: attempt.expectedPageCount }, (_, index) => index + 1).map(page => { const photo = photoByPage.get(page); return _jsxs("article", { className: css.row, children: [_jsxs("strong", { children: [t('page'), " ", page] }), photo ? _jsxs(_Fragment, { children: [photo.id, " \u00B7 ", photo.state, _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(() => selectPhoto(page, photo.id)), children: t('selectPhoto') }), _jsx(ExamImage, { actions: examActions, sessionId: session.id, attemptId: attempt.id, photoId: photo.id, t: t })] }) : _jsx("small", { children: t('noPhoto') })] }, page); }), attempt.photos.filter(photo => photo.state !== 'selected').map(photo => _jsxs("article", { className: css.row, children: [t('page'), " ", photo.pageNumber, " \u00B7 ", photo.id, _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(() => selectPhoto(photo.pageNumber, photo.id)), children: t('selectPhoto') })] }, photo.id)), photoByPage.size < attempt.expectedPageCount && _jsx("p", { className: css.note, children: t('missingPages').replace('{n}', String(attempt.expectedPageCount - photoByPage.size)) })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('date'), _jsx("input", { type: "date", value: dateDraft, onChange: e => setDateDraft(e.target.value) })] }), attempt.mode === 'paper' && _jsxs("label", { children: [t('duration'), _jsx("input", { type: "number", min: 0, max: 600, value: durationDraft, onChange: e => setDurationDraft(e.target.value) })] })] }), version.questions.map((question, index) => {
                            const answer = review.find(row => row.questionId === question.id) ?? { questionId: question.id, response: '', status: 'pending', score: null, reason: '' };
                            const photoPage = examQuestionPage(version, index), cropRect = attempt.mode === 'paper' ? examQuestionCropRect(version, index) : undefined, expected = question.acceptedAnswers[0] ?? '';
                            const showDictationDiff = (question.kind === 'dictation' || question.kind === 'recitation') && !!expected && !!answer.response.trim() && (version.subject === 'chinese' || version.subject === 'english');
                            const columnProblem = version.subject === 'math' && question.kind === 'written-calculation' ? parseColumnArithmetic(question.prompt) : undefined;
                            const columnDiag = columnProblem && answer.response.trim() ? diagnoseColumnWork(columnProblem, parseColumnWorkAnswer(columnProblem, answer.response)) : undefined;
                            const acceptedText = question.acceptedAnswers.join(' / ');
                            return _jsxs("article", { className: css.question, children: [_jsx(QuestionPassage, { version: version, question: question, prevQuestion: index > 0 ? version.questions[index - 1] : undefined, labeled: true, t: t }), _jsxs("div", { className: css.between, children: [_jsxs("div", { children: [_jsxs("h3", { children: [index + 1, "."] }), _jsx(ExamMathText, { text: question.prompt, t: t }), question.mathDiagram && _jsx(MathDiagramSvg, { diagram: question.mathDiagram })] }), _jsx(ExamListeningPrompt, { question: question, bookId: version.bookId, sessionId: session.id, useResource: (useResource), synthesizeSpeech: examActions.synthesizeSpeech, parent: true, t: t }), _jsxs("small", { children: [question.maxPoints, " ", t('points')] })] }), _jsx(ConceptLine, { question: question, t: t }), /[$\\]/u.test(acceptedText) ? _jsxs("div", { children: [_jsxs("strong", { children: [t('answer'), ":"] }), _jsx(ExamMathText, { text: acceptedText, t: t })] }) : _jsxs("p", { children: [t('answer'), ": ", acceptedText] }), /[$\\]/u.test(question.rubric) ? _jsxs("div", { children: [_jsxs("strong", { children: [t('rubric'), ":"] }), _jsx(ExamMathText, { text: question.rubric, t: t })] }) : _jsxs("p", { children: [t('rubric'), ": ", question.rubric] }), _jsx(AnswerRulesLine, { question: question, t: t }), columnDiag && !columnDiag.isCorrect && _jsxs("div", { className: css.mathWarn, children: [_jsx("strong", { children: t('columnDiagnosisLabel') }), "\uFF1A", columnDiag.notes.join('；')] }), question.rubricSteps && _jsx(RubricStepChecklist, { question: question, t: t, onApply: (score, status) => updateReviewRow(question.id, row => ({ ...row, score, status })) }), (question.kind === 'dictation' || question.kind === 'recitation') && _jsx("small", { className: css.note, children: t('sheetSuggestedTag').replace('{tag}', t(version.subject === 'english' ? 'enSheetTagSpelling' : question.kind === 'dictation' ? 'sheetTagTypo' : 'sheetTagRecitation')) }), showDictationDiff && _jsxs("div", { className: css.reviewDiff, "aria-label": t(version.subject === 'chinese' ? 'sheetReviewDiff' : 'enSheetReviewDiff'), children: [_jsx("small", { className: css.note, children: t(version.subject === 'chinese' ? 'sheetReviewDiff' : 'enSheetReviewDiff') }), _jsx("div", { children: _jsx(TextDiffView, { parts: version.subject === 'chinese' ? diffLearnerText(expected, answer.response, { ignorePunctuation: questionAnswerRules(question).ignorePunctuation }) : diffEnglishSpelling(expected, answer.response, { caseSensitive: questionAnswerRules(question).caseSensitive }) }) })] }), attempt.mode === 'paper' && photoByPage.get(photoPage) && _jsx(ExamImage, { actions: examActions, sessionId: session.id, attemptId: attempt.id, photoId: photoByPage.get(photoPage).id, ...(cropRect ? { cropRect } : {}), t: t }), answer.responseEvidence && _jsxs("div", { className: css.note, children: [_jsxs("strong", { children: [t('firstResponse'), ":"] }), " ", answer.responseEvidence.firstResponseStatus === 'visible' ? answer.responseEvidence.firstResponse : t('firstResponseUnknown'), answer.responseEvidence.correctedResponse && _jsxs(_Fragment, { children: [" \u00B7 ", _jsxs("strong", { children: [t('correctedResponse'), ":"] }), " ", answer.responseEvidence.correctedResponse] })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('response'), _jsx("textarea", { rows: 2, value: answer.response, onChange: e => updateReviewRow(question.id, row => ({ ...row, response: e.target.value, status: 'pending', score: null })) })] }), _jsxs("label", { children: [t('status'), _jsx("select", { value: answer.status, onChange: e => { const status = e.target.value; updateReviewRow(question.id, row => ({ ...row, status, score: status === 'correct' ? question.maxPoints : status === 'incorrect' || status === 'blank' ? 0 : null, response: status === 'blank' ? '' : row.response })); }, children: ['pending', 'unreadable', 'correct', 'incorrect', 'partial', 'blank'].map(status => _jsx("option", { value: status, children: t(status) }, status)) })] }), _jsxs("label", { children: [t('score'), _jsx("input", { type: "number", min: 0, max: question.maxPoints, step: 0.5, value: answer.score ?? '', onChange: e => updateReviewRow(question.id, row => ({ ...row, score: e.target.value === '' ? null : Number(e.target.value) })) })] })] }), _jsxs("label", { children: [t('reason'), _jsx("textarea", { rows: 2, value: answer.reason, onChange: e => updateReviewRow(question.id, row => ({ ...row, reason: e.target.value })) })] })] }, question.id);
                        }), _jsxs("div", { className: css.footer, children: [_jsxs("strong", { children: [t('verifiedScore'), ": ", resultPoints(review), " / ", version.totalPoints] }), _jsx("span", { children: pendingCount(review) ? t('unresolved').replace('{n}', String(pendingCount(review))) : '' }), _jsxs("div", { className: css.actions, children: [attempt.mode === 'paper' && _jsx(Button, { variant: "ghost", disabled: busy || !model.workspaceId, onClick: () => setView('print'), children: t('reprint') }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(() => saveReview(true)), children: t('saveReview') }), _jsx(Button, { variant: "primary", disabled: busy || pendingCount(review) > 0, onClick: () => void run(confirmResult), children: t('confirm') })] })] })] }), attempt && view === 'result' && _jsxs("section", { className: css.stack, children: [_jsxs("h2", { children: [t('finalScore'), ": ", attempt.result?.score, " / ", attempt.result?.totalPoints] }), _jsxs("p", { children: [attempt.title, " \u00B7 ", attempt.code, " \u00B7 v", attempt.versionNumber] }), attempt.review.map((answer, index) => _jsxs("article", { className: css.row, children: [_jsxs("span", { children: [index + 1, ". ", t(answer.status)] }), _jsxs("span", { children: [answer.score, " ", t('points')] }), _jsx("small", { children: answer.reason }), version?.questions.find(q => q.id === answer.questionId) && _jsx(ExamListeningPrompt, { question: version.questions.find(q => q.id === answer.questionId), bookId: version.bookId, parent: true, synthesizeSpeech: examActions.synthesizeSpeech, sessionId: session.id, useResource: (useResource), t: t }), corrections && _jsx(CorrectionEditor, { answer: answer, question: version?.questions.find(q => q.id === answer.questionId), t: t, save: async (value) => { const key = `correct:${attempt.id}:${attempt.rowRevision}:${JSON.stringify(value)}`; await attemptCmd(key, { action: 'correct', requestId: requestId(key), attemptId: attempt.id, question: value, revision: attempt.rowRevision }); setRefresh(n => n + 1); props.notify?.(t('corrected'), true); } })] }, answer.questionId)), _jsxs("div", { className: css.actions, children: [_jsx(Button, { variant: "outline", onClick: () => setCorrections(!corrections), children: t(corrections ? 'close' : 'correction') }), _jsx(Button, { variant: "primary", onClick: props.onMistakes, children: t('openMistakes') }), _jsx(Button, { variant: "outline", onClick: props.onProfile, children: t('openProfile') }), attempt.mode === 'paper' && _jsx(Button, { variant: "ghost", disabled: !model.workspaceId, onClick: () => setView('print'), children: t('reprint') }), version && _jsx(Button, { variant: "ghost", disabled: busy, onClick: () => requestStart(attempt.paperId, attempt.versionId, attempt.mode), children: t('retake') }), _jsx(Button, { variant: "ghost", onClick: () => void run(backToList), children: t('back') })] })] })] }) });
}
function ExamTextAnswerInput({ subject, question, value, onChange, onBlur, t }) {
    const inputRef = useRef(null);
    const columnProblem = subject === 'math' && question.kind === 'written-calculation' ? parseColumnArithmetic(question.prompt) : undefined;
    const multiline = question.kind === 'word-problem' || question.kind === 'written-calculation' || question.kind === 'short-answer' || (question.kind === 'mental-math' && !!question.subItems?.length);
    return _jsxs("div", { className: css.stack, children: [columnProblem && _jsx(MathColumnCalcInput, { problem: columnProblem, value: value, onChange: onChange, onBlur: onBlur, markHint: t('columnCalcHint') }), _jsxs("label", { children: [t('answerInput'), multiline
                        ? _jsx("textarea", { ref: inputRef, rows: 3, value: value, onChange: event => onChange(event.target.value), onBlur: onBlur })
                        : _jsx("input", { ref: inputRef, value: value, onChange: event => onChange(event.target.value), onBlur: onBlur })] }), subject === 'math' && _jsx(MathSymbolBar, { targetRef: inputRef, value: value, onChange: onChange, toggleLabel: t('mathSymbolsToggle'), toolbarLabel: t('mathSymbolsLabel') })] });
}
function RubricStepChecklist({ question, t, onApply }) {
    const [checked, setChecked] = useState([]);
    const steps = question.rubricSteps ?? [];
    return _jsxs("fieldset", { children: [_jsx("legend", { children: t('rubricStepCheck') }), _jsx("div", { className: css.choice, children: steps.map((step, idx) => _jsxs("label", { children: [_jsx("input", { type: "checkbox", checked: checked.includes(idx), onChange: event => {
                                const next = event.target.checked ? [...checked, idx] : checked.filter(item => item !== idx);
                                setChecked(next);
                                const score = Math.round(steps.reduce((acc, item, i) => acc + (next.includes(i) ? item.points : 0), 0) * 100) / 100;
                                const status = score >= question.maxPoints ? 'correct' : score > 0 ? 'partial' : 'incorrect';
                                onApply(score, status);
                            } }), step.label, "\uFF08", step.points, " ", t('points'), "\uFF09"] }, `${idx}:${step.label}`)) })] });
}
function OptionalDictationPlayer({ version, sessionId, synthesizeSpeech, learnerGrade, t }) {
    if ((version.subject !== 'chinese' && version.subject !== 'english') || !version.questions.some(q => q.kind === 'dictation' || q.kind === 'recitation'))
        return null;
    return _jsx(DictationPlayer, { subject: version.subject, questions: version.questions, sessionId: sessionId, synthesizeSpeech: synthesizeSpeech, learnerGrade: learnerGrade, t: t });
}
function ConceptLine({ question, t }) { return _jsxs("small", { className: css.note, children: [t('concept'), ": ", question.concepts.map(item => item.conceptTitle).join(' · ')] }); }
function AnswerRulesLine({ question, t }) {
    const rules = questionAnswerRules(question);
    const active = ANSWER_RULE_DEFS.filter(def => (def.inverted ? !rules[def.key] : rules[def.key])).map(def => t(def.label));
    return _jsxs("small", { className: css.note, children: [t('answerRules'), ": ", active.length ? active.join(' · ') : t('none')] });
}
const examImageCacheByActions = new WeakMap();
function loadExamImageCached(actions, sessionId, attemptId, photoId) {
    let cache = examImageCacheByActions.get(actions);
    if (!cache)
        examImageCacheByActions.set(actions, cache = new Map());
    const key = `${sessionId}\0${attemptId}\0${photoId}`, existing = cache.get(key);
    if (existing) {
        cache.delete(key);
        cache.set(key, existing);
        return existing;
    }
    const promise = actions.image(sessionId, attemptId, photoId).catch(error => { cache.delete(key); throw error; });
    cache.set(key, promise);
    while (cache.size > 16)
        cache.delete(cache.keys().next().value);
    return promise;
}
function ExamImage({ actions, sessionId, attemptId, photoId, cropRect, t }) {
    const [image, setImage] = useState(undefined), [failure, setFailure] = useState('');
    const [cropped, setCropped] = useState(!!cropRect), [croppedUrl, setCroppedUrl] = useState('');
    useEffect(() => { let active = true; setImage(undefined); setFailure(''); setCroppedUrl(''); void loadExamImageCached(actions, sessionId, attemptId, photoId).then(v => { if (active)
        setImage(v); }).catch(reason => { if (active)
        setFailure(reason instanceof Error ? reason.message : t('failed')); }); return () => { active = false; }; }, [actions, sessionId, attemptId, photoId, t]);
    useEffect(() => {
        if (!image || !cropRect || !cropped) {
            setCroppedUrl('');
            return;
        }
        let cancelled = false;
        const img = new Image();
        img.onload = () => {
            if (cancelled || !img.naturalWidth || !img.naturalHeight)
                return;
            const sx = Math.floor(cropRect.x * img.naturalWidth), sy = Math.floor(cropRect.y * img.naturalHeight);
            const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.ceil(cropRect.width * img.naturalWidth))), sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.ceil(cropRect.height * img.naturalHeight)));
            const canvas = document.createElement('canvas');
            canvas.width = sw;
            canvas.height = sh;
            const ctx = canvas.getContext('2d');
            if (!ctx)
                return;
            ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
            try {
                setCroppedUrl(canvas.toDataURL('image/jpeg', 0.9));
            }
            catch {
                setCroppedUrl('');
            }
        };
        img.src = `data:${image.mediaType};base64,${image.data}`;
        return () => { cancelled = true; };
    }, [image, cropRect?.x, cropRect?.y, cropRect?.width, cropRect?.height, cropped]);
    if (!image)
        return _jsx("p", { role: failure ? 'alert' : 'status', className: css.note, children: failure || t('loading') });
    return _jsxs("div", { className: css.stack, children: [cropRect && _jsxs("div", { className: css.actions, children: [_jsx(Button, { type: "button", size: "sm", variant: cropped ? 'primary' : 'outline', onClick: () => setCropped(true), children: t('cropView') }), _jsx(Button, { type: "button", size: "sm", variant: !cropped ? 'primary' : 'outline', onClick: () => setCropped(false), children: t('fullPageView') })] }), _jsx("img", { className: css.sourceImage, alt: t('sourceImage'), "data-exam-cropped": cropped && !!cropRect ? 'true' : 'false', src: cropped && croppedUrl ? croppedUrl : `data:${image.mediaType};base64,${image.data}` })] });
}
function CorrectionEditor({ answer, question, t, save }) {
    const [value, setValue] = useState(answer), [busy, setBusy] = useState(false), [error, setError] = useState('');
    useEffect(() => { setValue(answer); }, [answer.questionId, answer.status, answer.score, answer.reason, answer.response]);
    if (!question)
        return null;
    return _jsxs("section", { className: css.stack, children: [_jsxs("label", { children: [t('status'), _jsx("select", { value: value.status, onChange: event => setValue(current => ({ ...current, status: event.target.value })), children: ['correct', 'incorrect', 'partial', 'blank'].map(status => _jsx("option", { value: status, children: t(status) }, status)) })] }), _jsxs("label", { children: [t('score'), _jsx("input", { type: "number", min: 0, max: question.maxPoints, step: 0.5, value: value.score ?? '', onChange: event => setValue(current => ({ ...current, score: event.target.value ? Number(event.target.value) : null })) })] }), _jsxs("label", { children: [t('reason'), _jsx("textarea", { value: value.reason, onChange: event => setValue(current => ({ ...current, reason: event.target.value })) })] }), _jsx(Button, { disabled: busy, onClick: () => { setBusy(true); setError(''); void save(value).catch(reason => setError(reason instanceof Error ? reason.message : t('failed'))).finally(() => setBusy(false)); }, children: t('regrade') }), error && _jsx("p", { role: "alert", children: error })] });
}
//# sourceMappingURL=exams-view.js.map