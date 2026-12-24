/** Lightweight WebGL stage and touch-friendly orbit controller with zero extra dependencies. */
import { WebGLRenderer } from 'three';
import { webglSlots } from "./slot-manager.js";
const ORBIT_POLAR_MIN = (15 * Math.PI) / 180;
const ORBIT_POLAR_MAX = (65 * Math.PI) / 180;
const ORBIT_POLAR_DEFAULT = 0.45;
const ORBIT_DAMPING = 9;
const REDUCED_MOTION_FRAME_MS = 120;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
/**
 * Safely probe whether this environment can create a WebGL context, releasing the probe context immediately.
 * @returns True when WebGL2 or WebGL is available; false in jsdom or non-WebGL environments.
 */
export function probeWebGLSupport() {
    if (typeof document === 'undefined')
        return false;
    if (typeof WebGLRenderingContext === 'undefined' && typeof WebGL2RenderingContext === 'undefined')
        return false;
    try {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2') ?? probe.getContext('webgl');
        if (!gl)
            return false;
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return true;
    }
    catch {
        return false;
    }
}
/**
 * Create an orbit state with sensible defaults, keeping azimuth and polar values in sync.
 * @param initial - Optional partial state to seed the orbit angles and drag flag.
 * @returns A fresh mutable orbit state.
 */
export function createOrbitState(initial) {
    const polar = clamp(initial?.polar ?? initial?.targetPolar ?? ORBIT_POLAR_DEFAULT, ORBIT_POLAR_MIN, ORBIT_POLAR_MAX);
    const azimuth = initial?.azimuth ?? initial?.targetAzimuth ?? 0;
    return {
        azimuth,
        polar,
        targetAzimuth: initial?.targetAzimuth ?? azimuth,
        targetPolar: clamp(initial?.targetPolar ?? polar, ORBIT_POLAR_MIN, ORBIT_POLAR_MAX),
        dragging: initial?.dragging ?? false,
    };
}
/**
 * Advance the damped orbit toward its target angles, giving smooth motion after drag release.
 * @param state - Orbit state mutated in place.
 * @param dt - Delta seconds since the previous step.
 * @param damping - Exponential damping rate; higher settles faster.
 */
export function stepOrbit(state, dt, damping = ORBIT_DAMPING) {
    const factor = 1 - Math.exp(-Math.max(0, dt) * damping);
    state.azimuth += (state.targetAzimuth - state.azimuth) * factor;
    state.polar += (state.targetPolar - state.polar) * factor;
    if (Math.abs(state.targetAzimuth - state.azimuth) < 0.0005)
        state.azimuth = state.targetAzimuth;
    if (Math.abs(state.targetPolar - state.polar) < 0.0005)
        state.polar = state.targetPolar;
}
/**
 * Attach pointer drag rotation and tap detection to an element, returning a cleanup function.
 * @param element - Interactive element that receives pointer events (usually the stage container).
 * @param state - Orbit state mutated by drags and damping targets.
 * @param options - Polar bounds, drag threshold, sensitivity and tap callback.
 * @returns Cleanup function that removes listeners and restores the element's touch-action.
 */
export function attachOrbitPointer(element, state, options = {}) {
    const minPolar = options.minPolar ?? ORBIT_POLAR_MIN;
    const maxPolar = options.maxPolar ?? ORBIT_POLAR_MAX;
    const threshold = options.dragThreshold ?? 6;
    const sensitivity = options.sensitivity ?? 0.008;
    const previousTouchAction = element.style.touchAction;
    element.style.touchAction = 'pan-y';
    let pointerId;
    let startX = 0, startY = 0, lastX = 0, lastY = 0, moved = false, velocityAzimuth = 0, velocityPolar = 0;
    const onPointerDown = (event) => {
        if (pointerId !== undefined || (event.pointerType === 'mouse' && event.button !== 0))
            return;
        pointerId = event.pointerId;
        startX = lastX = event.clientX;
        startY = lastY = event.clientY;
        moved = state.dragging = false;
        velocityAzimuth = velocityPolar = 0;
        try {
            element.setPointerCapture?.(event.pointerId);
        }
        catch { }
    };
    const onPointerMove = (event) => {
        if (event.pointerId !== pointerId)
            return;
        if (!moved) {
            if (Math.hypot(event.clientX - startX, event.clientY - startY) < threshold)
                return;
            moved = state.dragging = true;
        }
        velocityAzimuth = -(event.clientX - lastX) * sensitivity;
        velocityPolar = -(event.clientY - lastY) * sensitivity;
        lastX = event.clientX;
        lastY = event.clientY;
        state.azimuth = state.targetAzimuth += velocityAzimuth;
        state.polar = state.targetPolar = clamp(state.targetPolar + velocityPolar, minPolar, maxPolar);
        if (event.cancelable)
            event.preventDefault();
    };
    const finish = (event, allowTap) => {
        if (event.pointerId !== pointerId)
            return;
        pointerId = undefined;
        const wasDragging = moved;
        state.dragging = moved = false;
        try {
            element.releasePointerCapture?.(event.pointerId);
        }
        catch { }
        if (wasDragging) {
            state.targetAzimuth += velocityAzimuth * 6;
            state.targetPolar = clamp(state.targetPolar + velocityPolar * 4, minPolar, maxPolar);
        }
        else if (allowTap) {
            const rect = element.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                options.onTap?.(((event.clientX - rect.left) / rect.width) * 2 - 1, -(((event.clientY - rect.top) / rect.height) * 2 - 1));
            }
        }
        velocityAzimuth = velocityPolar = 0;
    };
    const listeners = [
        ['pointerdown', onPointerDown],
        ['pointermove', onPointerMove],
        ['pointerup', event => finish(event, true)],
        ['pointercancel', event => finish(event, false)],
    ];
    for (const [type, handler] of listeners)
        element.addEventListener(type, handler);
    return () => {
        for (const [type, handler] of listeners)
            element.removeEventListener(type, handler);
        element.style.touchAction = previousTouchAction;
        pointerId = undefined;
        state.dragging = false;
    };
}
/**
 * Mount a lightweight transparent WebGL stage with resize observation, reduced-motion throttling,
 * context-loss handling, snapshot capture and complete teardown.
 * @param container - DOM element that hosts the renderer canvas.
 * @param setup - Scene, camera and optional frame, resize, context-loss and dispose callbacks.
 * @returns A handle exposing the renderer, canvas, orbit state, snapshot capture and dispose.
 */
