/** Shared low-saturation warm toy-block PBR materials, lighting and resource cleanup for study 3D scenes. */
import { MeshStandardMaterial, type BufferGeometry, type Material, type Scene, type Side } from 'three';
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
    /** Surface roughness in [0, 1]; defaults to 0.48 for a soft toy finish. */
    roughness?: number;
    /** Metalness in [0, 1]; defaults to 0.06 so blocks stay matte and warm. */
    metalness?: number;
    /** Whether the material blends with what is behind it. */
    transparent?: boolean;
    /** Opacity in [0, 1] when transparency matters. */
    opacity?: number;
    /** Emissive tint as a 24-bit RGB hex number. */
    emissive?: number;
    /** Emissive strength multiplier. */
    emissiveIntensity?: number;
    /** Which faces to render, for double-sided shells or decals. */
    side?: Side;
}
/** Collector that owns every geometry and material created for one 3D scene and frees them together. */
export interface ToyResourceCollector {
    /**
     * Register a geometry for later disposal and return it unchanged.
     * @param geometry - Geometry to track.
     * @returns The same geometry instance.
     */
    geo<T extends BufferGeometry>(geometry: T): T;
    /**
     * Register a material for later disposal and return it unchanged.
     * @param material - Material to track.
     * @returns The same material instance.
     */
    mat<T extends Material>(material: T): T;
    /** Dispose every tracked geometry and material; safe to call more than once. */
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
 * Create a resource collector that tracks geometries and materials for one-shot disposal.
 * @returns A collector with `.geo()`, `.mat()` and `.dispose()` helpers.
 */
export declare function createResourceCollector(): ToyResourceCollector;
/**
 * Add the same three-point warm studio lighting used by the companion avatar to a scene.
 * @param scene - Target scene that receives the hemisphere, ambient, key, fill and rim lights.
 */
export declare function addToyLighting(scene: Scene): void;
//# sourceMappingURL=materials.d.ts.map