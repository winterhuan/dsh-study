/** Shared low-saturation warm toy-block PBR materials, lighting and resource cleanup for study 3D scenes. */
import { AmbientLight, Color, DirectionalLight, HemisphereLight, MeshStandardMaterial, } from 'three';
/** Unified warm toy-block palette shared by the companion rig, diorama bases and collectible items. */
export const SCENE3D_PALETTE = {
    coral: 0xe2795e,
    amber: 0xf4be49,
    mint: 0x9ccfb4,
    sky: 0x8fb8e8,
    lavender: 0xa9a4d4,
    sand: 0xe8cfa5,
    cream: 0xf8f1e3,
    wood: 0xb98a63,
    water: 0x8fcbd6,
    leaf: 0x86b27c,
    stone: 0x9a9aa8,
    starlight: 0xfbe7a4,
    pearl: 0xf6e4dc,
    soil: 0x9a7556,
    deepSea: 0x5f8fa8,
    night: 0x3d4566,
    ink: 0x3f3532,
    blush: 0xec9a88,
    white: 0xffffff,
};
/**
 * Create a warm low-metalness PBR toy material.
 * @param hex - Base color as a 24-bit RGB hex number.
 * @param options - Optional roughness, metalness, transparency, emissive and side overrides.
 * @returns A configured standard material.
 */
export function makeToyMaterial(hex, options) {
    const params = {
        color: new Color(hex),
        roughness: options?.roughness ?? 0.48,
        metalness: options?.metalness ?? 0.06,
    };
    if (options?.transparent !== undefined)
        params.transparent = options.transparent;
    if (options?.opacity !== undefined)
        params.opacity = options.opacity;
    if (options?.emissive !== undefined)
        params.emissive = new Color(options.emissive);
    if (options?.emissiveIntensity !== undefined)
        params.emissiveIntensity = options.emissiveIntensity;
    if (options?.side !== undefined)
        params.side = options.side;
    return new MeshStandardMaterial(params);
}
/**
 * Create a resource collector that tracks geometries and materials for one-shot disposal.
 * @returns A collector with `.geo()`, `.mat()` and `.dispose()` helpers.
 */
export function createResourceCollector() {
    const geometries = [];
    const materials = [];
    return {
        geo(geometry) {
            geometries.push(geometry);
            return geometry;
        },
        mat(material) {
            materials.push(material);
            return material;
        },
        dispose() {
            for (const geometry of geometries)
                geometry.dispose();
            for (const material of materials)
                material.dispose();
            geometries.length = 0;
            materials.length = 0;
        },
    };
}
/**
 * Add the same three-point warm studio lighting used by the companion avatar to a scene.
 * @param scene - Target scene that receives the hemisphere, ambient, key, fill and rim lights.
 */
export function addToyLighting(scene) {
    scene.add(new HemisphereLight(0xfff8f0, 0x8ea2c8, 1.95));
    scene.add(new AmbientLight(0xffffff, 0.77));
    const fill = new DirectionalLight(0xffebe1, 0.82);
    fill.position.set(-1, 1, 4);
    scene.add(fill);
    const keyLight = new DirectionalLight(0xfffaf2, 1.45);
    keyLight.position.set(2.8, 4.2, 3.6);
    scene.add(keyLight);
    const rimLight = new DirectionalLight(0x9bc4ff, 0.85);
    rimLight.position.set(-3.2, 2.2, -2.5);
    scene.add(rimLight);
}
//# sourceMappingURL=materials.js.map