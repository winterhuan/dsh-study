/** Lightweight WebGL stage and touch-friendly orbit controller with zero extra dependencies. */
import { WebGLRenderer } from 'three';
import { webglSlots } from "./slot-manager.js";
/** Minimum polar angle (radians) from the vertical axis, about 15 degrees. */
const ORBIT_POLAR_MIN = (15 * Math.PI) / 180;
/** Maximum polar angle (radians) from the vertical axis, about 65 degrees. */
const ORBIT_POLAR_MAX = (65 * Math.PI) / 180;
/** Default starting polar angle (radians), about 26 degrees. */
const ORBIT_POLAR_DEFAULT = 0.45;
/** Default damping rate used after pointer release. */
const ORBIT_DAMPING = 9;
/** Reduced-motion idle frame interval in milliseconds. */
const REDUCED_MOTION_FRAME_MS = 120;
function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
}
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
 * Horizontal drags turn azimuth freely; vertical drags adjust polar within the configured bounds.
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
    let startX = 0;
    let startY = 0;
    let lastX = 0;
    let lastY = 0;
    let moved = false;
    let velocityAzimuth = 0;
    let velocityPolar = 0;
    const onPointerDown = (event) => {
        if (pointerId !== undefined)
            return;
        if (event.pointerType === 'mouse' && event.button !== 0)
            return;
        pointerId = event.pointerId;
        startX = event.clientX;
        startY = event.clientY;
        lastX = event.clientX;
        lastY = event.clientY;
        moved = false;
        velocityAzimuth = 0;
        velocityPolar = 0;
        state.dragging = false;
        try {
            element.setPointerCapture?.(event.pointerId);
        }
        catch {
            // Pointer capture is best-effort and unavailable in some synthetic environments.
        }
    };
    const onPointerMove = (event) => {
        if (event.pointerId !== pointerId)
            return;
        if (!moved) {
            const totalX = event.clientX - startX;
            const totalY = event.clientY - startY;
            if (Math.hypot(totalX, totalY) < threshold)
                return;
            moved = true;
            state.dragging = true;
        }
        const dx = event.clientX - lastX;
        const dy = event.clientY - lastY;
        lastX = event.clientX;
        lastY = event.clientY;
        velocityAzimuth = -dx * sensitivity;
        velocityPolar = -dy * sensitivity;
        state.targetAzimuth += velocityAzimuth;
        state.targetPolar = clamp(state.targetPolar + velocityPolar, minPolar, maxPolar);
        state.azimuth = state.targetAzimuth;
        state.polar = state.targetPolar;
        if (event.cancelable)
            event.preventDefault();
    };
    const finish = (event, allowTap) => {
        if (event.pointerId !== pointerId)
            return;
        pointerId = undefined;
        const wasDragging = moved;
        state.dragging = false;
        try {
            element.releasePointerCapture?.(event.pointerId);
        }
        catch {
            // Ignore capture release failures from synthetic events.
        }
        if (wasDragging) {
            state.targetAzimuth += velocityAzimuth * 6;
            state.targetPolar = clamp(state.targetPolar + velocityPolar * 4, minPolar, maxPolar);
        }
        else if (allowTap) {
            const rect = element.getBoundingClientRect();
            if (rect.width > 0 && rect.height > 0) {
                const ndcX = ((event.clientX - rect.left) / rect.width) * 2 - 1;
                const ndcY = -(((event.clientY - rect.top) / rect.height) * 2 - 1);
                options.onTap?.(ndcX, ndcY);
            }
        }
        moved = false;
        velocityAzimuth = 0;
        velocityPolar = 0;
    };
    const onPointerUp = (event) => {
        finish(event, true);
    };
    const onPointerCancel = (event) => {
        finish(event, false);
    };
    element.addEventListener('pointerdown', onPointerDown);
    element.addEventListener('pointermove', onPointerMove);
    element.addEventListener('pointerup', onPointerUp);
    element.addEventListener('pointercancel', onPointerCancel);
    return () => {
        element.removeEventListener('pointerdown', onPointerDown);
        element.removeEventListener('pointermove', onPointerMove);
        element.removeEventListener('pointerup', onPointerUp);
        element.removeEventListener('pointercancel', onPointerCancel);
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
    const renderer = new WebGLRenderer({
        alpha: true,
        antialias: true,
        powerPreference: 'low-power',
        preserveDrawingBuffer: true,
    });
    renderer.setClearColor(0x000000, 0);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const canvas = renderer.domElement;
    canvas.style.display = 'block';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.setAttribute('aria-hidden', 'true');
    container.replaceChildren(canvas);
    const orbit = setup.orbit ?? createOrbitState();
    const reducedQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : undefined;
    let disposed = false;
    let contextLost = false;
    let rafId = 0;
    let width = 1;
    let height = 1;
    let last = performance.now();
    let lastReducedRender = 0;
    const start = last;
    let observer;
    const renderOnce = (now) => {
        if (disposed || contextLost)
            return;
        const dt = Math.min(0.08, Math.max(0.001, (now - last) / 1000));
        last = now;
        stepOrbit(orbit, dt);
        setup.onFrame?.({
            time: (now - start) / 1000,
            dt,
            width,
            height,
            reducedMotion: !!reducedQuery?.matches,
            orbit,
        });
        renderer.render(setup.scene, setup.camera);
    };
    const resize = () => {
        if (disposed)
            return;
        width = Math.max(container.clientWidth || 1, 1);
        height = Math.max(container.clientHeight || 1, 1);
        renderer.setSize(width, height, false);
        setup.camera.aspect = width / height;
        setup.camera.updateProjectionMatrix();
        setup.onResize?.(width, height, setup.camera);
        if (!contextLost)
            renderOnce(performance.now());
    };
    const frame = (now) => {
        rafId = 0;
        if (disposed || contextLost)
            return;
        const reduced = !!reducedQuery?.matches;
        const paused = (typeof document !== 'undefined' && document.hidden) || webglSlots.isPaused();
        if (!paused && (!reduced || now - lastReducedRender >= REDUCED_MOTION_FRAME_MS)) {
            if (reduced)
                lastReducedRender = now;
            renderOnce(now);
        }
        else {
            last = now;
        }
        schedule();
    };
    const schedule = () => {
        if (disposed || contextLost || rafId)
            return;
        rafId = requestAnimationFrame(frame);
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
    const onContextRestored = () => {
        contextLost = false;
        last = performance.now();
        schedule();
    };
    const onReducedChange = () => {
        lastReducedRender = 0;
        schedule();
    };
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