export function mountSceneStage(container, setup) {
    const renderer = new WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power', preserveDrawingBuffer: true });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = renderer.domElement;
    if (setup.canvasClassName)
        canvas.className = setup.canvasClassName;
    else
        Object.assign(canvas.style, { display: 'block', width: '100%', height: '100%' });
    canvas.setAttribute('aria-hidden', 'true');
    container.replaceChildren(canvas);
    const orbit = setup.orbit ?? createOrbitState();
    const fallbackSize = setup.fallbackSize ?? 1;
    const minSize = setup.minSize ?? 1;
    const reducedQuery = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : undefined;
    let disposed = false, contextLost = false, rafId = 0, width = 1, height = 1, last = performance.now(), lastReducedRender = 0;
    const start = last;
    let observer;
    const renderOnce = (now) => {
        if (disposed || contextLost)
            return;
        const dt = Math.min(0.08, Math.max(0.001, (now - last) / 1000));
        last = now;
        stepOrbit(orbit, dt);
        setup.onFrame?.({ time: (now - start) / 1000, dt, width, height, reducedMotion: !!reducedQuery?.matches, orbit });
        renderer.render(setup.scene, setup.camera);
    };
    const resize = () => {
        if (disposed)
            return;
        width = Math.max(container.clientWidth || fallbackSize, minSize);
        height = Math.max(container.clientHeight || fallbackSize, minSize);
        renderer.setSize(width, height, false);
        setup.camera.aspect = width / height;
        setup.camera.updateProjectionMatrix();
        setup.onResize?.(width, height, setup.camera);
        if (!contextLost)
            renderOnce(performance.now());
    };
    const schedule = () => { if (!disposed && !contextLost && !rafId)
        rafId = requestAnimationFrame(frame); };
    const frame = (now) => {
        rafId = 0;
        if (disposed || contextLost)
            return;
        const reduced = !!reducedQuery?.matches;
        const paused = (typeof document !== 'undefined' && document.hidden) || webglSlots.isPaused();
        const throttle = !setup.shouldContinue && reduced && now - lastReducedRender < REDUCED_MOTION_FRAME_MS;
        if (!paused && !throttle) {
            if (reduced)
                lastReducedRender = now;
            renderOnce(now);
        }
        else {
            last = now;
        }
        if (!setup.shouldContinue || setup.shouldContinue(reduced))
            schedule();
    };
    const onContextLost = (event) => {
        event.preventDefault();
        contextLost = true;
        if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = 0;
        }
        setup.onContextLost?.();
    };
    const onContextRestored = () => { contextLost = false; last = performance.now(); schedule(); };
    const onReducedChange = () => { lastReducedRender = 0; schedule(); };
    resize();
    if (typeof ResizeObserver !== 'undefined') {
        observer = new ResizeObserver(resize);
        observer.observe(container);
    }
    canvas.addEventListener('webglcontextlost', onContextLost, false);
    canvas.addEventListener('webglcontextrestored', onContextRestored, false);
    reducedQuery?.addEventListener?.('change', onReducedChange);
    schedule();
    return {
        renderer,
        canvas,
        orbit,
        renderNow() {
            renderOnce(performance.now());
            if (!setup.shouldContinue || setup.shouldContinue(!!reducedQuery?.matches))
                schedule();
        },
        captureSnapshot() {
            if (disposed || contextLost)
                return undefined;
            try {
                renderOnce(performance.now());
                return canvas.toDataURL('image/png');
            }
            catch {
                return undefined;
            }
        },
        dispose() {
            if (disposed)
                return;
            disposed = true;
            if (rafId) {
                cancelAnimationFrame(rafId);
                rafId = 0;
            }
            observer?.disconnect();
            reducedQuery?.removeEventListener?.('change', onReducedChange);
            canvas.removeEventListener('webglcontextlost', onContextLost);
            canvas.removeEventListener('webglcontextrestored', onContextRestored);
            setup.dispose?.();
            renderer.dispose();
            renderer.forceContextLoss();
            if (canvas.parentNode === container)
                canvas.remove();
        },
    };
}
//# sourceMappingURL=stage.js.map