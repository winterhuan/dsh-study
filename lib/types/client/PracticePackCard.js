import { jsxs as _jsxs, jsx as _jsx, Fragment as _Fragment } from "react/jsx-runtime";
/** Native multi-step practice pack card with sequential unlock, zero-wait local hints and deterministic checking. */
import { useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { practicePackMetaFrom } from "../practice-pack-meta.js";
import { evaluatePracticeAnswer } from "../student/practice/evaluate.js";
import { parseColumnArithmetic } from "../student/exams/column-calc.js";
import { MathDiagramSvg } from "../student/client/math-diagram-svg.js";
import { MathColumnCalcInput } from "../student/client/math-column-calc.js";
import { MathSymbolBar } from "../student/client/math-symbol-bar.js";
import { resolveToolCard } from "./card-frame.js";
import css from '../student/client/learning.module.css';
const EMPTY_PROGRESS = {
    status: 'idle', answer: '', usedHint: false, hintCount: 0, attempts: 0, feedback: '', pendingSubmission: undefined,
};
function freezeSnapshot(value) {
    if (value && typeof value === 'object' && !Object.isFrozen(value)) {
        for (const child of Object.values(value))
            freezeSnapshot(child);
        Object.freeze(value);
    }
    return value;
}
function PackRunner({ callId, meta, t, submitToTutor, recordPractice, onLocalCorrect }) {
    const [index, setIndex] = useState(0);
    const [draft, setDraft] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const [progress, setProgress] = useState({});
    const inputRef = useRef(null);
    const busyRef = useRef(false);
    const items = meta.items;
    const current = items[index];
    const state = (current && progress[current.id]) ?? EMPTY_PROGRESS;
    const doneCount = items.filter(item => progress[item.id]?.status === 'correct' || progress[item.id]?.status === 'escalated').length;
    const allDone = doneCount === items.length;
    function updateItem(id, patch) {
        setProgress(prev => {
            const base = prev[id] ?? EMPTY_PROGRESS;
            return { ...prev, [id]: { ...base, ...(typeof patch === 'function' ? patch(base) : patch) } };
        });
    }
    function revealNextHint() {
        if (!current || state.pendingSubmission || state.hintCount >= current.hints.length)
            return;
        updateItem(current.id, { hintCount: state.hintCount + 1, usedHint: true });
    }
    async function persistPending(itemId, pending) {
        if (!recordPractice || busyRef.current)
            return;
        busyRef.current = true;
        setBusy(true);
        setError('');
        try {
            const attempt = await recordPractice(pending.payload);
            updateItem(itemId, cur => ({
                status: attempt.outcome,
                answer: pending.answer,
                attempts: cur.attempts + 1,
                feedback: attempt.feedback,
                pendingSubmission: undefined,
            }));
            if (attempt.outcome === 'correct')
                onLocalCorrect?.();
        }
        catch (reason) {
            setError(reason instanceof Error && reason.message ? reason.message : t('tutoringFailed'));
        }
        finally {
            busyRef.current = false;
            setBusy(false);
        }
    }
    async function submitLocal(answerText) {
        if (!current || busyRef.current || busy)
            return;
        if (state.pendingSubmission) {
            await persistPending(current.id, state.pendingSubmission);
            return;
        }
        const trimmed = answerText.trim();
        if (!trimmed)
            return;
        setError('');
        const hasObjective = current.checkKind !== 'self-check' && Boolean(current.acceptedAnswers?.length);
        if (!hasObjective) {
            await escalateItem(trimmed);
            return;
        }
        if (recordPractice) {
            const pending = {
                answer: trimmed,
                payload: freezeSnapshot({
                    requestId: crypto.randomUUID(),
                    source: { kind: 'pack', callId, itemId: current.id },
                    answer: trimmed,
                    recording: false,
                    usedHint: state.usedHint,
                }),
            };
            updateItem(current.id, { status: 'idle', answer: trimmed, feedback: '', pendingSubmission: pending });
            await persistPending(current.id, pending);
            return;
        }
        const evaluated = evaluatePracticeAnswer({
            answer: trimmed,
            checkKind: current.checkKind,
            ...(current.acceptedAnswers ? { acceptedAnswers: current.acceptedAnswers } : {}),
            ...(current.answerRules ? { answerRules: current.answerRules } : {}),
        });
        updateItem(current.id, {
            status: evaluated.outcome === 'correct' ? 'correct' : 'incorrect',
            answer: trimmed,
            attempts: state.attempts + 1,
            feedback: evaluated.feedback,
        });
        if (evaluated.outcome === 'correct')
            onLocalCorrect?.();
    }
    async function escalateItem(answerText) {
        if (!current || !submitToTutor || busy)
            return;
        const trimmed = answerText.trim() || state.answer.trim() || '这道题我还不太确定，请老师给一个最小提示。';
        setBusy(true);
        setError('');
        try {
            const payload = {
                source: { kind: 'aid', callId, question: current.prompt },
                ...(current.targetId ? { targetId: current.targetId } : {}),
                answer: trimmed,
            };
            await submitToTutor(payload, crypto.randomUUID());
            updateItem(current.id, { status: 'escalated', answer: trimmed, feedback: t('tutoringSaved') });
        }
        catch (reason) {
            setError(reason instanceof Error && reason.message ? reason.message : t('tutoringFailed'));
        }
        finally {
            setBusy(false);
        }
    }
    function goNext() {
        if (index + 1 < items.length) {
            setIndex(index + 1);
            setDraft('');
            setError('');
        }
    }
    if (!current)
        return null;
    const colProblem = meta.subject === 'math' && /竖式/u.test(current.prompt) ? parseColumnArithmetic(current.prompt) : undefined;
    const hasPendingSubmission = state.pendingSubmission !== undefined;
    const pendingOrBusy = busy || hasPendingSubmission;
    const itemDone = state.status === 'correct' || state.status === 'escalated';
    const locked = pendingOrBusy || itemDone;
    const isChoice = current.kind === 'choice' && Boolean(current.options?.length);
    const auxActions = (_jsxs(_Fragment, { children: [current.hints.length > state.hintCount && state.status !== 'correct' && (_jsxs(Button, { type: "button", size: "sm", variant: "ghost", disabled: pendingOrBusy, onClick: revealNextHint, children: [t('packShowHint'), " (", state.hintCount, "/", current.hints.length, ")"] })), submitToTutor && !itemDone && (_jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: pendingOrBusy, onClick: () => void escalateItem(draft), children: t('packAskTutor') }))] }));
    return _jsxs("section", { className: `${css.editor} study-surface`, "data-study-practice-pack": "", "aria-label": meta.title, children: [_jsxs("div", { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }, children: [_jsx("strong", { children: meta.title }), _jsxs("small", { className: css.listeningMeta, children: [index + 1, " / ", items.length] })] }), _jsx("p", { style: { margin: '6px 0', whiteSpace: 'pre-wrap' }, children: current.prompt }), current.mathDiagram && _jsx(MathDiagramSvg, { diagram: current.mathDiagram }), state.hintCount > 0 && _jsx("div", { role: "status", style: { display: 'grid', gap: 4 }, children: current.hints.slice(0, state.hintCount).map((hint, idx) => (_jsxs("small", { className: css.listeningMeta, children: [t('packHintPrefix').replace('{n}', String(idx + 1)), hint] }, idx))) }), isChoice ? (_jsxs(_Fragment, { children: [_jsx("div", { className: css.actions, role: "group", "aria-label": t('tutoringAnswer'), children: current.options.map((opt, idx) => (_jsxs(Button, { type: "button", size: "sm", variant: state.answer === opt ? 'primary' : 'outline', disabled: locked, onClick: () => { setDraft(opt); void submitLocal(opt); }, children: [String.fromCharCode(65 + idx), ". ", opt] }, `${idx}:${opt}`))) }), _jsxs("div", { className: css.actions, children: [hasPendingSubmission && (_jsx(Button, { type: "button", size: "sm", variant: "primary", disabled: busy, onClick: () => void persistPending(current.id, state.pendingSubmission), children: t('packCheckAnswer') })), auxActions] })] })) : (_jsxs("form", { onSubmit: event => { event.preventDefault(); void submitLocal(draft); }, style: { display: 'grid', gap: 6 }, children: [colProblem && _jsx(MathColumnCalcInput, { problem: colProblem, value: draft, onChange: setDraft, disabled: locked, markHint: t('mathColumnCalcHint') }), _jsxs("label", { children: [t('tutoringAnswer'), _jsx("textarea", { ref: inputRef, maxLength: 4000, value: draft, disabled: locked, onChange: event => setDraft(event.target.value) })] }), meta.subject === 'math' && _jsx(MathSymbolBar, { targetRef: inputRef, value: draft, onChange: setDraft, toggleLabel: t('mathSymbolsToggle'), toolbarLabel: t('mathSymbolsLabel'), disabled: pendingOrBusy || state.status === 'correct' }), _jsxs("div", { className: css.actions, children: [_jsx(Button, { type: "submit", size: "sm", variant: "primary", disabled: busy || (!hasPendingSubmission && (!draft.trim() || itemDone)), children: t('packCheckAnswer') }), auxActions] })] })), state.feedback && _jsxs("p", { role: "status", className: css.listeningMeta, children: [state.feedback, state.status === 'correct' && current.explanation ? ` · ${current.explanation}` : ''] }), error && _jsx("p", { role: "alert", children: error }), _jsxs("div", { className: css.actions, children: [itemDone && index + 1 < items.length && _jsx(Button, { type: "button", size: "sm", variant: "primary", onClick: goNext, children: t('packNextItem') }), allDone && _jsx("span", { className: css.listeningMeta, role: "status", children: t('packCompleted').replace('{n}', String(items.length)) })] })] });
}
/**
 * Keyed toolview for `study_practice_pack`.
 * @param props - Tool call identity, block state, translator, and optional practice/tutoring callbacks.
 * @returns The interactive practice pack or a status/error message.
 */
export function PracticePackCard({ callId, block, t, submitToTutor, recordPractice, onLocalCorrect }) {
    const resolved = resolveToolCard(block, practicePackMetaFrom, {
        loading: t('openmaicRendering'),
        failed: t('openmaicRenderFailed'),
        rawFallback: true,
    });
    if (!resolved.ok)
        return _jsx("p", { className: css.listeningMeta, children: resolved.text });
    return _jsx(PackRunner, { callId: callId, meta: resolved.meta, t: t, ...(submitToTutor ? { submitToTutor } : {}), ...(recordPractice ? { recordPractice } : {}), ...(onLocalCorrect ? { onLocalCorrect } : {}) });
}
//# sourceMappingURL=PracticePackCard.js.map