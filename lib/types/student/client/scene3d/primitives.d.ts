/** Declarative Three.js primitive mesh, material-map and tree-tagging helpers shared by study 3D builders. */
import { BoxGeometry, BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry, Group, IcosahedronGeometry, Mesh, OctahedronGeometry, SphereGeometry, TorusGeometry, type Material, type MeshStandardMaterial, type Object3D } from 'three';
import { type ToyMaterialOptions, type ToyResourceCollector } from './materials.ts';
/** 3D coordinate or Euler angle tuple `[x, y, z]`. */
export type Vec3 = readonly [number, number, number];
/** Declarative specification for one material entry passed to {@link makeMats}. */
export type MatSpec = number | readonly [hex: number, options: ToyMaterialOptions] | readonly [hex: number, roughness: number, metalness?: number, extras?: ToyMaterialOptions];
/** Declarative geometry tuple for the nine Three.js primitives used across study 3D scenes. */
export type PrimitiveGeo = readonly ['sph', ...ConstructorParameters<typeof SphereGeometry>] | readonly ['box', ...ConstructorParameters<typeof BoxGeometry>] | readonly ['cyl', ...ConstructorParameters<typeof CylinderGeometry>] | readonly ['cone', ...ConstructorParameters<typeof ConeGeometry>] | readonly ['cap', ...ConstructorParameters<typeof CapsuleGeometry>] | readonly ['tor', ...ConstructorParameters<typeof TorusGeometry>] | readonly ['dod', ...ConstructorParameters<typeof DodecahedronGeometry>] | readonly ['ico', ...ConstructorParameters<typeof IcosahedronGeometry>] | readonly ['oct', ...ConstructorParameters<typeof OctahedronGeometry>];
/** Declarative specification for one mesh (or X-mirrored pair) placed by {@link placeParts}. */
export interface PartSpec {
    geo: PrimitiveGeo | BufferGeometry;
    mat: Material | number;
    pos?: Vec3;
    scale?: Vec3 | number;
    rot?: Vec3;
    mirrorX?: boolean;
    name?: string;
    userData?: Record<string, unknown>;
    renderOrder?: number;
    visible?: boolean;
    ref?: (mesh: Mesh, dir: -1 | 1) => void;
}
/**
 * Create a self-lit {@link MatSpec} tuple whose emissive color matches its base hex color.
 * @param hex - Base and emissive 24-bit RGB hex color.
 * @param emissiveIntensity - Emissive strength multiplier.
 * @param options - Optional extra toy material overrides.
 * @returns A material spec tuple suitable for {@link makeMats}.
 */
export declare function glowMat(hex: number, emissiveIntensity: number, options?: ToyMaterialOptions): readonly [number, ToyMaterialOptions];
/**
 * Build and register a named record of PBR toy materials with a collector.
 * @param c - Resource collector tracking every created material.
 * @param specs - Record mapping local material names to color/option specs.
 * @returns Record with the same keys mapped to configured {@link MeshStandardMaterial} instances.
 */
export declare function makeMats<const T extends Record<string, MatSpec>>(c: ToyResourceCollector, specs: T): {
    [K in keyof T]: MeshStandardMaterial;
};
/**
 * Instantiate and register a Three.js geometry from a {@link PrimitiveGeo} tuple, or return an existing geometry.
 * @param c - Resource collector tracking newly created geometries.
 * @param spec - Primitive tuple or pre-registered geometry.
 * @returns The tracked geometry instance.
 */
export declare function makeGeo(c: ToyResourceCollector, spec: PrimitiveGeo | BufferGeometry): BufferGeometry;
/**
 * Place one or more declarative Three.js primitive meshes onto a parent object.
 * @param parent - Parent group or scene receiving the created meshes.
 * @param c - Resource collector tracking created geometries and materials.
 * @param parts - Declarative part specifications to instantiate and attach.
 * @returns Created meshes in spec order (`-1` then `+1` for `mirrorX` entries).
 */
export declare function placeParts(parent: Object3D, c: ToyResourceCollector, parts: readonly PartSpec[]): Mesh[];
/**
 * Create and attach a child group with optional position, rotation and name.
 * @param parent - Parent object receiving the new group.
 * @param pos - Optional local `[x, y, z]` position.
 * @param rot - Optional local `[rx, ry, rz]` Euler rotation.
 * @param name - Optional Three.js object name.
 * @returns The attached child group.
 */
export declare function makeGroup(parent: Object3D, pos?: Vec3, rot?: Vec3, name?: string): Group;
/**
 * Merge metadata fields onto a root object and every descendant mesh for raycast hit lookup.
 * @param root - Root object to tag.
 * @param data - Key-value pairs merged onto `root.userData` and each descendant mesh's `userData`.
 */
export declare function tagTree(root: Object3D, data: Record<string, unknown>): void;
//# sourceMappingURL=primitives.d.ts.map