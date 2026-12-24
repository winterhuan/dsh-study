/** Declarative Three.js primitive mesh, material-map and tree-tagging helpers shared by study 3D builders. */
import {
  BoxGeometry, BufferGeometry, CapsuleGeometry, ConeGeometry, CylinderGeometry, DodecahedronGeometry,
  Group, IcosahedronGeometry, Mesh, OctahedronGeometry, SphereGeometry, TorusGeometry,
  type Material, type MeshStandardMaterial, type Object3D,
} from 'three'
import { makeToyMaterial, type ToyMaterialOptions, type ToyResourceCollector } from './materials.ts'

/** 3D coordinate or Euler angle tuple `[x, y, z]`. */
export type Vec3 = readonly [number, number, number]

/** Declarative specification for one material entry passed to {@link makeMats}. */
export type MatSpec =
  | number
  | readonly [hex: number, options: ToyMaterialOptions]
  | readonly [hex: number, roughness: number, metalness?: number, extras?: ToyMaterialOptions]

/** Declarative geometry tuple for the nine Three.js primitives used across study 3D scenes. */
export type PrimitiveGeo =
  | readonly ['sph', ...ConstructorParameters<typeof SphereGeometry>]
  | readonly ['box', ...ConstructorParameters<typeof BoxGeometry>]
  | readonly ['cyl', ...ConstructorParameters<typeof CylinderGeometry>]
  | readonly ['cone', ...ConstructorParameters<typeof ConeGeometry>]
  | readonly ['cap', ...ConstructorParameters<typeof CapsuleGeometry>]
  | readonly ['tor', ...ConstructorParameters<typeof TorusGeometry>]
  | readonly ['dod', ...ConstructorParameters<typeof DodecahedronGeometry>]
  | readonly ['ico', ...ConstructorParameters<typeof IcosahedronGeometry>]
  | readonly ['oct', ...ConstructorParameters<typeof OctahedronGeometry>]

/** Declarative specification for one mesh (or X-mirrored pair) placed by {@link placeParts}. */
export interface PartSpec {
  geo: PrimitiveGeo | BufferGeometry
  mat: Material | number
  pos?: Vec3
  scale?: Vec3 | number
  rot?: Vec3
  mirrorX?: boolean
  name?: string
  userData?: Record<string, unknown>
  renderOrder?: number
  visible?: boolean
  ref?: (mesh: Mesh, dir: -1 | 1) => void
}

/**
 * Create a self-lit {@link MatSpec} tuple whose emissive color matches its base hex color.
 * @param hex - Base and emissive 24-bit RGB hex color.
 * @param emissiveIntensity - Emissive strength multiplier.
 * @param options - Optional extra toy material overrides.
 * @returns A material spec tuple suitable for {@link makeMats}.
 */
export function glowMat(hex: number, emissiveIntensity: number, options?: ToyMaterialOptions): readonly [number, ToyMaterialOptions] {
  return [hex, { emissive: hex, emissiveIntensity, ...options }]
}

/**
 * Build and register a named record of PBR toy materials with a collector.
 * @param c - Resource collector tracking every created material.
 * @param specs - Record mapping local material names to color/option specs.
 * @returns Record with the same keys mapped to configured {@link MeshStandardMaterial} instances.
 */
export function makeMats<const T extends Record<string, MatSpec>>(c: ToyResourceCollector, specs: T): { [K in keyof T]: MeshStandardMaterial } {
  const out = {} as { [K in keyof T]: MeshStandardMaterial }
  for (const key in specs) {
    const spec = specs[key]
    if (spec === undefined) continue
    const mat = typeof spec === 'number'
      ? makeToyMaterial(spec)
      : typeof spec[1] === 'number'
        ? makeToyMaterial(spec[0], { roughness: spec[1], ...(spec[2] !== undefined ? { metalness: spec[2] } : {}), ...spec[3] })
        : makeToyMaterial(spec[0], spec[1])
    out[key] = c.mat(mat)
  }
  return out
}

/**
 * Instantiate and register a Three.js geometry from a {@link PrimitiveGeo} tuple, or return an existing geometry.
 * @param c - Resource collector tracking newly created geometries.
 * @param spec - Primitive tuple or pre-registered geometry.
 * @returns The tracked geometry instance.
 */
