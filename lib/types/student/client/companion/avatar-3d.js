import { jsx as _jsx } from "react/jsx-runtime";
/** WebGL Three.js companion avatar with automatic 2D SVG fallback when WebGL is unavailable. */
import { useEffect, useRef, useState } from 'react';
import { createCompanionRig } from "./avatar-3d-rig.js";
import { SvgCompanionAvatar } from "./avatar-svg.js";
import { webglSlots } from "../scene3d/slot-manager.js";
import { mountSceneStage, probeWebGLSupport } from "../scene3d/stage.js";
import css from './companion.module.css';
let leaseSequence = 0;
/** Render an interactive 3D companion figurine in a transparent WebGL canvas, falling back cleanly to 2D SVG.
 * @param props - Active persona, mood, live mouth openness and accessible label.
 * @returns Live 3D canvas or 2D SVG fallback.
 */
export function ThreeCompanionAvatar(props) {
    const { character, mood, mouthOpen, mouthOpenRef, onReady, onFallback, speaking, label } = props;
    const hostRef = useRef(null);
    const [leaseId] = useState(() => `companion-avatar-${++leaseSequence}`);
    const [fallback, setFallback] = useState(() => typeof WebGLRenderingContext === 'undefined');
    const [suspended, setSuspended] = useState(() => webglSlots.activeId('companion') !== undefined);
    const stateRef = useRef({ mood, mouthOpen, mouthOpenRef, speaking, pointerX: 0, pointerY: 0 });
    const drawNowRef = useRef(undefined);
    const onReadyRef = useRef(onReady);
    const onFallbackRef = useRef(onFallback);
    onReadyRef.current = onReady;
    onFallbackRef.current = onFallback;
    stateRef.current.mood = mood;
    stateRef.current.mouthOpen = mouthOpen;
    stateRef.current.mouthOpenRef = mouthOpenRef;
    stateRef.current.speaking = speaking;
    useEffect(() => {
        if (fallback)
            onFallbackRef.current?.();
    }, [fallback]);
    useEffect(() => {
        drawNowRef.current?.();
    }, [mood, speaking, mouthOpen]);
    // Pause gracefully while another tenant (such as the reward diorama) owns the companion WebGL channel.
    useEffect(() => {
        if (fallback)
            return;
        let active = true;
        const sync = () => {
            if (!active)
                return;
            const holder = webglSlots.activeId('companion');
            if (holder === undefined)
                setSuspended(false);
            else if (holder !== leaseId)
                setSuspended(true);
        };
        sync();
        return webglSlots.subscribe(sync);
    }, [fallback, leaseId]);
    useEffect(() => {
        const container = hostRef.current;
        if (!container || fallback || suspended)
            return;
        const holder = webglSlots.activeId('companion');
        if (holder !== undefined && holder !== leaseId) {
            setSuspended(true);
            return;
        }
        let stage;
        let disposed = false;
        let unmounted = false;
        let acquired = false;
        const detachStage = () => {
            if (disposed)
                return;
            disposed = true;
            drawNowRef.current = undefined;
            stage?.dispose();
            stage = undefined;
            container.replaceChildren();
        };
        const onEvict = () => {
            const snapshot = stage?.captureSnapshot();
            detachStage();
            if (!unmounted)
                setSuspended(true);
            return snapshot;
        };
        webglSlots.acquire('companion', { id: leaseId, channel: 'companion', onEvict });
        acquired = true;
        try {
            if (!probeWebGLSupport()) {
                webglSlots.release('companion', leaseId);
                acquired = false;
                setFallback(true);
                return () => { unmounted = true; };
            }
            const rig = createCompanionRig(character);
            stage = mountSceneStage(container, {
                scene: rig.scene,
                camera: rig.camera,
                canvasClassName: css.avatarCanvas,
                fallbackSize: 116,
                minSize: 48,
                shouldContinue: reduced => !reduced || stateRef.current.speaking,
                onFrame: ({ time, dt, reducedMotion }) => {
                    const s = stateRef.current;
                    rig.update(time, dt, {
                        mood: s.mood,
                        mouthOpen: s.mouthOpenRef ? s.mouthOpenRef.current : s.mouthOpen,
                        speaking: s.speaking,
                        pointerX: s.pointerX,
                        pointerY: s.pointerY,
                        reducedMotion,
                    });
                },
                onContextLost: () => { if (!disposed)
                    setFallback(true); },
                dispose: () => rig.dispose(),
            });
            onReadyRef.current?.();
            drawNowRef.current = () => stage?.renderNow();
            return () => {
                unmounted = true;
                detachStage();
                if (acquired)
                    webglSlots.release('companion', leaseId);
            };
        }
        catch {
            unmounted = true;
            detachStage();
            if (acquired)
                webglSlots.release('companion', leaseId);
            setFallback(true);
            return undefined;
        }
    }, [character, fallback, suspended, leaseId]);
    if (fallback || suspended)
        return _jsx(SvgCompanionAvatar, { ...props });
    return _jsx("div", { ref: hostRef, className: css.avatar3dHost, role: "img", "aria-label": label, "data-companion-character": character, "data-companion-mood": mood, "data-companion-mode": "3d", onPointerMove: event => {
            const rect = event.currentTarget.getBoundingClientRect();
            if (!rect.width || !rect.height)
                return;
            stateRef.current.pointerX = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width) * 2 - 1));
            stateRef.current.pointerY = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height) * 2 - 1));
        }, onPointerLeave: () => { stateRef.current.pointerX = 0; stateRef.current.pointerY = 0; } });
}
//# sourceMappingURL=avatar-3d.js.map