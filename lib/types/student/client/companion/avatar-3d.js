import { jsx as _jsx } from "react/jsx-runtime";
/** WebGL Three.js companion avatar with automatic 2D SVG fallback when WebGL is unavailable. */
import { useEffect, useRef, useState } from 'react';
import { WebGLRenderer } from 'three';
import { createCompanionRig } from "./avatar-3d-rig.js";
import { SvgCompanionAvatar } from "./avatar-svg.js";
import css from './companion.module.css';
/** Render an interactive 3D companion figurine in a transparent WebGL canvas, falling back cleanly to 2D SVG.
 * @param props - Active persona, mood, live mouth openness and accessible label.
 * @returns Live 3D canvas or 2D SVG fallback.
 */
export function ThreeCompanionAvatar(props) {
    const { character, mood, mouthOpen, mouthOpenRef, onReady, onFallback, speaking, label } = props;
    const hostRef = useRef(null);
    const [fallback, setFallback] = useState(() => typeof WebGLRenderingContext === 'undefined');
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
    useEffect(() => {
        const container = hostRef.current;
        if (!container || fallback)
            return;
        let renderer;
        let rig;
        let rafId = 0;
        let disposed = false;
        let observer;
        let canvas;
        try {
            const probe = document.createElement('canvas');
            const gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
            if (!gl) {
                setFallback(true);
                return;
            }
            gl.getExtension('WEBGL_lose_context')?.loseContext();
            renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
            renderer.setClearColor(0x000000, 0);
            renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
            canvas = renderer.domElement;
            canvas.className = css.avatarCanvas;
            canvas.setAttribute('aria-hidden', 'true');
            container.replaceChildren(canvas);
            rig = createCompanionRig(character);
            onReadyRef.current?.();
            const reducedQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : undefined;
            let last = performance.now();
            const start = last;
            const renderOnce = (now) => {
                if (disposed || !renderer || !rig)
                    return;
                const dt = Math.min(0.08, Math.max(0.001, (now - last) / 1000));
                last = now;
                const liveMouth = stateRef.current.mouthOpenRef ? stateRef.current.mouthOpenRef.current : stateRef.current.mouthOpen;
                rig.update((now - start) / 1000, dt, {
                    mood: stateRef.current.mood,
                    mouthOpen: liveMouth,
                    speaking: stateRef.current.speaking,
                    pointerX: stateRef.current.pointerX,
                    pointerY: stateRef.current.pointerY,
                    reducedMotion: !!reducedQuery?.matches,
                });
                renderer.render(rig.scene, rig.camera);
            };
            const resize = () => {
                if (!renderer || !rig || !container)
                    return;
                const width = Math.max(container.clientWidth || 116, 48);
                const height = Math.max(container.clientHeight || 116, 48);
                renderer.setSize(width, height, false);
                rig.camera.aspect = width / height;
                rig.camera.updateProjectionMatrix();
                renderOnce(performance.now());
            };
            resize();
            if (typeof ResizeObserver !== 'undefined') {
                observer = new ResizeObserver(resize);
                observer.observe(container);
            }
            const onContextLost = (event) => { event.preventDefault(); if (!disposed)
                setFallback(true); };
            canvas.addEventListener('webglcontextlost', onContextLost, false);
            const schedule = () => {
                if (disposed || rafId)
                    return;
                rafId = requestAnimationFrame(renderFrame);
            };
            drawNowRef.current = schedule;
            const onReducedChange = () => { schedule(); };
            reducedQuery?.addEventListener?.('change', onReducedChange);
            const renderFrame = (now) => {
                rafId = 0;
                if (disposed || !renderer || !rig)
                    return;
                if (!document.hidden)
                    renderOnce(now);
                else
                    last = now;
                // Avoid spinning 60fps when the user prefers reduced motion and the character is not speaking.
                if (!reducedQuery?.matches || stateRef.current.speaking) {
                    rafId = requestAnimationFrame(renderFrame);
                }
            };
            schedule();
            return () => {
                disposed = true;
                drawNowRef.current = undefined;
                if (rafId)
                    cancelAnimationFrame(rafId);
                reducedQuery?.removeEventListener?.('change', onReducedChange);
                observer?.disconnect();
                canvas?.removeEventListener('webglcontextlost', onContextLost);
                rig?.dispose();
                renderer?.dispose();
                renderer?.forceContextLoss();
                container.replaceChildren();
            };
        }
        catch {
            rig?.dispose();
            renderer?.dispose();
            renderer?.forceContextLoss();
            setFallback(true);
            return undefined;
        }
    }, [character, fallback]);
    if (fallback)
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