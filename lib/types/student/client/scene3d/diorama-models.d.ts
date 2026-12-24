/** Procedural low-poly 3D growth-diorama bases and twelve collectible models built with Three.js. */
import { Group } from 'three';
import type { RewardTheme } from '../../rewards/schema.ts';
import { type ToyResourceCollector } from './materials.ts';
/** Reward theme that selects a diorama base and its collectible item set. */
export type DioramaTheme = RewardTheme;
/** Identifier for one of the twelve procedural collectible models. */
export type DioramaItemId = 'shell' | 'otter' | 'turtle' | 'whale' | 'sprout' | 'fox' | 'pond' | 'newSprout' | 'planet' | 'rocket' | 'saturn' | 'probe';
/** Position of one editable placement slot on a diorama base. */
export interface DioramaSlotPosition {
    slot: number;
    x: number;
    y: number;
    z: number;
}
/** Animated collectible model rig returned by {@link buildDioramaItem}. */
export interface DioramaItemRig {
    group: Group;
    update(time: number, highlighted: boolean): void;
}
/** Animated remember-starlight decoration returned by {@link buildRememberStarlight}. */
export interface DioramaStarlightRig {
    group: Group;
    update(time: number, reducedMotion: boolean): void;
}
/** Identifier for one of the three mini subject landmarks around the diorama rim. */
export type DioramaLandmarkId = 'math' | 'chinese' | 'english';
/** Animated rig for the three mini subject landmarks. */
export interface DioramaLandmarksRig {
    group: Group;
    update(time: number, reducedMotion: boolean): void;
}
/** Animated rig for the parent-child agreement memorial banner. */
export interface DioramaAgreementRig {
    group: Group;
    update(time: number, reducedMotion: boolean): void;
}
/** Animated rig for the 5-minute micro adventure vehicle assembly stage. */
export interface AdventureVehicleRig {
    group: Group;
    setCompleted(count: number): void;
    update(time: number, reducedMotion: boolean): void;
}
/** Eight evenly spaced placement anchors for each theme, all on the diorama's walkable surface. */
export declare const DIORAMA_SLOTS: Record<DioramaTheme, readonly DioramaSlotPosition[]>;
/** Collectible item ids belonging to each reward theme. */
export declare const DIORAMA_THEME_ITEMS: Record<DioramaTheme, readonly DioramaItemId[]>;
/** Default slot placement list per theme; `null` marks an empty editable slot. */
export declare const DEFAULT_DIORAMA_SLOTS: Record<DioramaTheme, readonly (DioramaItemId | null)[]>;
/**
 * Build the procedural diorama base for a reward theme, including eight hidden slot indicator rings.
 * @param theme - Reward theme selecting the ocean, forest or space base.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns Root group containing the base meshes and hidden slot rings tagged with `dioramaSlot`.
 */
export declare function buildDioramaBase(theme: DioramaTheme, collector: ToyResourceCollector): Group;
/**
 * Build one procedural collectible item rig, tagging every mesh with `userData.dioramaItem`.
 * @param itemId - Which of the twelve collectible models to construct.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns An item rig with its root group and idle animation updater.
 */
export declare function buildDioramaItem(itemId: DioramaItemId, collector: ToyResourceCollector): DioramaItemRig;
/**
 * Build soft starlight points shown when a "remembered the next day" receipt exists.
 * @param theme - Reward theme selecting star positions around the diorama.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns A starlight rig whose updater freezes the points when reduced motion is requested.
 */
export declare function buildRememberStarlight(theme: DioramaTheme, collector: ToyResourceCollector): DioramaStarlightRig;
/**
 * Build the three mini subject landmarks placed around the outer rim of a diorama.
 * Every mesh carries `userData.dioramaLandmark` with `math`, `chinese` or `english` for raycast taps.
 * @param theme - Reward theme selecting the diorama surface height.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns A landmark rig with its root group and calm idle updater.
 */
export declare function buildDioramaLandmarks(theme: DioramaTheme, collector: ToyResourceCollector): DioramaLandmarksRig;
/**
 * Build a miniature memorial flagpole for the optional parent-child agreement.
 * Five progress beads light by `Math.min(5, progress)`, and the flag rises with progress,
 * swaying at the top only when fully accumulated or fulfilled.
 * @param theme - Reward theme selecting the diorama surface height and flag cloth color.
 * @param progress - Accumulated agreement progress from 0 to 5.
 * @param fulfilled - Whether the agreement was confirmed complete with a parent.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns A banner rig tagged with `userData.dioramaAgreement` for raycast taps.
 */
export declare function buildAgreementBanner(theme: DioramaTheme, progress: number, fulfilled: boolean, collector: ToyResourceCollector): DioramaAgreementRig;
/**
 * Build the 3D vehicle assembly stage used by the 5-minute micro adventure.
 * `totalSteps` is clamped to 1..8 pieces; each completed step pops one solid piece in over its translucent ghost.
 * @param theme - Reward theme selecting the submarine, bridge or rocket assembly.
 * @param totalSteps - Number of assembly pieces to create, clamped to 1..8.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns A vehicle rig with `setCompleted` and frame updater hooks.
 */
export declare function buildAdventureVehicle(theme: DioramaTheme, totalSteps: number, collector: ToyResourceCollector): AdventureVehicleRig;
//# sourceMappingURL=diorama-models.d.ts.map