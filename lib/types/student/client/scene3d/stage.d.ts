/** Lightweight WebGL stage and touch-friendly orbit controller with zero extra dependencies. */
import { PerspectiveCamera, Scene, WebGLRenderer } from 'three';
/** Orbit camera state in radians; `azimuth` is unbounded for full 360-degree turning. */
export interface OrbitState {
    azimuth: number;
    polar: number;
    targetAzimuth: number;
    targetPolar: number;
    dragging: boolean;
}
/** Options for {@link attachOrbitPointer}. */
export interface OrbitPointerOptions {
    minPolar?: number;
    maxPolar?: number;
    dragThreshold?: number;
    sensitivity?: number;
    onTap?: (ndcX: number, ndcY: number) => void;
}
/** Per-frame context passed to the stage update callback. */
export interface SceneStageFrame {
    time: number;
    dt: number;
    width: number;
    height: number;
    reducedMotion: boolean;
    orbit: OrbitState;
}
/** Scene configuration for {@link mountSceneStage}. */
export interface SceneStageSetup {
    scene: Scene;
    camera: PerspectiveCamera;
    orbit?: OrbitState;
    onFrame?: (frame: SceneStageFrame) => void;
    onResize?: (width: number, height: number, camera: PerspectiveCamera) => void;
    onContextLost?: () => void;
    dispose?: () => void;
    canvasClassName?: string;
    fallbackSize?: number;
    minSize?: number;
    shouldContinue?: (reducedMotion: boolean) => boolean;
}
/** Live handle returned by {@link mountSceneStage}. */
export interface SceneStageHandle {
    readonly renderer: WebGLRenderer;
    readonly canvas: HTMLCanvasElement;
    readonly orbit: OrbitState;
    renderNow(): void;
    captureSnapshot(): string | undefined;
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