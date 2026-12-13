import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
/** Study paper authoring, attempts and parent review inside DSH's existing main panel. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { knowledgeAddress } from "./resource.js";
import { examAddress } from "./exams-resource.js";
import { useLibraryWorkspace } from "./knowledge/library.js";
import { ExamDraftEditor, ExamSetup, questionAnswerRules } from "./exams-setup.js";
import { ExamMathText, ExamPaper, QuestionAnswerArea, printExam } from "./exams-paper.js";
import { MathSymbolBar } from "./math-symbol-bar.js";
import { MathDiagramSvg } from "./math-diagram-svg.js";
import { MathColumnCalcInput } from "./math-column-calc.js";
import { diagnoseColumnWork, parseColumnArithmetic, parseColumnWorkAnswer } from "../exams/column-calc.js";
import { examQuestionCropRect } from "../exams/crop.js";
import { examQuestionPage } from "../exams/schema.js";
import { setCompanionExamQuiet } from "./companion/companion-bus.js";
import { ExamListeningPrompt } from "./exams-audio.js";
import { DictationPlayer } from "./dictation-player.js";
import { diffEnglishSpelling, diffLearnerText } from "./text-diff.js";
import { profileAddress } from "./profile-resource.js";
import css from './exams.module.css';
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
/** Select one workspace Session and keep it stable while exam records refresh. */
export function ExamsPage(props) {
    const navigation = props.useNavigation(value => value);
    const sessions = props.useSessions(state => state.ids.map(id => state.byId[id]).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && (!item.projectionValues?.agentPreset || item.projectionValues.agentPreset === 'student')), (a, b) => a.length === b.length && a.every((item, index) => item === b[index]));
    const source = navigation.sessionId ?? (props.initialAttemptId ? sessions[0]?.id : undefined);
    const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions, source);
    const initialAttemptId = navigation.attemptId ?? props.initialAttemptId;
    const initialVersionId = navigation.versionId;
    return session ? _jsx(ExamsWorkspace, { props: props, session: session, workspaces: workspaces, selectWorkspace: selectWorkspace, ...(initialAttemptId ? { initialAttemptId } : {}), ...(initialVersionId ? { initialVersionId } : {}), navigationSequence: navigation.sequence }, session.id) : _jsx("main", { className: css.root, children: _jsxs("div", { className: css.page, children: [_jsx("h1", { children: props.t('title') }), _jsx("p", { children: props.t('empty') })] }) });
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
    const answerRequests = useRef(new Map());
    const answerTimers = useRef(new Map());
    const answerQueue = useRef(Promise.resolve());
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
        setVersion(result.version);
        setVersionId(result.versionId);
        setVersionRevision(result.revision);
        setSealed(false);
        setRefresh(value => value + 1);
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
        setVersion(result.version);
        setVersionRevision(result.revision);
        setSealed(true);
        setRefresh(value => value + 1);
        props.notify?.(t('sealedNotice'), true);
    }
    function requestStart(paperId, selectedVersionId, mode) {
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
        setAttempt(result);
        setConfirmSubmit(false);
        setAnswerDrafts(Object.fromEntries(result.answers.map(answer => [answer.questionId, answer.response])));
        setReview(result.review.length ? result.review : version ? emptyReview(version) : []);
        setView(selectedMode === 'online' ? 'attempt' : 'print');
        setRefresh(value => value + 1);
        setDateDraft(result.actualDate ?? '');
        setDurationDraft(result.durationMinutes?.toString() ?? '');
    }
    async function loadVersion(card) {
        if (!session)
            return;
        const result = await examActions.command(session.id, { action: 'get-version', versionId: card.versionId });
        if (!isVersion(result))
            throw new Error(t('failed'));
        setPendingStart(undefined);
        setVersion(result.version);
        setVersionId(result.versionId);
        setVersionRevision(result.revision);
        setSealed(result.sealed);
        setTab(result.sealed ? 'student' : 'rubric');
        setView('paper');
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
        setVersion(versionReply.version);
        setVersionId(value.versionId);
        setVersionRevision(versionReply.revision);
        setSealed(versionReply.sealed);
        setAttempt(value);
        setAnswerDrafts(Object.fromEntries(value.answers.map(answer => [answer.questionId, answer.response])));
        setReview(value.review.length ? value.review : emptyReview(versionReply.version));
        setDateDraft(value.actualDate ?? '');
        setDurationDraft(value.durationMinutes?.toString() ?? '');
        setView(value.state === 'confirmed' ? 'result' : value.mode === 'paper' && value.state === 'in-progress' ? 'print' : value.state === 'review' || value.state === 'submitted' || value.mode === 'paper' ? 'review' : 'attempt');
    }
    const loadedNavigation = useRef(-1);
    const attemptRef = useRef(attempt);
    attemptRef.current = attempt;
    const answerDraftsRef = useRef(answerDrafts);
    answerDraftsRef.current = answerDrafts;
    const dirtyQuestions = useRef(new Set());
    useEffect(() => { dirtyQuestions.current.clear(); }, [attempt?.id]);
    useEffect(() => {
        if ((!initialAttemptId && !initialVersionId) || loadedNavigation.current === navigationSequence)
            return;
        loadedNavigation.current = navigationSequence;
        if (initialAttemptId) {
            void run(() => loadAttempt(initialAttemptId));
            return;
        }
        if (initialVersionId) {
            void run(async () => {
                const result = await examActions.command(session.id, { action: 'get-version', versionId: initialVersionId });
                if (!isVersion(result))
                    throw new Error(t('failed'));
                setPendingStart(undefined);
                setVersion(result.version);
                setVersionId(result.versionId);
                setVersionRevision(result.revision);
                setSealed(result.sealed);
                setTab(result.sealed ? 'student' : 'rubric');
                setView('paper');
            });
        }
    }, [initialAttemptId, initialVersionId, navigationSequence, session.id]);
    async function submitAnswer(question, response = answerDraftsRef.current[question.id] ?? '') {
        const currentAttempt = attemptRef.current;
        if (!currentAttempt)
            return;
        const key = `answer:${currentAttempt.id}:${question.id}:${response}`;
        let receipt = answerRequests.current.get(key);
        if (!receipt) {
            receipt = { requestId: crypto.randomUUID(), answer: { questionId: question.id, response, hintCount: currentAttempt.answers.find(answer => answer.questionId === question.id)?.hintCount ?? 0, updatedAt: Date.now() } };
            answerRequests.current.set(key, receipt);
        }
        const result = await examActions.command(session.id, { action: 'answer', requestId: receipt.requestId, attemptId: currentAttempt.id, answer: receipt.answer });
        if (!isAttempt(result))
            throw new Error(t('failed'));
        answerRequests.current.delete(key);
        attemptRef.current = result;
        if ((answerDraftsRef.current[question.id] ?? '') === response)
            dirtyQuestions.current.delete(question.id);
        setAttempt(result);
    }
    async function submitAttempt() {
        if (!session || !attemptRef.current)
            return;
        for (const timer of answerTimers.current.values())
            clearTimeout(timer);
        answerTimers.current.clear();
        await answerQueue.current;
        const currentAttempt = attemptRef.current;
        const saved = new Map(currentAttempt.answers.map(item => [item.questionId, item.response]));
        for (const question of version?.questions ?? []) {
            const response = answerDraftsRef.current[question.id] ?? '';
            if ((saved.get(question.id) ?? '') !== response)
                await submitAnswer(question, response);
        }
        const key = `submit:${currentAttempt.id}`;
        const result = await examActions.command(session.id, { action: 'submit', requestId: requestId(key), attemptId: currentAttempt.id });
        if (!isAttempt(result))
            throw new Error(t('failed'));
        requestIds.current.delete(key);
        setAttempt(result);
        setReview(result.review);
        setView('review');
    }
    async function saveReview(announce = false) {
        if (!session || !attempt)
            throw new Error(t('failed'));
        const duration = durationDraft === '' ? null : Number(durationDraft);
        const key = `review:${attempt.id}:${attempt.rowRevision}:${JSON.stringify(review)}:${dateDraft}:${durationDraft}`;
        const result = await examActions.command(session.id, { action: 'review', requestId: requestId(key), attemptId: attempt.id, revision: attempt.rowRevision, actualDate: dateDraft || null, durationMinutes: duration, answers: review });
        if (!isAttempt(result))
            throw new Error(t('failed'));
        requestIds.current.delete(key);
        setAttempt(result);
        setReview(result.review);
        setDateDraft(result.actualDate ?? '');
        setDurationDraft(result.durationMinutes?.toString() ?? '');
        if (announce)
            props.notify?.(t('reviewSavedNotice'), true);
        return result;
    }
    async function confirmResult() {
        if (!session || !attempt)
            return;
        let current = attempt;
        if (JSON.stringify(review) !== JSON.stringify(attempt.review) || dateDraft !== (attempt.actualDate ?? '') || durationDraft !== (attempt.durationMinutes?.toString() ?? '')) {
            current = await saveReview();
        }
        const confirmKey = `confirm:${current.id}:${current.rowRevision}`;
        const result = await examActions.command(session.id, { action: 'confirm', requestId: requestId(confirmKey), attemptId: current.id, revision: current.rowRevision });
        if (!isAttempt(result))
            throw new Error(t('failed'));
        requestIds.current.delete(confirmKey);
        setAttempt(result);
        setReview(result.review);
        setView('result');
        setRefresh(value => value + 1);
        props.notify?.(t('resultSaved'), true);
    }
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
    useEffect(() => {
        if (view !== 'attempt' || !attempt || !version)
            return;
        for (const question of version.questions) {
            if (!Object.hasOwn(answerDrafts, question.id))
                continue;
            const response = answerDrafts[question.id] ?? '';
            if (attempt.answers.find(answer => answer.questionId === question.id)?.response === response)
                continue;
            const key = `${attempt.id}:${question.id}`;
            const old = answerTimers.current.get(key);
            if (old)
                clearTimeout(old);
            answerTimers.current.set(key, setTimeout(() => {
                answerTimers.current.delete(key);
                answerQueue.current = answerQueue.current.then(() => submitAnswer(question, response)).catch(reason => { setError(reason instanceof Error ? reason.message : t('failed')); });
            }, 500));
        }
        return () => { for (const timer of answerTimers.current.values())
            clearTimeout(timer); answerTimers.current.clear(); };
    }, [answerDrafts, attempt?.id, attempt?.answers, version?.questions, view]);
    useEffect(() => {
        if (!attempt || !records.value?.attempts)
            return;
        const latest = records.value.attempts.find(item => item.id === attempt.id);
        if (!latest || latest.rowRevision <= attempt.rowRevision)
            return;
        const dirty = view === 'review' && (JSON.stringify(review) !== JSON.stringify(attempt.review) || dateDraft !== (attempt.actualDate ?? '') || durationDraft !== (attempt.durationMinutes?.toString() ?? ''));
        if (dirty) {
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
            const prevSaved = new Map(attempt.answers.map(answer => [answer.questionId, answer.response]));
            setAnswerDrafts(current => {
                const next = {};
                for (const answer of latest.answers)
                    next[answer.questionId] = answer.response;
                // Preserve in-progress local edits (including reverting back to an earlier value) until flushed.
                for (const [questionId, value] of Object.entries(current)) {
                    if (dirtyQuestions.current.has(questionId) || value !== (prevSaved.get(questionId) ?? ''))
                        next[questionId] = value;
                }
                return next;
            });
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
        setCompanionExamQuiet(view === 'attempt' && version?.rules.kind === 'exam');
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
        if (view === 'attempt' && version && attempt) {
            for (const timer of answerTimers.current.values())
                clearTimeout(timer);
            answerTimers.current.clear();
            await answerQueue.current;
            const latestAttempt = attemptRef.current ?? attempt;
            const saved = new Map(latestAttempt.answers.map(item => [item.questionId, item.response]));
            for (const question of version.questions) {
                const response = answerDraftsRef.current[question.id] ?? '';
                if ((saved.get(question.id) ?? '') !== response)
                    await submitAnswer(question, response);
            }
        }
        else if (view === 'review' && attempt && version && (JSON.stringify(review) !== JSON.stringify(attempt.review) || dateDraft !== (attempt.actualDate ?? '') || durationDraft !== (attempt.durationMinutes?.toString() ?? '')))
            await saveReview();
        else if (view === 'paper' && version && !sealed)
            await saveDraft();
        setPendingStart(undefined);
        setRefresh(value => value + 1);
        setView('list');
    }
    const answeredCount = version ? version.questions.filter(question => (answerDrafts[question.id] ?? answers.get(question.id) ?? '').trim().length > 0).length : 0;
    const unansweredCount = version ? version.questions.length - answeredCount : 0;
    const titleBar = _jsxs("header", { className: css.header, children: [_jsxs("div", { children: [_jsx("h1", { children: t('title') }), _jsx("p", { children: view === 'attempt' ? t('focusExitHint') : t('intro') })] }), _jsxs("div", { className: css.actions, children: [view !== 'list' && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void run(backToList), children: t('back') }), view !== 'attempt' && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => setRefresh(value => value + 1), children: t('refresh') }), view === 'list' && _jsx(Button, { variant: "primary", onClick: startSetup, children: t('create') })] })] });
    return _jsx("main", { className: css.root, children: _jsxs("div", { className: css.page, children: [titleBar, pendingStart && _jsxs("section", { className: css.confirmBox, role: "alert", children: [_jsx("p", { children: t('retakeHelp') }), _jsx("p", { children: t(pendingStart.mode) }), _jsxs("div", { className: css.actions, children: [model.attempts.filter(item => item.versionId === pendingStart.versionId && item.mode === pendingStart.mode && item.state === 'in-progress').slice(0, 1).map(item => _jsxs(Button, { variant: "outline", disabled: busy, onClick: () => void run(async () => { await loadAttempt(item.id); setPendingStart(undefined); }), children: [t('continueAnswering'), " \u00B7 ", item.code] }, item.id)), _jsx(Button, { autoFocus: true, variant: "primary", disabled: busy, onClick: () => void run(() => begin(pendingStart.paperId, pendingStart.versionId, pendingStart.mode)), children: t('confirmStart') }), _jsx(Button, { variant: "ghost", disabled: busy, onClick: () => setPendingStart(undefined), children: t('cancel') })] })] }), workspaces.length > 1 && view !== 'attempt' && _jsxs("label", { className: css.workspace, children: [t('workspace'), _jsx("select", { value: session.cwd, onChange: event => selectWorkspace(event.target.value), children: workspaces.map(item => _jsx("option", { value: item.cwd, children: item.cwd }, item.id)) })] }), error && _jsx("p", { className: css.error, role: "alert", children: error }), records.status === 'failed' && _jsx("p", { className: css.error, role: "alert", children: records.failure?.message ?? t('failed') }), view === 'list' && _jsxs("section", { className: css.stack, children: [_jsxs("section", { children: [_jsx("span", { className: css.roleTag, children: t('studentSection') }), _jsx("h2", { children: t('attempts') }), records.status !== 'failed' && !model.attempts.length && _jsx("p", { className: css.note, children: t('none') }), model.attempts.map(item => _jsxs("article", { className: css.row, children: [_jsxs("div", { children: [_jsx("strong", { children: item.title }), _jsxs("small", { children: [item.code, " \u00B7 v", item.versionNumber, " \u00B7 ", t(item.mode)] })] }), _jsx("span", { className: css.state, children: t({ 'in-progress': 'inProgress', 'awaiting-pages': 'awaitingPages', review: 'review', confirmed: 'confirmed', submitted: 'submitted' }[item.state]) }), item.result && _jsxs("b", { children: [item.result.score, " / ", item.result.totalPoints] }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(() => loadAttempt(item.id)), children: t(item.state === 'confirmed' ? 'result' : item.state === 'in-progress' ? item.mode === 'online' ? 'continueAnswering' : 'reprint' : item.state === 'awaiting-pages' ? 'viewUploads' : 'manualReview') }), item.mode === 'paper' && item.state !== 'in-progress' && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => void run(async () => { await loadAttempt(item.id); setView('print'); }), children: t('reprint') })] }, item.id))] }), _jsxs("section", { children: [_jsx("span", { className: css.roleTag, children: t('parentSection') }), _jsx("h2", { children: t('papers') }), records.status !== 'failed' && !model.papers.length && _jsx("p", { className: css.note, children: t('empty') }), model.papers.map(card => _jsxs("article", { className: css.row, children: [_jsxs("div", { children: [_jsx("strong", { children: card.title }), _jsxs("small", { children: [subjectName(card.subject, t), " \u00B7 v", card.versionNumber, " \u00B7 ", t('paperStats').replace('{n}', String(card.questionCount)).replace('{p}', String(card.totalPoints))] })] }), _jsx("span", { className: css.state, children: t(card.sealed ? 'sealed' : 'draft') }), _jsxs("div", { className: css.actions, children: [card.latestAttemptId && _jsx(Button, { size: "sm", variant: "ghost", onClick: () => void run(() => loadAttempt(card.latestAttemptId)), children: t('attempts') }), _jsx(Button, { size: "sm", variant: "outline", onClick: () => void run(() => loadVersion(card)), children: t(card.sealed ? 'preview' : 'edit') })] })] }, card.id))] })] }), view === 'setup' && _jsx(ExamSetup, { books: books, busy: busy, retryGeneration: retryGeneration, ...(props.onManageBooks ? { onManageBooks: props.onManageBooks } : {}), ...(examActions.createChineseSheet ? { createChineseSheet: request => { void run(async () => { const saved = await examActions.createChineseSheet(session.id, request); setVersion(saved.version); setVersionId(saved.versionId); setVersionRevision(saved.revision); setSealed(false); setTab('rubric'); setView('paper'); setRefresh(value => value + 1); }); } } : {}), ...(examActions.listChineseWordbook ? { listChineseWordbook: bookId => examActions.listChineseWordbook(session.id, bookId) } : {}), ...(examActions.listChinesePassages ? { listChinesePassages: (bookId, lessonId) => examActions.listChinesePassages(session.id, bookId, lessonId) } : {}), ...(examActions.listChineseMistakes ? { listChineseMistakes: () => examActions.listChineseMistakes(session.id) } : {}), ...(examActions.createEnglishSheet ? { createEnglishSheet: request => { void run(async () => { const saved = await examActions.createEnglishSheet(session.id, request); setVersion(saved.version); setVersionId(saved.versionId); setVersionRevision(saved.revision); setSealed(false); setTab('rubric'); setView('paper'); setRefresh(value => value + 1); }); } } : {}), ...(examActions.listEnglishWordbook ? { listEnglishWordbook: bookId => examActions.listEnglishWordbook(session.id, bookId) } : {}), ...(examActions.listEnglishMistakes ? { listEnglishMistakes: () => examActions.listEnglishMistakes(session.id) } : {}), learnerGrade: learnerGrade, createMentalMathDraft: draft => { void run(async () => { const result = await examActions.command(session.id, { action: 'save-draft', requestId: crypto.randomUUID(), version: draft }); if (!isVersion(result))
                        throw new Error(t('failed')); setVersion(result.version); setVersionId(result.versionId); setVersionRevision(result.revision); setSealed(false); setTab('rubric'); setView('paper'); setRefresh(value => value + 1); }); }, t: t, generate: request => { setRetryGeneration(false); void run(async () => { const saved = await examActions.generate(session.id, request); setVersion(saved.version); setVersionId(saved.versionId); setVersionRevision(saved.revision); setSealed(false); setView('paper'); setRefresh(value => value + 1); }).then(success => { if (!success)
                        setRetryGeneration(true); }); } }), version && view === 'paper' && _jsxs("section", { className: css.stack, children: [_jsxs("div", { className: css.between, children: [_jsxs("div", { children: [_jsx("h2", { children: version.title }), _jsxs("p", { children: [version.scopeTitle, " \u00B7 ", t('paperStats').replace('{n}', String(version.questions.length)).replace('{p}', String(version.totalPoints)), " \u00B7 v", versionRevision ? model.papers.find(card => card.id === version.paperId)?.versionNumber ?? '' : ''] })] }), _jsx(SegmentedControl, { id: "exam-preview", label: t('preview'), value: tab, onChange: setTab, options: [{ value: 'student', label: t('studentPaper') }, { value: 'rubric', label: t('answerGuide') }] })] }), tab === 'student' ? _jsxs(_Fragment, { children: [_jsxs("div", { className: css.paperPreview, children: [_jsx("h2", { children: version.title }), _jsxs("p", { children: [version.scopeTitle, " \u00B7 ", t('paperStats').replace('{n}', String(version.questions.length)).replace('{p}', String(version.totalPoints))] }), version.questions.map((question, index) => {
                                            const passage = question.passageId ? version.passages?.find(item => item.id === question.passageId) : undefined;
                                            const prev = index > 0 ? version.questions[index - 1] : undefined;
                                            const showPassage = !!passage && prev?.passageId !== passage.id;
                                            return _jsxs("article", { className: css.question, children: [showPassage && _jsxs("section", { className: css.passageBox, children: [_jsxs("strong", { children: [t('sheetPassageTitle'), "\uFF1A", passage.title] }), _jsx(ExamMathText, { text: passage.content, t: t })] }), _jsxs("h3", { children: [index + 1, "."] }), _jsx(ExamMathText, { text: question.prompt, t: t }), question.mathDiagram && _jsx(MathDiagramSvg, { diagram: question.mathDiagram }), _jsx(ExamListeningPrompt, { question: question, bookId: version.bookId, sessionId: session.id, useResource: (useResource), synthesizeSpeech: examActions.synthesizeSpeech, t: t }), _jsxs("small", { children: [question.maxPoints, " ", t('points')] }), question.options.map((option, optionIndex) => _jsxs("div", { children: [_jsxs("span", { children: [String.fromCharCode(65 + optionIndex), ". "] }), _jsx(ExamMathText, { text: option, t: t })] }, `${optionIndex}:${option}`)), _jsx(QuestionAnswerArea, { question: question, t: t })] }, question.id);
                                        })] }), _jsx("p", { className: css.note, children: t('studentPrint') })] })
                            : _jsx(ExamDraftEditor, { sessionId: session.id, transcript: examActions.transcript, version: version, disabled: sealed, ...(books.find(book => book.book.id === version.bookId) ? { book: books.find(book => book.book.id === version.bookId) } : {}), change: setVersion, t: t }), _jsx("div", { className: css.actions, children: sealed ? _jsxs(_Fragment, { children: [_jsx(Button, { variant: "primary", disabled: busy, onClick: () => requestStart(version.paperId, versionId, version.firstMode), children: t(version.firstMode === 'online' ? 'startOnline' : 'startPaper') }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => requestStart(version.paperId, versionId, version.firstMode === 'online' ? 'paper' : 'online'), children: t(version.firstMode === 'online' ? 'startPaper' : 'startOnline') }), _jsx(Button, { variant: "ghost", disabled: busy, onClick: () => void run(async () => { const key = `new-version:${version.paperId}:${versionId}`; const next = await examActions.command(session.id, { action: 'new-version', requestId: requestId(key), paperId: version.paperId, versionId }); if (!isVersion(next))
                                            throw new Error(t('failed')); requestIds.current.delete(key); setVersion(next.version); setVersionId(next.versionId); setVersionRevision(next.revision); setSealed(false); setTab('rubric'); }), children: t('newVersion') })] }) : _jsxs(_Fragment, { children: [_jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(() => saveDraft(true)), children: t('save') }), _jsx(Button, { variant: "primary", disabled: busy || tab !== 'rubric', onClick: () => void run(async () => { const saved = await saveDraft(); await seal(saved.revision); }), children: t('seal') })] }) })] }), view === 'attempt' && version && attempt && _jsxs("section", { className: css.stack, children: [_jsxs("div", { className: css.attemptBar, children: [_jsxs("div", { children: [_jsx("h2", { children: version.title }), _jsxs("p", { children: [attempt.code, " \u00B7 v", attempt.versionNumber, " \u00B7 ", t('online')] })] }), _jsxs("div", { className: css.actions, children: [_jsx("span", { className: css.state, children: t('answeredProgress').replace('{done}', String(answeredCount)).replace('{total}', String(version.questions.length)) }), _jsx("span", { className: css.state, children: t('elapsedTime').replace('{time}', formatElapsed(elapsedSeconds)) }), version.rules.timeLimitMinutes !== null && version.rules.timeLimitMinutes > 0 && _jsx("span", { className: css.state, children: t('timeLimitHint').replace('{n}', String(version.rules.timeLimitMinutes)) })] }), _jsx("div", { className: css.progressTrack, role: "progressbar", "aria-label": t('answeredProgress').replace('{done}', String(answeredCount)).replace('{total}', String(version.questions.length)), "aria-valuemin": 0, "aria-valuemax": version.questions.length, "aria-valuenow": answeredCount, children: _jsx("span", { style: { width: `${version.questions.length ? Math.round(answeredCount / version.questions.length * 100) : 0}%` } }) })] }), (version.subject === 'chinese' || version.subject === 'english') && version.questions.some(q => q.kind === 'dictation' || q.kind === 'recitation') && _jsx(DictationPlayer, { subject: version.subject, questions: version.questions, sessionId: session.id, synthesizeSpeech: examActions.synthesizeSpeech, learnerGrade: learnerGrade, t: t }), version.questions.map((question, index) => {
                            const passage = question.passageId ? version.passages?.find(item => item.id === question.passageId) : undefined;
                            const prev = index > 0 ? version.questions[index - 1] : undefined;
                            const showPassage = !!passage && prev?.passageId !== passage.id;
                            return _jsxs("article", { className: css.question, children: [showPassage && _jsxs("section", { className: css.passageBox, "aria-label": passage.title, children: [_jsxs("strong", { children: [t('sheetPassageTitle'), "\uFF1A", passage.title] }), _jsx(ExamMathText, { text: passage.content, t: t })] }), _jsxs("div", { className: css.between, children: [_jsxs("div", { children: [_jsxs("h3", { children: [index + 1, "."] }), _jsx(ExamMathText, { text: question.prompt, t: t }), question.mathDiagram && _jsx(MathDiagramSvg, { diagram: question.mathDiagram })] }), _jsx(ExamListeningPrompt, { question: question, bookId: version.bookId, sessionId: session.id, useResource: (useResource), synthesizeSpeech: examActions.synthesizeSpeech, t: t }), _jsxs("small", { children: [question.maxPoints, " ", t('points')] })] }), question.kind === 'single-choice' || question.kind === 'true-false' ? _jsx("div", { className: css.choice, children: (question.kind === 'single-choice' ? question.options : trueFalseOptions(question, t)).map((option, optionIndex) => _jsxs("label", { children: [_jsx("input", { type: "radio", name: question.id, checked: (answerDrafts[question.id] ?? answers.get(question.id) ?? '') === option, onChange: () => { setConfirmSubmit(false); dirtyQuestions.current.add(question.id); setAnswerDrafts(value => ({ ...value, [question.id]: option })); } }), _jsx(ExamMathText, { text: option, t: t })] }, `${optionIndex}:${option}`)) }) : _jsx(ExamTextAnswerInput, { subject: version.subject, question: question, value: answerDrafts[question.id] ?? answers.get(question.id) ?? '', onChange: next => { setConfirmSubmit(false); dirtyQuestions.current.add(question.id); setAnswerDrafts(value => ({ ...value, [question.id]: next })); }, onBlur: () => { const response = answerDraftsRef.current[question.id] ?? ''; answerQueue.current = answerQueue.current.then(() => submitAnswer(question, response)).catch(reason => setError(reason instanceof Error ? reason.message : t('failed'))); }, t: t }), version.rules.hintsAllowed && _jsx(Button, { size: "sm", variant: "ghost", disabled: busy, onClick: () => void run(async () => { const key = `hint:${attempt.id}:${question.id}:${attempt.rowRevision}`; const result = await examActions.command(session.id, { action: 'hint', requestId: requestId(key), attemptId: attempt.id, questionId: question.id }); if (!('hint' in result))
                                            throw new Error(t('failed')); requestIds.current.delete(key); setHints(value => ({ ...value, [question.id]: result.hint })); setRefresh(value => value + 1); }), children: t('useHint') }), hints[question.id] && _jsx("div", { className: css.note, children: _jsx(ExamMathText, { text: hints[question.id], t: t }) }), attempt.feedback?.find(item => item.questionId === question.id) && _jsxs("p", { className: css.note, children: [t(attempt.feedback.find(item => item.questionId === question.id).status), " \u00B7 ", attempt.feedback.find(item => item.questionId === question.id).reason] })] }, question.id);
                        }), confirmSubmit && unansweredCount > 0 ? _jsxs("div", { className: css.confirmBox, role: "alert", children: [_jsx("p", { children: t('unansweredWarn').replace('{n}', String(unansweredCount)) }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { variant: "primary", disabled: busy, onClick: () => { setConfirmSubmit(false); void run(submitAttempt); }, children: t('submitConfirm') }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => setConfirmSubmit(false), children: t('continueAnswering') })] })] }) : _jsx(Button, { variant: "primary", disabled: busy, onClick: () => { if (unansweredCount > 0)
                                setConfirmSubmit(true);
                            else
                                void run(submitAttempt); }, children: t('submit') })] }), view === 'print' && version && attempt && _jsxs("section", { className: css.stack, children: [(version.subject === 'chinese' || version.subject === 'english') && version.questions.some(q => q.kind === 'dictation' || q.kind === 'recitation') && _jsx(DictationPlayer, { subject: version.subject, questions: version.questions, sessionId: session.id, synthesizeSpeech: examActions.synthesizeSpeech, learnerGrade: learnerGrade, t: t }), _jsx("p", { className: css.note, children: t('printHelp') }), !model.workspaceId && _jsx("p", { className: css.error, role: "status", children: t('workspaceQrPending') }), _jsx("div", { ref: printRef, children: _jsx(ExamPaper, { version: version, attempt: attempt, ...(model.workspaceId ? { workspaceId: model.workspaceId } : {}), t: t }) }), _jsxs("div", { className: css.screenOnly + ' ' + css.actions, children: [_jsx(Button, { disabled: !model.workspaceId, onClick: () => void run(async () => { if (!printRef.current)
                                        throw new Error(t('failed')); await printExam(printRef.current, t); }), children: t('print') }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(async () => { setPairing(await examActions.pair(session.id)); }), children: t('phoneGrant') }), _jsx(Button, { variant: "ghost", disabled: busy, onClick: () => void run(backToList), children: t('back') })] }), pairing && _jsxs("section", { className: css.qr, children: [_jsx(QRCodeSVG, { title: t('phoneGrant'), size: 200, value: JSON.stringify(pairing) }), _jsx("p", { children: t('phoneGrantHelp') }), _jsx("textarea", { readOnly: true, value: JSON.stringify(pairing) })] })] }), attempt && version && view === 'review' && _jsxs("section", { className: css.stack, children: [_jsxs("div", { children: [_jsx("h2", { children: t('reviewTitle') }), _jsxs("p", { children: [attempt.code, " \u00B7 ", attempt.title] })] }), attempt.mode === 'paper' && _jsxs("section", { className: css.section, children: [_jsxs("div", { className: css.between, children: [_jsx("h3", { children: t('uploadState') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy || attempt.state !== 'awaiting-pages' || new Set(attempt.photos.filter(photo => photo.state === 'selected').map(photo => photo.pageNumber)).size < attempt.expectedPageCount, onClick: () => void run(async () => { const key = `prepare-review:${attempt.id}`; const result = await examActions.command(session.id, { action: 'recognize', requestId: requestId(key), attemptId: attempt.id }); if (!isAttempt(result))
                                                throw new Error(t('failed')); requestIds.current.delete(key); setAttempt(result); setReview(result.review); }), children: t('prepareReview') }), attempt.state === 'review' && _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(transcribeAttempt), children: t(retryTranscription ? 'retryTranscription' : 'transcribe') })] }), Array.from({ length: attempt.expectedPageCount }, (_, index) => index + 1).map(page => { const photo = photoByPage.get(page); return _jsxs("article", { className: css.row, children: [_jsxs("strong", { children: [t('page'), " ", page] }), photo ? _jsxs(_Fragment, { children: [photo.id, " \u00B7 ", photo.state, _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(async () => { const key = `select-photo:${attempt.id}:${attempt.rowRevision}:${page}:${photo.id}`; const result = await examActions.command(session.id, { action: 'select-photo', requestId: requestId(key), attemptId: attempt.id, pageNumber: page, photoId: photo.id, revision: attempt.rowRevision }); if (!isAttempt(result))
                                                        throw new Error(t('failed')); requestIds.current.delete(key); setAttempt(result); setReview(result.review); }), children: t('selectPhoto') }), _jsx(ExamImage, { actions: examActions, sessionId: session.id, attemptId: attempt.id, photoId: photo.id, t: t })] }) : _jsx("small", { children: t('noPhoto') })] }, page); }), attempt.photos.filter(photo => photo.state !== 'selected').map(photo => _jsxs("article", { className: css.row, children: [t('page'), " ", photo.pageNumber, " \u00B7 ", photo.id, _jsx(Button, { size: "sm", variant: "outline", disabled: busy, onClick: () => void run(async () => { const key = `select-photo:${attempt.id}:${attempt.rowRevision}:${photo.pageNumber}:${photo.id}`; const result = await examActions.command(session.id, { action: 'select-photo', requestId: requestId(key), attemptId: attempt.id, pageNumber: photo.pageNumber, photoId: photo.id, revision: attempt.rowRevision }); if (!isAttempt(result))
                                                throw new Error(t('failed')); requestIds.current.delete(key); setAttempt(result); setReview(result.review); }), children: t('selectPhoto') })] }, photo.id)), attempt.photos.filter(photo => photo.state === 'selected').length < attempt.expectedPageCount && _jsx("p", { className: css.note, children: t('missingPages').replace('{n}', String(attempt.expectedPageCount - new Set(attempt.photos.filter(photo => photo.state === 'selected').map(photo => photo.pageNumber)).size)) })] }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('date'), _jsx("input", { type: "date", value: dateDraft, onChange: event => setDateDraft(event.target.value) })] }), attempt.mode === 'paper' && _jsxs("label", { children: [t('duration'), _jsx("input", { type: "number", min: 0, max: 600, value: durationDraft, onChange: event => setDurationDraft(event.target.value) })] })] }), version.questions.map((question, index) => {
                            const answer = review.find(row => row.questionId === question.id) ?? { questionId: question.id, response: '', status: 'pending', score: null, reason: '' };
                            const photoPage = examQuestionPage(version, index);
                            const cropRect = attempt.mode === 'paper' ? examQuestionCropRect(version, index) : undefined;
                            const expected = question.acceptedAnswers[0] ?? '';
                            const showChineseDiff = version.subject === 'chinese' && (question.kind === 'dictation' || question.kind === 'recitation') && !!expected && !!answer.response.trim();
                            const showEnglishDiff = version.subject === 'english' && (question.kind === 'dictation' || question.kind === 'recitation') && !!expected && !!answer.response.trim();
                            const columnProblem = version.subject === 'math' && question.kind === 'written-calculation' ? parseColumnArithmetic(question.prompt) : undefined;
                            const columnDiag = columnProblem && answer.response.trim() ? diagnoseColumnWork(columnProblem, parseColumnWorkAnswer(columnProblem, answer.response)) : undefined;
                            const passage = question.passageId ? version.passages?.find(item => item.id === question.passageId) : undefined;
                            const prevReview = index > 0 ? version.questions[index - 1] : undefined;
                            const showPassage = !!passage && prevReview?.passageId !== passage.id;
                            return _jsxs("article", { className: css.question, children: [showPassage && _jsxs("section", { className: css.passageBox, "aria-label": passage.title, children: [_jsxs("strong", { children: [t('sheetPassageTitle'), "\uFF1A", passage.title] }), _jsx(ExamMathText, { text: passage.content, t: t })] }), _jsxs("div", { className: css.between, children: [_jsxs("div", { children: [_jsxs("h3", { children: [index + 1, "."] }), _jsx(ExamMathText, { text: question.prompt, t: t }), question.mathDiagram && _jsx(MathDiagramSvg, { diagram: question.mathDiagram })] }), _jsx(ExamListeningPrompt, { question: question, bookId: version.bookId, sessionId: session.id, useResource: (useResource), synthesizeSpeech: examActions.synthesizeSpeech, parent: true, t: t }), _jsxs("small", { children: [question.maxPoints, " ", t('points')] })] }), _jsx(ConceptLine, { question: question, t: t }), /[$\\]/u.test(question.acceptedAnswers.join(' / ')) ? _jsxs("div", { children: [_jsxs("strong", { children: [t('answer'), ":"] }), _jsx(ExamMathText, { text: question.acceptedAnswers.join(' / '), t: t })] }) : _jsxs("p", { children: [t('answer'), ": ", question.acceptedAnswers.join(' / ')] }), /[$\\]/u.test(question.rubric) ? _jsxs("div", { children: [_jsxs("strong", { children: [t('rubric'), ":"] }), _jsx(ExamMathText, { text: question.rubric, t: t })] }) : _jsxs("p", { children: [t('rubric'), ": ", question.rubric] }), _jsx(AnswerRulesLine, { question: question, t: t }), columnDiag && !columnDiag.isCorrect && _jsxs("div", { className: css.mathWarn, children: [_jsx("strong", { children: t('columnDiagnosisLabel') }), "\uFF1A", columnDiag.notes.join('；')] }), question.rubricSteps && _jsx(RubricStepChecklist, { question: question, t: t, onApply: (score, status) => setReview(value => value.map(row => row.questionId === question.id ? { ...row, score, status } : row)) }), (question.kind === 'dictation' || question.kind === 'recitation') && _jsx("small", { className: css.note, children: t('sheetSuggestedTag').replace('{tag}', t(version.subject === 'english' ? 'enSheetTagSpelling' : question.kind === 'dictation' ? 'sheetTagTypo' : 'sheetTagRecitation')) }), showChineseDiff && _jsxs("div", { className: css.reviewDiff, "aria-label": t('sheetReviewDiff'), children: [_jsx("small", { className: css.note, children: t('sheetReviewDiff') }), _jsx("div", { children: diffLearnerText(expected, answer.response, { ignorePunctuation: questionAnswerRules(question).ignorePunctuation }).map((part, partIndex) => part.added ? _jsx("ins", { children: part.value }, partIndex) : part.removed ? _jsx("del", { children: part.value }, partIndex) : _jsx("span", { children: part.value }, partIndex)) })] }), showEnglishDiff && _jsxs("div", { className: css.reviewDiff, "aria-label": t('enSheetReviewDiff'), children: [_jsx("small", { className: css.note, children: t('enSheetReviewDiff') }), _jsx("div", { children: diffEnglishSpelling(expected, answer.response, { caseSensitive: questionAnswerRules(question).caseSensitive }).map((part, partIndex) => part.added ? _jsx("ins", { children: part.value }, partIndex) : part.removed ? _jsx("del", { children: part.value }, partIndex) : _jsx("span", { children: part.value }, partIndex)) })] }), attempt.mode === 'paper' && photoByPage.get(photoPage) && _jsx(ExamImage, { actions: examActions, sessionId: session.id, attemptId: attempt.id, photoId: photoByPage.get(photoPage).id, ...(cropRect ? { cropRect } : {}), t: t }), _jsxs("div", { className: css.fields, children: [_jsxs("label", { children: [t('response'), _jsx("textarea", { rows: 2, value: answer.response, onChange: event => setReview(value => value.map(row => row.questionId === question.id ? { ...row, response: event.target.value, status: 'pending', score: null } : row)) })] }), _jsxs("label", { children: [t('status'), _jsx("select", { value: answer.status, onChange: event => { const status = event.target.value; setReview(value => value.map(row => row.questionId === question.id ? { ...row, status, score: status === 'correct' ? question.maxPoints : status === 'incorrect' || status === 'blank' ? 0 : null, response: status === 'blank' ? '' : row.response } : row)); }, children: ['pending', 'unreadable', 'correct', 'incorrect', 'partial', 'blank'].map(status => _jsx("option", { value: status, children: t(status) }, status)) })] }), _jsxs("label", { children: [t('score'), _jsx("input", { type: "number", min: 0, max: question.maxPoints, step: 0.5, value: answer.score ?? '', onChange: event => setReview(value => value.map(row => row.questionId === question.id ? { ...row, score: event.target.value === '' ? null : Number(event.target.value) } : row)) })] })] }), _jsxs("label", { children: [t('reason'), _jsx("textarea", { rows: 2, value: answer.reason, onChange: event => setReview(value => value.map(row => row.questionId === question.id ? { ...row, reason: event.target.value } : row)) })] })] }, question.id);
                        }), _jsxs("div", { className: css.footer, children: [_jsxs("strong", { children: [t('verifiedScore'), ": ", resultPoints(review), " / ", version.totalPoints] }), _jsx("span", { children: pendingCount(review) ? t('unresolved').replace('{n}', String(pendingCount(review))) : '' }), _jsxs("div", { className: css.actions, children: [attempt.mode === 'paper' && _jsx(Button, { variant: "ghost", disabled: busy || !model.workspaceId, onClick: () => setView('print'), children: t('reprint') }), _jsx(Button, { variant: "outline", disabled: busy, onClick: () => void run(() => saveReview(true)), children: t('saveReview') }), _jsx(Button, { variant: "primary", disabled: busy || pendingCount(review) > 0, onClick: () => void run(confirmResult), children: t('confirm') })] })] })] }), attempt && view === 'result' && _jsxs("section", { className: css.stack, children: [_jsxs("h2", { children: [t('finalScore'), ": ", attempt.result?.score, " / ", attempt.result?.totalPoints] }), _jsxs("p", { children: [attempt.title, " \u00B7 ", attempt.code, " \u00B7 v", attempt.versionNumber] }), attempt.review.map((answer, index) => _jsxs("article", { className: css.row, children: [_jsxs("span", { children: [index + 1, ". ", t(answer.status)] }), _jsxs("span", { children: [answer.score, " ", t('points')] }), _jsx("small", { children: answer.reason }), version?.questions.find(question => question.id === answer.questionId) && _jsx(ExamListeningPrompt, { question: version.questions.find(question => question.id === answer.questionId), bookId: version.bookId, parent: true, synthesizeSpeech: examActions.synthesizeSpeech, sessionId: session.id, useResource: (useResource), t: t }), corrections && _jsx(CorrectionEditor, { answer: answer, question: version?.questions.find(question => question.id === answer.questionId), t: t, save: async (value) => { const key = `correct:${attempt.id}:${attempt.rowRevision}:${JSON.stringify(value)}`; const result = await examActions.command(session.id, { action: 'correct', requestId: requestId(key), attemptId: attempt.id, question: value, revision: attempt.rowRevision }); if (!isAttempt(result))
                                        throw new Error(t('failed')); requestIds.current.delete(key); setAttempt(result); setReview(result.review); setRefresh(n => n + 1); props.notify?.(t('corrected'), true); } })] }, answer.questionId)), _jsxs("div", { className: css.actions, children: [_jsx(Button, { variant: "outline", onClick: () => setCorrections(!corrections), children: t(corrections ? 'close' : 'correction') }), _jsx(Button, { variant: "primary", onClick: props.onMistakes, children: t('openMistakes') }), _jsx(Button, { variant: "outline", onClick: props.onProfile, children: t('openProfile') }), attempt.mode === 'paper' && _jsx(Button, { variant: "ghost", disabled: !model.workspaceId, onClick: () => setView('print'), children: t('reprint') }), version && _jsx(Button, { variant: "ghost", disabled: busy, onClick: () => requestStart(attempt.paperId, attempt.versionId, attempt.mode), children: t('retake') }), _jsx(Button, { variant: "ghost", onClick: () => void run(backToList), children: t('back') })] })] })] }) });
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
function ConceptLine({ question, t }) { return _jsxs("small", { className: css.note, children: [t('concept'), ": ", question.concepts.map(item => item.conceptTitle).join(' · ')] }); }
function AnswerRulesLine({ question, t }) {
    const rules = questionAnswerRules(question);
    const active = [
        !rules.caseSensitive && t('ruleIgnoreCase'),
        rules.ignoreSpaces && t('ruleIgnoreSpaces'),
        rules.ignorePunctuation && t('ruleIgnorePunctuation'),
        rules.ignoreHyphen && t('ruleIgnoreHyphen'),
        rules.contractionInsensitive && t('ruleIgnoreContractions'),
        rules.normalizeMathOperators && t('ruleMathOperators'),
        rules.normalizeTrailingZeros && t('ruleTrailingZeros'),
        rules.normalizeRemainder && t('ruleRemainder'),
        rules.equivalentFractionDecimal && t('ruleFractionDecimal'),
        rules.normalizeUnitAlias && t('ruleUnitAlias'),
    ].filter(Boolean);
    return _jsxs("small", { className: css.note, children: [t('answerRules'), ": ", active.length ? active.join(' · ') : t('none')] });
}
function ExamImage({ actions, sessionId, attemptId, photoId, cropRect, t }) {
    const [image, setImage] = useState(undefined), [failure, setFailure] = useState('');
    const [cropped, setCropped] = useState(!!cropRect);
    const [croppedUrl, setCroppedUrl] = useState('');
    useEffect(() => { let active = true; setImage(undefined); setFailure(''); setCroppedUrl(''); void actions.image(sessionId, attemptId, photoId).then(value => { if (active)
        setImage(value); }).catch(reason => { if (active)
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
            const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.ceil(cropRect.width * img.naturalWidth)));
            const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.ceil(cropRect.height * img.naturalHeight)));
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
    const src = cropped && croppedUrl ? croppedUrl : `data:${image.mediaType};base64,${image.data}`;
    return _jsxs("div", { className: css.stack, children: [cropRect && _jsxs("div", { className: css.actions, children: [_jsx(Button, { type: "button", size: "sm", variant: cropped ? 'primary' : 'outline', onClick: () => setCropped(true), children: t('cropView') }), _jsx(Button, { type: "button", size: "sm", variant: !cropped ? 'primary' : 'outline', onClick: () => setCropped(false), children: t('fullPageView') })] }), _jsx("img", { className: css.sourceImage, alt: t('sourceImage'), "data-exam-cropped": cropped && !!cropRect ? 'true' : 'false', src: src })] });
}
function CorrectionEditor({ answer, question, t, save }) {
    const [value, setValue] = useState(answer), [busy, setBusy] = useState(false), [error, setError] = useState('');
    useEffect(() => { setValue(answer); }, [answer.questionId, answer.status, answer.score, answer.reason, answer.response]);
    if (!question)
        return null;
    return _jsxs("section", { className: css.stack, children: [_jsxs("label", { children: [t('status'), _jsx("select", { value: value.status, onChange: event => setValue(current => ({ ...current, status: event.target.value })), children: ['correct', 'incorrect', 'partial', 'blank'].map(status => _jsx("option", { value: status, children: t(status) }, status)) })] }), _jsxs("label", { children: [t('score'), _jsx("input", { type: "number", min: 0, max: question.maxPoints, step: 0.5, value: value.score ?? '', onChange: event => setValue(current => ({ ...current, score: event.target.value ? Number(event.target.value) : null })) })] }), _jsxs("label", { children: [t('reason'), _jsx("textarea", { value: value.reason, onChange: event => setValue(current => ({ ...current, reason: event.target.value })) })] }), _jsx(Button, { disabled: busy, onClick: () => { setBusy(true); setError(''); void save(value).catch(reason => setError(reason instanceof Error ? reason.message : t('failed'))).finally(() => setBusy(false)); }, children: t('regrade') }), error && _jsx("p", { role: "alert", children: error })] });
}
//# sourceMappingURL=exams-view.js.map