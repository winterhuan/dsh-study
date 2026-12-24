/** Shared low-saturation warm toy-block PBR materials, lighting and resource cleanup for study 3D scenes. */
import { MeshStandardMaterial, type BufferGeometry, type Material, type Scene, type Side, type Texture } from 'three';
/** Unified warm toy-block palette shared by the companion rig, diorama bases and collectible items. */
export declare const SCENE3D_PALETTE: {
    readonly coral: 14842206;
    readonly amber: 16039497;
    readonly mint: 10276788;
    readonly sky: 9418984;
    readonly lavender: 11117780;
    readonly sand: 15257509;
    readonly cream: 16314851;
    readonly wood: 12159587;
    readonly water: 9423830;
    readonly leaf: 8827516;
    readonly stone: 10132136;
    readonly starlight: 16508836;
    readonly pearl: 16180444;
    readonly soil: 10122582;
    readonly deepSea: 6262696;
    readonly night: 4015462;
    readonly ink: 4142386;
    readonly blush: 15506056;
    readonly white: 16777215;
};
/** Optional overrides accepted by {@link makeToyMaterial}. */
export interface ToyMaterialOptions {
    roughness?: number;
    metalness?: number;
    transparent?: boolean;
    opacity?: number;
    emissive?: number;
    emissiveIntensity?: number;
    side?: Side;
}
/** Collector that owns every geometry, material and texture created for one 3D scene and frees them together. */
export interface ToyResourceCollector {
    geo<T extends BufferGeometry>(geometry: T): T;
    mat<T extends Material>(material: T): T;
    tex<T extends Texture>(texture: T): T;
    dispose(): void;
}
/**
 * Create a warm low-metalness PBR toy material.
 * @param hex - Base color as a 24-bit RGB hex number.
 * @param options - Optional roughness, metalness, transparency, emissive and side overrides.
 * @returns A configured standard material.
 */
export declare function makeToyMaterial(hex: number, options?: ToyMaterialOptions): MeshStandardMaterial;
/**
 * Create a resource collector that tracks geometries, materials and textures for one-shot disposal.
 * @returns A collector with `.geo()`, `.mat()`, `.tex()` and `.dispose()` helpers.
 */
export declare function createResourceCollector(): ToyResourceCollector;
/**
 * Add the same three-point warm studio lighting used by the companion avatar to a scene.
 * @param scene - Target scene that receives the hemisphere, ambient, key, fill and rim lights.
 */
export declare function addToyLighting(scene: Scene): void;
//# sourceMappingURL=materials.d.ts.map