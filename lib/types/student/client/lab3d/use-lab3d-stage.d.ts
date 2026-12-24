/** Shared WebGL stage hook, orbit camera framing and canvas label textures for lab3d scenes. */
import { type DependencyList, type RefObject } from 'react';
import { CanvasTexture, PerspectiveCamera, Scene } from 'three';
import { type ToyResourceCollector } from '../scene3d/materials.ts';
import { type OrbitState, type SceneStageFrame } from '../scene3d/stage.ts';
/** Setup context provided to a lab3d scene builder inside {@link useLab3dStage}. */
export interface Lab3dStageContext {
    scene: Scene;
    camera: PerspectiveCamera;
    resources: ToyResourceCollector;
}
/** Frame and tap hooks returned by a lab3d scene builder. */
export interface Lab3dStageHooks {
    onFrame: (frame: SceneStageFrame) => void;
    onTap?: (ndcX: number, ndcY: number) => void;
}
/** Configuration for {@link useLab3dStage}. */
export interface UseLab3dStageOptions {
    container: RefObject<HTMLDivElement | null>;
    active3d: boolean;
    far?: number;
    disposeOnSnapshot?: boolean;
    onContextLost: () => void;
    onCaptureSnapshot?: ((capture: (() => string | undefined) | undefined) => void) | undefined;
    build: (ctx: Lab3dStageContext) => Lab3dStageHooks;
}
/**
 * Mount and manage a Three.js WebGL stage for a lab3d scene with orbit pointer controls,
 * snapshot capture registration, automatic resource disposal and context-loss fallback.
 * @param options - Stage container, lifecycle callbacks and scene builder.
 * @param deps - Additional React dependencies that require rebuilding the 3D scene.
 */
export declare function useLab3dStage(options: UseLab3dStageOptions, deps: DependencyList): void;
/**
 * Position a perspective camera on a sphere around `(0, lookAtY, 0)` driven by `orbit`.
 * @param camera - Camera to position and aim.
 * @param orbit - Live orbit angles.
 * @param distance - Orbit radius from the target point.
 * @param lookAtY - World Y coordinate of the look-at target.
 * @param options - Optional azimuth offset, polar override and Y position origin.
 */
export declare function positionOrbitCamera(camera: PerspectiveCamera, orbit: OrbitState, distance: number, lookAtY: number, options?: {
    azimuthOffset?: number;
    polar?: number;
    cameraYOffset?: number;
}): void;
/**
 * Render centered label text onto a tracked Three.js `CanvasTexture`.
 * @param resources - Collector that owns and disposes the created texture.
 * @param text - Label text to paint.
 * @param options - Dimensions, colors, font and text width bound.
 * @returns The tracked texture, or `undefined` when 2D canvas rendering is unavailable.
 */
export declare function createCanvasLabelTexture(resources: ToyResourceCollector, text: string, options: {
    width: number;
    height: number;
    bg: string;
    fg: string;
    font: string;
    maxWidth: number;
}): CanvasTexture | undefined;
//# sourceMappingURL=use-lab3d-stage.d.ts.map