/** Procedural stylized 3D companion rigs (toy/figurine aesthetic) built with Three.js. */
import { Group, PerspectiveCamera, Scene } from 'three';
import type { CompanionCharacter, CompanionMood } from './avatar-renderer.ts';
import { type ToyResourceCollector } from '../scene3d/materials.ts';
/** Live animation inputs fed into a 3D companion rig each frame. */
export interface RigState {
    mood: CompanionMood;
    mouthOpen: number;
    speaking: boolean;
    pointerX: number;
    pointerY: number;
    reducedMotion: boolean;
}
/** Handle owning a standalone 3D companion scene, camera, updater and disposer. */
export interface CompanionRigHandle {
    scene: Scene;
    camera: PerspectiveCamera;
    update(timeSeconds: number, dt: number, state: RigState): void;
    dispose(): void;
}
/**
 * Build a complete Three.js scene and animated 3D figurine for one companion persona.
 * @param character - Selected companion persona.
 * @returns Scene, camera, per-frame updater and resource disposer.
 */
export declare function createCompanionRig(character: CompanionCharacter): CompanionRigHandle;
/** Compact animation state accepted by a diorama-embedded companion character. */
export interface CompanionCharacterState {
    mood?: CompanionMood | undefined;
    celebrating?: boolean | undefined;
    reducedMotion?: boolean | undefined;
}
/** Handle for a companion character group embedded in another 3D scene. */
export interface CompanionCharacterGroupHandle {
    group: Group;
    update(timeSeconds: number, dt: number, state?: CompanionCharacterState): void;
}
/**
 * Build a companion figurine group for embedding in the reward diorama.
 * @param character - Selected companion persona to construct.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns A root group positioned with its feet at the origin and an idle/celebration updater.
 */
export declare function createCompanionCharacterGroup(character: CompanionCharacter, collector: ToyResourceCollector): CompanionCharacterGroupHandle;
//# sourceMappingURL=avatar-3d-rig.d.ts.map