export function makeGeo(c: ToyResourceCollector, spec: PrimitiveGeo | BufferGeometry): BufferGeometry {
  if (spec instanceof BufferGeometry) return spec
  switch (spec[0]) {
    case 'sph': { const [, ...a] = spec; return c.geo(new SphereGeometry(...a)) }
    case 'box': { const [, ...a] = spec; return c.geo(new BoxGeometry(...a)) }
    case 'cyl': { const [, ...a] = spec; return c.geo(new CylinderGeometry(...a)) }
    case 'cone': { const [, ...a] = spec; return c.geo(new ConeGeometry(...a)) }
    case 'cap': { const [, ...a] = spec; return c.geo(new CapsuleGeometry(...a)) }
    case 'tor': { const [, ...a] = spec; return c.geo(new TorusGeometry(...a)) }
    case 'dod': { const [, ...a] = spec; return c.geo(new DodecahedronGeometry(...a)) }
    case 'ico': { const [, ...a] = spec; return c.geo(new IcosahedronGeometry(...a)) }
    case 'oct': { const [, ...a] = spec; return c.geo(new OctahedronGeometry(...a)) }
  }
}

/**
 * Place one or more declarative Three.js primitive meshes onto a parent object.
 * @param parent - Parent group or scene receiving the created meshes.
 * @param c - Resource collector tracking created geometries and materials.
 * @param parts - Declarative part specifications to instantiate and attach.
 * @returns Created meshes in spec order (`-1` then `+1` for `mirrorX` entries).
 */
export function placeParts(parent: Object3D, c: ToyResourceCollector, parts: readonly PartSpec[]): Mesh[] {
  const created: Mesh[] = []
  for (const part of parts) {
    const geometry = makeGeo(c, part.geo)
    const material = typeof part.mat === 'number' ? c.mat(makeToyMaterial(part.mat)) : part.mat
    for (const dir of (part.mirrorX ? [-1, 1] : [1]) as readonly (-1 | 1)[]) {
      const mesh = new Mesh(geometry, material)
      if (part.pos) mesh.position.set(dir * part.pos[0], part.pos[1], part.pos[2])
      if (part.rot) mesh.rotation.set(part.rot[0], dir * part.rot[1], dir * part.rot[2])
      if (part.scale !== undefined) {
        if (typeof part.scale === 'number') mesh.scale.setScalar(part.scale)
        else mesh.scale.set(part.scale[0], part.scale[1], part.scale[2])
      }
      if (part.name !== undefined) mesh.name = part.name
      if (part.userData) mesh.userData = { ...mesh.userData, ...part.userData }
      if (part.renderOrder !== undefined) mesh.renderOrder = part.renderOrder
      if (part.visible !== undefined) mesh.visible = part.visible
      parent.add(mesh)
      part.ref?.(mesh, dir)
      created.push(mesh)
    }
  }
  return created
}

/**
 * Create and attach a child group with optional position, rotation and name.
 * @param parent - Parent object receiving the new group.
 * @param pos - Optional local `[x, y, z]` position.
 * @param rot - Optional local `[rx, ry, rz]` Euler rotation.
 * @param name - Optional Three.js object name.
 * @returns The attached child group.
 */
export function makeGroup(parent: Object3D, pos?: Vec3, rot?: Vec3, name?: string): Group {
  const group = new Group()
  if (pos) group.position.set(pos[0], pos[1], pos[2])
  if (rot) group.rotation.set(rot[0], rot[1], rot[2])
  if (name !== undefined) group.name = name
  parent.add(group)
  return group
}

/**
 * Merge metadata fields onto a root object and every descendant mesh for raycast hit lookup.
 * @param root - Root object to tag.
 * @param data - Key-value pairs merged onto `root.userData` and each descendant mesh's `userData`.
 */
export function tagTree(root: Object3D, data: Record<string, unknown>): void {
  root.userData = { ...root.userData, ...data }
  root.traverse(object => { if (object instanceof Mesh) object.userData = { ...object.userData, ...data } })
}
