/** Lightweight WebGL stage and touch-friendly orbit controller with zero extra dependencies. */
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
/** Orbit camera state in radians; `azimuth` is unbounded for full 360-degree turning. */
export interface OrbitState {
    /** Current horizontal angle in radians. */
    azimuth: number;
    /** Current vertical angle in radians, constrained between the polar bounds. */
    polar: number;
    /** Target horizontal angle the damped camera eases toward. */
    targetAzimuth: number;
    /** Target vertical angle the damped camera eases toward. */
    targetPolar: number;
    /** True while a pointer drag is actively rotating the camera. */
    dragging: boolean;
}
/** Options for {@link attachOrbitPointer}. */
export interface OrbitPointerOptions {
    /** Lower polar clamp in radians; defaults to 15 degrees. */
    minPolar?: number;
    /** Upper polar clamp in radians; defaults to 65 degrees. */
    maxPolar?: number;
    /** Total movement in CSS pixels below which a gesture counts as a tap; defaults to 6. */
    dragThreshold?: number;
    /** Radians rotated per CSS pixel of drag; defaults to 0.008. */
    sensitivity?: number;
    /**
     * Called for a click/tap that stayed under the drag threshold, with normalized device coordinates.
     * @param ndcX - Horizontal NDC in [-1, 1], left to right.
     * @param ndcY - Vertical NDC in [-1, 1], bottom to top.
     */
    onTap?: (ndcX: number, ndcY: number) => void;
}
/** Per-frame context passed to the stage update callback. */
export interface SceneStageFrame {
    /** Seconds since the stage mounted. */
    time: number;
    /** Clamped delta seconds since the previous frame. */
    dt: number;
    /** Current canvas width in CSS pixels. */
    width: number;
    /** Current canvas height in CSS pixels. */
    height: number;
    /** True when the user prefers reduced motion. */
    reducedMotion: boolean;
    /** Live orbit state the camera can follow. */
    orbit: OrbitState;
}
/** Scene configuration for {@link mountSceneStage}. */
export interface SceneStageSetup {
    /** Scene rendered by the stage. */
    scene: Scene;
    /** Camera rendered by the stage; its aspect is maintained by the stage. */
    camera: PerspectiveCamera;
    /** Optional shared orbit state; a fresh state is created when omitted. */
    orbit?: OrbitState;
    /**
     * Called once per rendered frame before `renderer.render`, ideal for updating rigs and the camera.
     * @param frame - Timing, size, motion preference and orbit state for this frame.
     */
    onFrame?: (frame: SceneStageFrame) => void;
    /**
     * Called after the renderer and camera resize to a new CSS size.
     * @param width - New width in CSS pixels.
     * @param height - New height in CSS pixels.
     * @param camera - Camera whose aspect and projection matrix were updated.
     */
    onResize?: (width: number, height: number, camera: PerspectiveCamera) => void;
    /** Called when the WebGL context is lost so the caller can show a fallback. */
    onContextLost?: () => void;
    /** Called during `dispose` before the renderer releases its context; free scene resources here. */
    dispose?: () => void;
}
/** Live handle returned by {@link mountSceneStage}. */
export interface SceneStageHandle {
    /** The stage's low-power WebGL renderer. */
    readonly renderer: WebGLRenderer;
    /** The renderer's canvas, already attached to the container. */
    readonly canvas: HTMLCanvasElement;
    /** Orbit state owned or shared by the stage. */
    readonly orbit: OrbitState;
    /** Render one frame immediately. */
    renderNow(): void;
    /**
     * Render a fresh frame and capture it as a PNG data URL, useful before handing a slot to another card.
     * @returns PNG data URL, or undefined when disposed, context-lost or capture fails.
     */
    captureSnapshot(): string | undefined;
    /** Stop the loop, detach listeners, dispose scene resources and release the WebGL context. */
    dispose(): void;
}
/**
 * Safely probe whether this environment can create a WebGL context, releasing the probe context immediately.
 * @returns True when WebGL2 or WebGL is available; false in jsdom or non-WebGL environments.
 */
export declare function probeWebGLSupport(): boolean;
/**
 * Create an orbit state with sensible defaults, keeping azimuth and polar values in sync.
 * @param initial - Optional partial state to seed the orbit angles and drag flag.
 * @returns A fresh mutable orbit state.
 */
export declare function createOrbitState(initial?: Partial<OrbitState>): OrbitState;
/**
 * Advance the damped orbit toward its target angles, giving smooth motion after drag release.
 * @param state - Orbit state mutated in place.
 * @param dt - Delta seconds since the previous step.
 * @param damping - Exponential damping rate; higher settles faster.
 */
export declare function stepOrbit(state: OrbitState, dt: number, damping?: number): void;
/**
 * Attach pointer drag rotation and tap detection to an element, returning a cleanup function.
 * Horizontal drags turn azimuth freely; vertical drags adjust polar within the configured bounds.
 * @param element - Interactive element that receives pointer events (usually the stage container).
 * @param state - Orbit state mutated by drags and damping targets.
 * @param options - Polar bounds, drag threshold, sensitivity and tap callback.
 * @returns Cleanup function that removes listeners and restores the element's touch-action.
 */
export declare function attachOrbitPointer(element: HTMLElement, state: OrbitState, options?: OrbitPointerOptions): () => void;
/**
 * Mount a lightweight transparent WebGL stage with resize observation, reduced-motion throttling,
 * context-loss handling, snapshot capture and complete teardown.
 * @param container - DOM element that hosts the renderer canvas.
 * @param setup - Scene, camera and optional frame, resize, context-loss and dispose callbacks.
 * @returns A handle exposing the renderer, canvas, orbit state, snapshot capture and dispose.
 */
export declare function mountSceneStage(container: HTMLElement, setup: SceneStageSetup): SceneStageHandle;
//# sourceMappingURL=stage.d.ts.map