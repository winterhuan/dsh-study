import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button, IconPlayOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { study3dLabMetaFrom, lab3dSubmissionSchema } from "../lab3d-meta.js";
import { computeVoxelViews, parseLab3dNumber } from "../lab3d-math.js";
import { CubeNetScene } from "../student/client/lab3d/CubeNetScene.js";
import { VoxelViewsScene } from "../student/client/lab3d/VoxelViewsScene.js";
import { BalanceScaleScene } from "../student/client/lab3d/BalanceScaleScene.js";
import { VolumeContainerScene } from "../student/client/lab3d/VolumeContainerScene.js";
import { SceneDioramaLab } from "../student/client/lab3d/SceneDioramaLab.js";
import { probeWebGLSupport } from "../student/client/scene3d/stage.js";
import { webglSlots } from "../student/client/scene3d/slot-manager.js";
import css from '../student/client/lab3d/lab3d.module.css';
function LabRunner({ callId, meta, t, recordPractice, submitToTutor, onLocalCorrect, synthesizeSpeech }) {
    const { spec, mode } = meta;
    const [active3d, setActive3d] = useState(false);
    const [fallback, setFallback] = useState(() => !probeWebGLSupport());
    const [snapshot, setSnapshot] = useState();
    const [selectedCellId, setSelectedCellId] = useState();
    const [selectedEmptyCell, setSelectedEmptyCell] = useState();
    const [builtVoxels, setBuiltVoxels] = useState([]);
    const [drawGrid, setDrawGrid] = useState(() => spec.engine === 'voxel-views' ? Array.from({ length: spec.gridSize }, () => Array(spec.gridSize).fill(false)) : []);
    const [addedIndices, setAddedIndices] = useState([]);
    const [numericAnswer, setNumericAnswer] = useState('');
    const [selectedPropIds, setSelectedPropIds] = useState([]);
    const [hintCount, setHintCount] = useState(0);
    const [attempt, setAttempt] = useState();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(false);
    const [sent, setSent] = useState(false);
    const [pending, setPending] = useState();
    const pendingRef = useRef(undefined);
    const busyRef = useRef(false);
    const capture = useRef(undefined);
    const mounted = useRef(true);
    const captureReady = useCallback((next) => { capture.current = next; }, []);
    const contextLost = useCallback(() => {
        capture.current = undefined;
        setActive3d(false);
        setFallback(true);
        webglSlots.release('aid', callId);
    }, [callId]);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
            capture.current?.();
            capture.current = undefined;
            webglSlots.release('aid', callId);
        };
    }, [callId]);
    function activate() {
        if (!probeWebGLSupport()) {
            contextLost();
            return;
        }
        webglSlots.acquire('aid', { id: callId, channel: 'aid', onEvict: () => {
                const png = capture.current?.();
                capture.current = undefined;
                setSnapshot(png);
                setActive3d(false);
                return png;
            } });
        setFallback(false);
        setActive3d(true);
    }
    function sleep() {
        setSnapshot(capture.current?.());
        capture.current = undefined;
        setActive3d(false);
        webglSlots.release('aid', callId);
    }
    function changeAnswer(change) {
        if (busyRef.current || pendingRef.current || attempt?.outcome === 'correct')
            return;
        setAttempt(undefined);
        setSnapshot(undefined);
        setSent(false);
        change();
    }
    function submission() {
        switch (spec.challenge?.kind) {
            case 'find-item': return selectedPropIds[0] ? { kind: 'scene-pick', propId: selectedPropIds[0] } : undefined;
            case 'light-imagery': return selectedPropIds.length === spec.challenge.clues.length ? { kind: 'scene-sequence', propIds: selectedPropIds } : undefined;
            case 'opposite-face': return selectedCellId ? { kind: 'opposite-face', selectedCellId } : undefined;
            case 'complete-net': return selectedEmptyCell ? { kind: 'complete-net', ...selectedEmptyCell } : undefined;
            case 'build-from-views': return { kind: 'build-from-views', voxels: builtVoxels };
            case 'draw-projection': return { kind: 'draw-projection', grid: drawGrid };
            case 'balance-weights': return spec.engine === 'balance-scale' ? { kind: 'balance-weights', addedWeights: addedIndices.map(index => spec.availableWeights[index]) } : undefined;
            case 'solve-unknown': {
                const value = parseLab3dNumber(numericAnswer);
                return value === undefined ? undefined : { kind: 'solve-unknown', value };
            }
            case 'box-total-volume':
            case 'box-remaining-blocks':
            case 'cone-pours-to-fill':
            case 'cone-volume': {
                const value = parseLab3dNumber(numericAnswer);
                return value === undefined ? undefined : { kind: 'volume-answer', value };
            }
            default: return undefined;
        }
    }
    async function submit() {
        if (!recordPractice || busyRef.current || attempt?.outcome === 'correct')
            return;
        const answer = lab3dSubmissionSchema.safeParse(submission());
        if (!answer.success)
            return;
        const input = pendingRef.current ?? {
            requestId: crypto.randomUUID(), source: { kind: 'lab3d', callId },
            answer: JSON.stringify(answer.data), recording: false, usedHint: hintCount > 0,
        };
        pendingRef.current = input;
        setPending(input);
        busyRef.current = true;
        setBusy(true);
        setError(false);
        try {
            const result = await recordPractice(input);
            if (!mounted.current)
                return;
            pendingRef.current = undefined;
            setPending(undefined);
            setAttempt(result);
            if (result.outcome === 'correct')
                onLocalCorrect?.();
        }
        catch {
            if (mounted.current)
                setError(true);
        }
        finally {
            busyRef.current = false;
            if (mounted.current)
                setBusy(false);
        }
    }
    async function askTutor() {
        if (!submitToTutor || busyRef.current || pendingRef.current)
            return;
        busyRef.current = true;
        setBusy(true);
        setError(false);
        try {
            await submitToTutor({
                source: { kind: 'aid', callId, question: t('lab3dTutorQuestion').replace('{title}', meta.title).replace('{spec}', JSON.stringify(spec)).slice(0, 2000) },
                ...(spec.targetId ? { targetId: spec.targetId } : {}),
                answer: t('lab3dTutorAnswer').replace('{answer}', attempt?.answer ?? JSON.stringify(submission()) ?? '').replace('{feedback}', attempt?.feedback ?? '').slice(0, 8000),
            }, crypto.randomUUID());
            if (mounted.current)
                setSent(true);
        }
        catch {
            if (mounted.current)
                setError(true);
        }
        finally {
            busyRef.current = false;
            if (mounted.current)
                setBusy(false);
        }
    }
    const correct = attempt?.outcome === 'correct';
    const challenge = mode === 'challenge';
    const viewKeys = { front: 'lab3dFront', left: 'lab3dLeft', top: 'lab3dTop' };
    let guide;
    if (spec.engine === 'cube-net') {
        const targetId = spec.challenge?.kind === 'opposite-face' ? spec.challenge.targetCellId : undefined;
        const target = spec.cells.find(cell => cell.id === targetId);
        guide = !challenge ? t('lab3dCubeDemo') : spec.challenge?.kind === 'opposite-face'
            ? t('lab3dOppositeGuide').replace('{label}', target?.label ?? target?.id ?? '') : t('lab3dCompleteGuide');
    }
    else if (spec.engine === 'balance-scale')
        guide = !challenge ? t('lab3dBalanceDemo') : t(spec.challenge?.kind === 'solve-unknown' ? 'lab3dEquationGuide' : 'lab3dBalanceGuide');
    else if (spec.engine === 'volume-container') {
        guide = spec.variant === 'fill-box'
            ? !challenge ? t('lab3dBoxDemo') : spec.challenge?.kind === 'box-remaining-blocks' ? t('lab3dBoxRemainingGuide').replace('{n}', String(spec.prefilledCount ?? 0)) : t('lab3dBoxTotalGuide')
            : !challenge ? t('lab3dConeDemo') : spec.challenge?.kind === 'cone-volume' ? t('lab3dConeVolumeGuide').replace('{n}', String(spec.cylinderVolume)) : t('lab3dConeGuide');
    }
    else if (spec.engine === 'scene-diorama')
        guide = t(!challenge ? 'lab3dSceneDemo' : spec.challenge?.kind === 'light-imagery' ? 'lab3dSceneImagery' : 'lab3dSceneFind');
    else
        guide = !challenge ? t('lab3dVoxelDemo') : spec.challenge?.kind === 'draw-projection'
            ? t('lab3dDrawGuide').replace('{view}', t(viewKeys[spec.challenge.view])) : t('lab3dBuildGuide');
    const hint = spec.engine === 'cube-net' ? t(hintCount > 1 ? 'lab3dHintCubeNext' : 'lab3dHintCube')
        : spec.engine === 'scene-diorama' ? t(spec.challenge?.kind === 'light-imagery' ? hintCount > 1 ? 'lab3dImageryHintNext' : 'lab3dImageryHint' : hintCount > 1 ? 'lab3dSceneHintNext' : 'lab3dSceneHint')
            : spec.engine === 'balance-scale' ? t(spec.challenge?.kind === 'solve-unknown' ? 'lab3dEquationHint' : 'lab3dBalanceHint')
                : spec.engine === 'volume-container' ? t(spec.variant === 'fill-box' ? 'lab3dBoxHint' : 'lab3dConeHint')
                    : spec.challenge?.kind === 'draw-projection' ? hintCount > 1 ? t('lab3dHintDrawNext') : t('lab3dHintDraw').replace('{n}', String(computeVoxelViews(spec.voxels ?? [], spec.gridSize)[spec.challenge.view][0]?.filter(Boolean).length ?? 0))
                        : t(hintCount > 1 ? 'lab3dHintBuildNext' : 'lab3dHintBuild');
    return _jsxs("section", { className: css.card, "aria-label": meta.title, children: [_jsxs("header", { className: css.header, children: [_jsx("h3", { children: meta.title }), _jsxs("span", { className: css.badge, children: [t('lab3dBadge'), ' · ', t(challenge ? 'lab3dChallenge' : 'lab3dDemo')] })] }), _jsx("p", { children: guide }), _jsx("div", { className: css.toolbar, children: active3d ? _jsx(Button, { type: "button", size: "sm", variant: "outline", onClick: sleep, children: t('lab3dFlat') })
                    : _jsxs(Button, { type: "button", size: "sm", variant: "outline", onClick: activate, children: [_jsx(IconPlayOutlineRegular, {}), t('lab3dActivate')] }) }), fallback && _jsx("p", { className: css.notice, role: "status", children: t('lab3dFallback') }), !active3d && snapshot && _jsx("img", { className: css.snapshot, src: snapshot, alt: t('lab3dSnapshot') }), _jsx("fieldset", { className: css.frozen, disabled: busy || !!pending, children: spec.engine === 'cube-net' ? _jsx(CubeNetScene, { spec: spec, mode: mode, active3d: active3d, foldLocked: challenge && !attempt && hintCount === 0, maxFold: !challenge || !!attempt ? 1 : hintCount ? 0.5 : 0, selectedCellId: selectedCellId, selectedEmptyCell: selectedEmptyCell, submittedResult: attempt, onSelectCell: id => changeAnswer(() => setSelectedCellId(id)), onSelectEmptyCell: cell => changeAnswer(() => setSelectedEmptyCell(cell)), onCaptureSnapshot: captureReady, onContextLost: contextLost, t: t })
                    : spec.engine === 'balance-scale' ? _jsx(BalanceScaleScene, { spec: spec, mode: mode, active3d: active3d, addedIndices: addedIndices, answer: numericAnswer, showHints: hintCount > 0, correct: correct, onChangeAdded: indices => changeAnswer(() => setAddedIndices(indices)), onChangeAnswer: answer => changeAnswer(() => setNumericAnswer(answer)), onCaptureSnapshot: captureReady, onContextLost: contextLost, t: t })
                        : spec.engine === 'volume-container' ? _jsx(VolumeContainerScene, { spec: spec, mode: mode, active3d: active3d, answer: numericAnswer, showHints: hintCount > 0, correct: correct, onChangeAnswer: answer => changeAnswer(() => setNumericAnswer(answer)), onCaptureSnapshot: captureReady, onContextLost: contextLost, t: t })
                            : spec.engine === 'scene-diorama' ? _jsx(SceneDioramaLab, { spec: spec, mode: mode, active3d: active3d, selectedIds: selectedPropIds, locked: busy || !!pending || correct, correct: correct, synthesizeSpeech: synthesizeSpeech, onChangeSelection: ids => changeAnswer(() => setSelectedPropIds(ids)), onCaptureSnapshot: captureReady, onContextLost: contextLost, t: t })
                                : _jsx(VoxelViewsScene, { spec: spec, mode: mode, active3d: active3d, builtVoxels: builtVoxels, drawGrid: drawGrid, showHints: hintCount > 0, submitted: !!attempt, onChangeVoxels: voxels => changeAnswer(() => setBuiltVoxels(voxels)), onChangeDrawGrid: grid => changeAnswer(() => setDrawGrid(grid)), onCaptureSnapshot: captureReady, onContextLost: contextLost, t: t }) }), challenge && _jsxs(_Fragment, { children: [_jsxs("div", { className: css.toolbar, children: [_jsx(Button, { type: "button", size: "sm", variant: "primary", disabled: busy || correct || !recordPractice || !submission(), onClick: () => void submit(), children: t(busy ? 'lab3dPending' : 'lab3dSubmit') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: busy || !!pending || correct || hintCount >= 2, onClick: () => setHintCount(count => count + 1), children: t('lab3dHint') }), attempt && !correct && _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: busy, onClick: () => setAttempt(undefined), children: t('lab3dRetry') }), attempt && !correct && submitToTutor && _jsx(Button, { type: "button", size: "sm", variant: "outline", disabled: busy || !!pending || sent, onClick: () => void askTutor(), children: t('lab3dAskTutor') })] }), hintCount > 0 && _jsx("p", { className: css.notice, children: hint }), !recordPractice && _jsx("p", { className: css.notice, children: t('lab3dUnavailable') }), attempt && _jsxs("div", { className: css.result, role: "status", children: [_jsx("span", { children: t(correct ? 'lab3dCorrect' : attempt.outcome === 'incorrect' ? 'lab3dIncorrect' : 'lab3dUnknown') }), _jsx("p", { children: attempt.feedback })] }), sent && _jsx("p", { role: "status", children: t('lab3dSent') }), error && _jsx("p", { role: "alert", children: t('lab3dFailed') })] })] });
}
/**
 * Render a persisted 3D lab result without creating a WebGL context until explicitly activated.
 * @param props - Tool result identity, locale and optional Student practice/tutoring callbacks.
 * @returns A keyed interactive lab, or a localized unavailable/loading state for invalid results.
 */
export function Lab3dCard({ callId, block, t, ...handlers }) {
    const meta = useMemo(() => 'kind' in block && !block.isError ? study3dLabMetaFrom(block.meta) : undefined, [block]);
    if (!('kind' in block))
        return _jsx("p", { children: t('lab3dLoading') });
    if (!meta)
        return _jsx("p", { children: t('lab3dInvalid') });
    return _jsx(LabRunner, { callId: callId, meta: meta, t: t, ...handlers }, `${callId}:${JSON.stringify(meta)}`);
}
//# sourceMappingURL=Lab3dCard.js.map