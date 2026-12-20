import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Zero-wait local deterministic practice runner for Tier A (listening/recitation) and Tier B (notebooks/mistakes). */
import { lazy, Suspense, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { parseColumnArithmetic } from "../exams/column-calc.js";
import { useTextSpeaker } from "./english-speech.js";
import { ListeningPractice } from "./listening-practice.js";
import { RecitationPractice } from "./recitation-practice.js";
import { MathColumnCalcInput } from "./math-column-calc.js";
import { MathDiagramSvg } from "./math-diagram-svg.js";
import { MathSymbolBar } from "./math-symbol-bar.js";
import { MathWorkAttachment } from "./math-scratchpad.js";
import { PhonicsChips } from "./phonics-chips.js";
import { ChineseRadicalWorkshop, PhonicsTrackBuilder, canUsePhonicsTrack, canUseRadicalWorkshop } from "./practice-play-skins.js";
import { readListeningResume, saveListeningResume } from "./listening-resume.js";
import { readRecitationResume, saveRecitationResume } from "./recitation-resume.js";
import { isCompanionExamQuiet, reportCompanionListening, reportCompanionSignal, subscribeCompanionBus } from "./companion/companion-bus.js";
import css from './workbench.module.css';
import learnCss from './learning.module.css';
const ADVENTURE_MODE_KEY = 'study-practice-adventure-mode:v1';
const LazyMicroAdventureBanner = lazy(() => import("./micro-adventure.js").then(mod => ({ default: mod.MicroAdventureBanner })));
function readAdventureMode() {
    try {
        if (typeof window !== 'undefined') {
            const stored = window.localStorage.getItem(ADVENTURE_MODE_KEY);
            if (stored === 'standard' || stored === 'adventure')
                return stored;
        }
    }
    catch {
        // Local preference storage is best-effort.
    }
    return 'adventure';
}
/** Local zero-wait practice view hosted inside the learning workbench. */
export function PracticeRunner({ sessionId, workspace, selection, actions, escalateToTutor, synthesizeSpeech, openKnowledgeLesson, onDone, onRecorded, notify, rewardTheme, onOpenRewards, t, }) {
    const [prepared, setPrepared] = useState(undefined);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState('');
    const selectionKey = JSON.stringify(selection);
    useEffect(() => {
        const controller = new AbortController();
        setLoading(true);
        setLoadError('');
        setPrepared(undefined);
        void actions.prepare(sessionId, selection, controller.signal)
            .then(result => { if (!controller.signal.aborted)
            setPrepared(result); })
            .catch(reason => { if (!controller.signal.aborted)
            setLoadError(reason instanceof Error ? reason.message : t('menuUnavailable')); })
            .finally(() => { if (!controller.signal.aborted)
            setLoading(false); });
        return () => controller.abort();
    }, [sessionId, selectionKey]);
    if (loading) {
        return _jsx("div", { className: css.stack, "data-study-practice-runner": "", children: _jsx("div", { className: css.loading, "aria-busy": "true", "aria-label": t('menuLoading'), children: _jsx("span", {}) }) });
    }
    if (loadError || !prepared) {
        return _jsxs("div", { className: css.stack, "data-study-practice-runner": "", children: [_jsx("p", { role: "alert", children: loadError || t('menuUnavailable') }), _jsxs("div", { className: css.between, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: onDone, children: t('wbBack') }), _jsx(Button, { size: "sm", variant: "primary", onClick: () => void escalateToTutor(selection), children: t('practiceOpenChat') })] })] });
    }
    if (prepared.kind === 'audio' && prepared.audio) {
        const audio = prepared.audio;
        const saved = readListeningResume(sessionId, workspace);
        const matching = saved && saved.bookId === audio.bookId && saved.audioId === audio.audioId && saved.sha256 === audio.sha256 && saved.revision === (audio.transcript?.revision ?? 0) ? saved : undefined;
        return _jsxs("div", { className: css.stack, "data-study-practice-runner": "audio", children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: prepared.title }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => void escalateToTutor(prepared.selection), children: t('practiceAskTutor') })] }), _jsx(ListeningPractice, { sessionId: sessionId, title: prepared.title, src: `data:${audio.mediaType};base64,${audio.data}`, transcript: audio.transcript, requestId: `local-audio-${audio.audioId}`, storageKey: `study-local-listening:${sessionId}:${audio.audioId}:${audio.sha256}`, resumeIndex: matching?.index, resumeCompleted: matching?.completed, synthesize: synthesizeSpeech ? (req, signal) => synthesizeSpeech(sessionId, req, signal) : undefined, openReview: openKnowledgeLesson ? () => openKnowledgeLesson(sessionId, audio.bookId, audio.lessonId) : undefined, onRecordingChange: active => reportCompanionListening(sessionId, active), onSubmitted: () => { reportCompanionSignal(sessionId, 'encouraging'); onRecorded?.(); }, onResume: (index, meta) => saveListeningResume({
                        sessionId,
                        workspace,
                        bookId: audio.bookId,
                        lessonId: audio.lessonId,
                        indexSha256: audio.indexSha256,
                        audioId: audio.audioId,
                        sha256: audio.sha256,
                        title: prepared.title,
                        revision: audio.transcript?.revision ?? 0,
                        index,
                        ...meta,
                        updatedAt: Date.now(),
                    }), checkReading: async (answer, signal) => {
                        if (answer.source.kind !== 'listening' || !answer.recording)
                            throw new Error('请先选择分句并录制跟读');
                        return actions.checkReading(sessionId, {
                            selection: prepared.selection,
                            segmentId: answer.source.segmentId,
                            transcriptRevision: answer.source.transcriptRevision,
                            recording: answer.recording,
                        }, signal);
                    }, submit: async (answer, requestId) => {
                        const src = answer.source;
                        if (src.kind !== 'listening')
                            throw new Error(t('practiceSelectListeningSegment'));
                        await actions.record(sessionId, {
                            requestId,
                            source: {
                                kind: 'reading',
                                selection: prepared.selection,
                                segmentId: src.segmentId,
                                transcriptRevision: src.transcriptRevision,
                            },
                            answer: answer.answer.trim(),
                            recording: Boolean(answer.recording),
                            usedHint: false,
                        }, new AbortController().signal);
                    }, t: t })] });
    }
    if (prepared.kind === 'recitation' && prepared.recitation) {
        const rec = prepared.recitation;
        const saved = readRecitationResume(sessionId, workspace);
        const matching = saved && saved.bookId === rec.bookId && saved.lessonId === rec.lessonId && saved.contentSha256 === rec.contentSha256 ? saved : undefined;
        return _jsxs("div", { className: css.stack, "data-study-practice-runner": "recitation", children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: prepared.title }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => void escalateToTutor(prepared.selection), children: t('practiceAskTutor') })] }), _jsx(RecitationPractice, { sessionId: sessionId, title: rec.title, subject: rec.subject, segments: rec.segments, requestId: `local-recite-${rec.lessonId}`, contentSha256: rec.contentSha256, learnerGrade: prepared.learnerGrade, resumeIndex: matching?.index, resumeCompleted: matching?.completed, resumeMaskMode: matching?.maskMode, synthesize: synthesizeSpeech ? (req, signal) => synthesizeSpeech(sessionId, req, signal) : undefined, onRecordingChange: active => reportCompanionListening(sessionId, active), onSubmitted: () => { reportCompanionSignal(sessionId, 'encouraging'); onRecorded?.(); }, onResume: state => saveRecitationResume({
                        sessionId,
                        workspace,
                        bookId: rec.bookId,
                        lessonId: rec.lessonId,
                        indexSha256: rec.indexSha256,
                        contentSha256: rec.contentSha256,
                        title: rec.title,
                        index: state.index,
                        maskMode: state.maskMode,
                        total: state.total,
                        completed: state.completed,
                        completedCount: state.completedCount,
                        updatedAt: Date.now(),
                    }), checkReading: async (answer, signal) => {
                        if (answer.source.kind !== 'recitation' || !answer.recording)
                            throw new Error('请先录制跟读');
                        return actions.checkReading(sessionId, {
                            selection: prepared.selection,
                            segmentId: answer.source.segmentId,
                            contentSha256: answer.source.contentSha256,
                            recording: answer.recording,
                        }, signal);
                    }, submit: async (answer, requestId) => {
                        const src = answer.source;
                        if (src.kind !== 'recitation')
                            throw new Error(t('practiceSelectRecitationSegment'));
                        await actions.record(sessionId, {
                            requestId,
                            source: {
                                kind: 'reading',
                                selection: prepared.selection,
                                segmentId: src.segmentId,
                                contentSha256: src.contentSha256,
                            },
                            answer: answer.answer.trim(),
                            recording: Boolean(answer.recording),
                            usedHint: false,
                        }, new AbortController().signal);
                    }, t: t })] });
    }
    return _jsx(ItemsRunner, { sessionId: sessionId, prepared: prepared, actions: actions, escalateToTutor: escalateToTutor, synthesizeSpeech: synthesizeSpeech, onDone: onDone, onRecorded: onRecorded, notify: notify, rewardTheme: rewardTheme, onOpenRewards: onOpenRewards, t: t });
}
function ItemsRunner({ sessionId, prepared, actions, escalateToTutor, synthesizeSpeech, onDone, onRecorded, notify, rewardTheme, onOpenRewards, t, }) {
    const items = prepared.items ?? [];
    const [index, setIndex] = useState(0);
    const [finished, setFinished] = useState(false);
    const [draft, setDraft] = useState('');
    const [workImage, setWorkImage] = useState(undefined);
    const [states, setStates] = useState({});
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [images, setImages] = useState({});
    const [loadingImage, setLoadingImage] = useState(false);
    const [variants, setVariants] = useState({});
    const [activeVariant, setActiveVariant] = useState(undefined);
    const [variantDraft, setVariantDraft] = useState('');
    const [variantHintCount, setVariantHintCount] = useState(0);
    const [variantStatus, setVariantStatus] = useState('idle');
    const [variantFeedback, setVariantFeedback] = useState('');
    const [pendingVariant, setPendingVariant] = useState(undefined);
    const busyRef = useRef(false);
    const inputRef = useRef(null);
    const speaker = useTextSpeaker(synthesizeSpeech ? (req, signal) => synthesizeSpeech(sessionId, req, signal) : undefined);
    const current = items[index];
    const [adventureMode, setAdventureMode] = useState(readAdventureMode);
    const examQuiet = useSyncExternalStore(subscribeCompanionBus, isCompanionExamQuiet);
    const completedSteps = items.filter(item => {
        const status = states[item.id]?.status;
        return status === 'correct' || status === 'incorrect' || status === 'revealed' || status === 'escalated';
    }).length;
    function changeAdventureMode(next) {
        setAdventureMode(next);
        try {
            if (typeof window !== 'undefined')
                window.localStorage.setItem(ADVENTURE_MODE_KEY, next);
        }
        catch {
            // Local preference storage is best-effort.
        }
    }
    const adventureBanner = items.length > 0 && !examQuiet
        ? _jsx(Suspense, { fallback: null, children: _jsx(LazyMicroAdventureBanner, { theme: rewardTheme ?? 'ocean', totalSteps: items.length, completedSteps: completedSteps, finished: finished, mode: adventureMode, onModeChange: changeAdventureMode, onOpenRewards: onOpenRewards, onRest: onDone, t: t }) })
        : null;
    useEffect(() => () => speaker.stop(), []);
    // Silently prefetch a transfer variant in the background while the learner redoes the original mistake.
    useEffect(() => {
        const src = current?.mistakeSource;
        if (!src || src.mistakeId in variants)
            return;
        const controller = new AbortController();
        void actions.prefetchVariant(sessionId, src.mistakeId, src.revision, controller.signal)
            .then(res => {
            if (!controller.signal.aborted)
                setVariants(prev => ({ ...prev, [src.mistakeId]: res.variant }));
        })
            .catch(() => { });
        return () => controller.abort();
    }, [sessionId, current?.mistakeSource?.mistakeId, current?.mistakeSource?.revision]);
    function getState(id) {
        return states[id] ?? { status: 'idle', answer: '', usedHint: false, hintCount: 0, attempts: 0, feedback: '', pendingSubmission: undefined };
    }
    function patchState(id, patch) {
        setStates(prev => ({ ...prev, [id]: { status: 'idle', answer: '', usedHint: false, hintCount: 0, attempts: 0, feedback: '', pendingSubmission: undefined, ...prev[id], ...patch } }));
    }
    function revealHint() {
        if (!current)
            return;
        const st = getState(current.id);
        if (st.hintCount >= current.hints.length)
            return;
        patchState(current.id, { hintCount: st.hintCount + 1, usedHint: true });
    }
    async function loadPhoto(item) {
        const src = item.mistakeSource;
        const pageId = src?.regions[0]?.pageId;
        if (!src || !pageId || !actions.loadMistakeImage || loadingImage || images[item.id])
            return;
        setLoadingImage(true);
        setError('');
        try {
            const img = await actions.loadMistakeImage(sessionId, src.batchId, pageId, new AbortController().signal);
            setImages(prev => ({ ...prev, [item.id]: img }));
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('menuUnavailable'));
        }
        finally {
            setLoadingImage(false);
        }
    }
    async function submitObjective(answerText) {
        if (!current || busy || busyRef.current)
            return;
        const trimmed = answerText.trim();
        const st = getState(current.id);
        if (!trimmed && !st.pendingSubmission)
            return;
        const input = st.pendingSubmission ?? {
            requestId: `pr-${crypto.randomUUID()}`,
            source: { kind: 'prepared-item', selection: prepared.selection, itemId: current.id },
            answer: trimmed,
            recording: false,
            usedHint: st.usedHint,
        };
        await persistSubmission(current.id, input);
    }
    async function persistSubmission(itemId, input) {
        if (busyRef.current)
            return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        patchState(itemId, { answer: input.answer, pendingSubmission: input });
        const st = getState(itemId);
        try {
            const result = await actions.record(sessionId, input, new AbortController().signal);
            const attempt = result.attempt;
            patchState(itemId, {
                status: attempt.outcome === 'correct' ? 'correct' : attempt.outcome === 'incorrect' ? 'incorrect' : 'revealed',
                answer: attempt.answer,
                attempts: st.attempts + 1,
                feedback: attempt.feedback,
                pendingSubmission: undefined,
            });
            if (attempt.outcome === 'correct')
                reportCompanionSignal(sessionId, 'encouraging');
            onRecorded?.();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('tutoringFailed'));
        }
        finally {
            busyRef.current = false;
            setBusy(false);
        }
    }
    async function recordSelfCheck(outcome) {
        if (!current || busy || busyRef.current)
            return;
        const st = getState(current.id);
        const answerText = draft.trim() || st.answer.trim() || (outcome === 'correct' ? '[自查通过]' : '[自查待巩固]');
        const input = st.pendingSubmission ?? {
            requestId: `pr-${crypto.randomUUID()}`,
            source: { kind: 'prepared-item', selection: prepared.selection, itemId: current.id },
            answer: answerText,
            recording: false,
            usedHint: st.usedHint,
            selfOutcome: outcome,
        };
        await persistSubmission(current.id, input);
    }
    async function escalateCurrent() {
        if (!current || busy)
            return;
        const st = getState(current.id);
        const priorAnswer = draft.trim() || st.answer.trim();
        let targetSelection = current.escalationSelection ?? prepared.selection;
        if (targetSelection.kind === 'mistake' && (priorAnswer || workImage)) {
            targetSelection = {
                ...targetSelection,
                priorAttempt: {
                    answer: priorAnswer || '[附手写演算图，请老师诊断步骤]',
                    ...(st.usedHint ? { usedHint: true } : {}),
                },
            };
        }
        setBusy(true);
        setError('');
        try {
            await escalateToTutor(targetSelection);
            patchState(current.id, { status: 'escalated' });
            notify(t('wbSent'), true);
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('tutoringFailed'));
        }
        finally {
            setBusy(false);
        }
    }
    async function submitVariantAnswer() {
        const mistakeSource = current?.mistakeSource;
        if (!activeVariant || !current || !mistakeSource || busy || busyRef.current)
            return;
        const trimmed = variantDraft.trim();
        if (!trimmed && !pendingVariant)
            return;
        const isObjective = activeVariant.checkKind !== 'self-check' && Boolean(activeVariant.acceptedAnswers?.length);
        if (!isObjective) {
            setVariantStatus('revealed');
            setVariantFeedback(activeVariant.explanation || activeVariant.displayAnswer || t('practiceSelfCheckHint'));
            return;
        }
        const input = pendingVariant ?? {
            requestId: `prv-${crypto.randomUUID()}`,
            source: {
                kind: 'variant',
                selection: prepared.selection,
                mistakeId: mistakeSource.mistakeId,
                revision: mistakeSource.revision,
                variantId: activeVariant.id,
            },
            answer: trimmed,
            recording: false,
            usedHint: variantHintCount > 0,
        };
        busyRef.current = true;
        setBusy(true);
        setError('');
        setPendingVariant(input);
        setVariantStatus('idle');
        setVariantFeedback('');
        try {
            const result = await actions.record(sessionId, input, new AbortController().signal);
            setPendingVariant(undefined);
            setVariantStatus(result.attempt.outcome === 'correct' ? 'correct' : 'incorrect');
            setVariantFeedback(result.attempt.feedback + (result.attempt.outcome === 'correct' && activeVariant.explanation ? ` · ${activeVariant.explanation}` : ''));
            if (result.attempt.outcome === 'correct')
                reportCompanionSignal(sessionId, 'encouraging');
            onRecorded?.();
        }
        catch (reason) {
            setError(reason instanceof Error ? reason.message : t('tutoringFailed'));
        }
        finally {
            busyRef.current = false;
            setBusy(false);
        }
    }
    function advance() {
        speaker.stop();
        setActiveVariant(undefined);
        setVariantDraft('');
        setVariantHintCount(0);
        setVariantStatus('idle');
        setVariantFeedback('');
        setPendingVariant(undefined);
        setWorkImage(undefined);
        setError('');
        if (index + 1 < items.length) {
            setIndex(index + 1);
            setDraft('');
        }
        else {
            setFinished(true);
        }
    }
    if (finished || !current) {
        const independent = items.filter(item => getState(item.id).status === 'correct' && !getState(item.id).usedHint).length;
        const assisted = items.filter(item => getState(item.id).status === 'correct' && getState(item.id).usedHint).length;
        const missed = items.filter(item => getState(item.id).status === 'incorrect');
        async function escalateMissed() {
            if (!missed.length || busy)
                return;
            setBusy(true);
            setError('');
            try {
                if (prepared.selection.kind === 'mistakes') {
                    const missedSet = new Set(missed.map(item => item.targetId));
                    const filtered = prepared.selection.questions.filter(q => missedSet.has(q.mistakeId)).map(q => {
                        const matched = missed.find(item => item.targetId === q.mistakeId);
                        const st = matched ? getState(matched.id) : undefined;
                        return st?.answer ? { ...q, priorAttempt: { answer: st.answer, ...(st.usedHint ? { usedHint: true } : {}) } } : q;
                    });
                    if (filtered.length)
                        await escalateToTutor({ ...prepared.selection, questions: filtered });
                }
                else if (missed.length === 1 && missed[0]?.escalationSelection) {
                    await escalateToTutor(missed[0].escalationSelection);
                }
                else {
                    await escalateToTutor(prepared.selection);
                }
                notify(t('wbSent'), true);
            }
            catch (reason) {
                setError(reason instanceof Error ? reason.message : t('tutoringFailed'));
            }
            finally {
                setBusy(false);
            }
        }
        return _jsxs("div", { className: css.stack, "data-study-practice-summary": "", children: [adventureBanner, _jsx("h3", { children: t('practiceSummaryTitle') }), _jsx("p", { children: t('practiceSummaryStats')
                        .replace('{total}', String(items.length))
                        .replace('{ind}', String(independent))
                        .replace('{ast}', String(assisted))
                        .replace('{missed}', String(missed.length)) }), missed.length > 0 && _jsxs("div", { className: css.card, children: [_jsx("strong", { children: t('practiceMissedHeading') }), _jsx("ul", { children: missed.map(item => _jsx("li", { children: item.prompt.slice(0, 80) }, item.id)) }), _jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: () => void escalateMissed(), children: t('practiceEscalateMissed').replace('{n}', String(missed.length)) })] }), error && _jsx("p", { role: "alert", children: error }), _jsxs("div", { className: css.between, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: () => { setIndex(0); setFinished(false); setDraft(''); setStates({}); }, children: t('practiceRedoRound') }), _jsx(Button, { size: "sm", variant: "primary", onClick: onDone, children: t('practiceDone') })] })] });
    }
    const st = getState(current.id);
    const isObjective = current.checkKind !== 'self-check' && Boolean(current.acceptedAnswers?.length);
    const playTarget = current.acceptedAnswers?.[0] ?? '';
    const playSkinsVisible = adventureMode === 'adventure' && !examQuiet && st.status !== 'correct' && st.status !== 'escalated';
    const showPhonicsTrack = playSkinsVisible && current.checkKind === 'english-spell' && canUsePhonicsTrack(playTarget);
    const showRadicalWorkshop = playSkinsVisible && current.checkKind === 'chinese-dictate' && canUseRadicalWorkshop(playTarget);
    const colProblem = prepared.subject === 'math' && /竖式/u.test(current.prompt) ? parseColumnArithmetic(current.prompt) : undefined;
    const prefetched = current.mistakeSource ? variants[current.mistakeSource.mistakeId] : undefined;
    if (activeVariant) {
        return _jsxs("div", { className: css.stack, "data-study-practice-variant": "", children: [_jsxs("div", { className: css.between, children: [_jsx("strong", { children: t('practiceVariantTitle') }), _jsx(Button, { size: "sm", variant: "ghost", disabled: busy || !!pendingVariant, onClick: () => setActiveVariant(undefined), children: t('wbBack') })] }), _jsxs("article", { className: css.card, children: [_jsx("p", { style: { whiteSpace: 'pre-wrap' }, children: activeVariant.prompt }), activeVariant.mathDiagram && _jsx(MathDiagramSvg, { diagram: activeVariant.mathDiagram }), variantHintCount > 0 && _jsx("div", { role: "status", children: activeVariant.hints.slice(0, variantHintCount).map((h, i) => _jsxs("p", { className: css.muted, children: [t('packHintPrefix').replace('{n}', String(i + 1)), h] }, i)) }), activeVariant.options?.length ? (_jsx("div", { className: css.filters, children: activeVariant.options.map((opt, idx) => (_jsxs(Button, { size: "sm", variant: variantDraft === opt ? 'primary' : 'outline', disabled: busy || !!pendingVariant || variantStatus === 'correct', onClick: () => setVariantDraft(opt), children: [String.fromCharCode(65 + idx), ". ", opt] }, `${idx}:${opt}`))) })) : (_jsx("textarea", { className: css.input, value: variantDraft, disabled: busy || !!pendingVariant || variantStatus === 'correct', onChange: event => setVariantDraft(event.target.value), placeholder: t('tutoringAnswer') })), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "primary", disabled: busy || (!variantDraft.trim() && !pendingVariant) || variantStatus === 'correct', onClick: () => void submitVariantAnswer(), children: t('packCheckAnswer') }), variantHintCount < activeVariant.hints.length && variantStatus !== 'correct' && (_jsxs(Button, { size: "sm", variant: "ghost", disabled: busy || !!pendingVariant, onClick: () => setVariantHintCount(c => c + 1), children: [t('packShowHint'), " (", variantHintCount, "/", activeVariant.hints.length, ")"] })), _jsx(Button, { size: "sm", variant: "outline", disabled: busy || !!pendingVariant, onClick: advance, children: index + 1 < items.length ? t('packNextItem') : t('practiceFinish') })] }), variantFeedback && _jsx("p", { role: "status", children: variantFeedback }), error && _jsx("p", { role: "alert", children: error })] })] });
    }
    return _jsxs("div", { className: css.stack, "data-study-practice-runner": "items", children: [adventureBanner, _jsxs("div", { className: css.between, children: [_jsx("div", { children: _jsx("strong", { children: prepared.title }) }), _jsxs("small", { className: css.muted, children: [index + 1, " / ", items.length] })] }), _jsxs("article", { className: css.card, children: [current.subtitle && _jsx("small", { className: css.muted, children: current.subtitle }), _jsx("p", { style: { whiteSpace: 'pre-wrap' }, children: current.prompt }), current.mathDiagram && _jsx(MathDiagramSvg, { diagram: current.mathDiagram }), current.phonicsHint?.length && st.hintCount > 0 ? _jsx(PhonicsChips, { term: current.acceptedAnswers?.[0] ?? '', t: t }) : null, current.speakText && (_jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "outline", onClick: () => void speaker.speak(`item:${current.id}:normal`, current.speakText, { language: current.speakLanguage ?? 'auto', slow: false }), children: t('practiceSpeak') }), _jsx(Button, { size: "sm", variant: "ghost", onClick: () => void speaker.speak(`item:${current.id}:slow`, current.speakText, { language: current.speakLanguage ?? 'auto', slow: true }), children: t('practiceSpeakSlow') })] })), current.mistakeSource?.regions.length && actions.loadMistakeImage ? (_jsx("div", { className: css.filters, children: !images[current.id]
                            ? _jsx(Button, { size: "sm", variant: "ghost", disabled: loadingImage, onClick: () => void loadPhoto(current), children: t(loadingImage ? 'menuLoading' : 'practiceShowPhoto') })
                            : _jsx("img", { src: `data:${images[current.id].mediaType};base64,${images[current.id].data}`, alt: current.subtitle || prepared.title, style: { maxWidth: '100%', borderRadius: 6 } }) })) : null, current.typingNotice && _jsx("small", { className: css.muted, children: t('practiceTypingNotice') }), st.hintCount > 0 && _jsx("div", { role: "status", children: current.hints.slice(0, st.hintCount).map((hint, idx) => (_jsxs("p", { className: css.muted, children: [t('packHintPrefix').replace('{n}', String(idx + 1)), hint] }, idx))) }), showPhonicsTrack && _jsx(PhonicsTrackBuilder, { itemId: current.id, term: playTarget, onUseScaffold: () => patchState(current.id, { usedHint: true }), onChangeDraft: value => setDraft(value), onSpeakChunk: text => void speaker.speak(`phonics:${current.id}:${text}`, text, { language: 'en', slow: false }), t: t }, `phonics:${current.id}`), showRadicalWorkshop && _jsx(ChineseRadicalWorkshop, { itemId: current.id, term: playTarget, onUseScaffold: () => patchState(current.id, { usedHint: true }), onChangeDraft: value => setDraft(value), t: t }, `radical:${current.id}`), colProblem && _jsx(MathColumnCalcInput, { problem: colProblem, value: draft, onChange: setDraft, disabled: busy || !!st.pendingSubmission || st.status === 'correct', markHint: t('mathColumnCalcHint') }), _jsxs("form", { className: learnCss.editor, onSubmit: event => {
                            event.preventDefault();
                            if (isObjective)
                                void submitObjective(draft);
                            else
                                patchState(current.id, { status: 'revealed', answer: draft.trim() });
                        }, children: [_jsxs("label", { children: [t('tutoringAnswer'), _jsx("textarea", { ref: inputRef, maxLength: 4000, value: draft, disabled: busy || !!st.pendingSubmission || st.status === 'correct', onChange: event => setDraft(event.target.value) })] }), prepared.subject === 'math' && _jsx(MathSymbolBar, { targetRef: inputRef, value: draft, onChange: setDraft, toggleLabel: t('mathSymbolsToggle'), toolbarLabel: t('mathSymbolsLabel'), disabled: busy || !!st.pendingSubmission || st.status === 'correct' }), prepared.subject === 'math' && current.mistakeSource && (_jsx(MathWorkAttachment, { value: workImage, onChange: setWorkImage, onError: setError, disabled: busy || !!st.pendingSubmission || st.status === 'correct', labels: { openScratchpad: t('mathScratchpadOpen'), closeScratchpad: t('mathScratchpadClose'), uploadPhoto: t('mathWorkPhotoUpload'), clearCanvas: t('mathScratchpadClear'), useDrawing: t('mathScratchpadUse'), discardImage: t('mathWorkPhotoDiscard'), previewAlt: t('mathWorkPhotoPreview'), canvasTitle: t('mathScratchpadTitle') } })), _jsxs("div", { className: css.filters, children: [isObjective ? (_jsx(Button, { type: "submit", size: "sm", variant: "primary", disabled: busy || (!draft.trim() && !st.pendingSubmission) || st.status === 'correct', children: t('packCheckAnswer') })) : (_jsx(Button, { type: "submit", size: "sm", variant: "primary", disabled: busy || st.status === 'correct' || st.status === 'revealed', children: t('practiceRevealReference') })), current.hints.length > st.hintCount && st.status !== 'correct' && (_jsxs(Button, { type: "button", size: "sm", variant: "ghost", disabled: busy || !!st.pendingSubmission, onClick: revealHint, children: [t('packShowHint'), " (", st.hintCount, "/", current.hints.length, ")"] })), _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: busy || !!st.pendingSubmission, onClick: () => void escalateCurrent(), children: t('practiceAskTutor') })] })] }), !isObjective && st.status === 'revealed' && (_jsxs("div", { className: css.stack, role: "status", children: [current.displayAnswer && _jsxs("p", { children: [_jsx("strong", { children: t('practiceReferenceLabel') }), current.displayAnswer] }), _jsxs("div", { className: css.filters, children: [_jsx(Button, { size: "sm", variant: "primary", disabled: busy || st.pendingSubmission?.selfOutcome === 'incorrect', onClick: () => void recordSelfCheck('correct'), children: t('practiceSelfCorrect') }), _jsx(Button, { size: "sm", variant: "outline", disabled: busy || st.pendingSubmission?.selfOutcome === 'correct', onClick: () => void recordSelfCheck('incorrect'), children: t('practiceSelfIncorrect') })] })] })), st.feedback && _jsxs("p", { role: "status", children: [st.feedback, st.status === 'correct' && current.displayAnswer ? ` · ${current.displayAnswer}` : ''] }), error && _jsx("p", { role: "alert", children: error }), _jsxs("div", { className: css.between, children: [st.status === 'correct' && prefetched ? (_jsx(Button, { size: "sm", variant: "outline", onClick: () => { setActiveVariant(prefetched); setVariantDraft(''); setVariantHintCount(0); setVariantStatus('idle'); setVariantFeedback(''); }, children: t('practiceChallengeVariant') })) : _jsx("span", {}), (st.status === 'correct' || st.status === 'incorrect' || st.status === 'escalated') && (_jsx(Button, { size: "sm", variant: "primary", disabled: busy, onClick: advance, children: index + 1 < items.length ? t('packNextItem') : t('practiceFinish') }))] })] })] });
}
//# sourceMappingURL=practice-runner.js.map