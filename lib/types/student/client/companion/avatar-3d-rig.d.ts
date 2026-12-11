/** Procedural stylized 3D companion rigs (toy/figurine aesthetic) built with Three.js. */
import { PerspectiveCamera, Scene } from 'three';
import type { CompanionCharacter, CompanionMood } from './avatar-renderer.ts';
export interface RigState {
    mood: CompanionMood;
    mouthOpen: number;
    speaking: boolean;
    pointerX: number;
    pointerY: number;
    reducedMotion: boolean;
}
export interface CompanionRigHandle {
    scene: Scene;
    camera: PerspectiveCamera;
    update(timeSeconds: number, dt: number, state: RigState): void;
    dispose(): void;
}
/** Build a complete Three.js scene and animated 3D figurine for one companion persona.
 * @param character - Selected companion persona.
 * @returns Scene, camera, per-frame updater and resource disposer.
 */
export declare function createCompanionRig(character: CompanionCharacter): CompanionRigHandle;
//# sourceMappingURL=avatar-3d-rig.d.ts.map