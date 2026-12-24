/** Shared low-saturation warm toy-block PBR materials, lighting and resource cleanup for study 3D scenes. */
import {
  AmbientLight, Color, DirectionalLight, HemisphereLight, MeshStandardMaterial,
  type BufferGeometry, type Material, type Scene, type Side, type Texture,
} from 'three'

/** Unified warm toy-block palette shared by the companion rig, diorama bases and collectible items. */
export const SCENE3D_PALETTE = {
  coral: 0xe2795e, amber: 0xf4be49, mint: 0x9ccfb4, sky: 0x8fb8e8, lavender: 0xa9a4d4,
  sand: 0xe8cfa5, cream: 0xf8f1e3, wood: 0xb98a63, water: 0x8fcbd6, leaf: 0x86b27c,
  stone: 0x9a9aa8, starlight: 0xfbe7a4, pearl: 0xf6e4dc, soil: 0x9a7556, deepSea: 0x5f8fa8,
  night: 0x3d4566, ink: 0x3f3532, blush: 0xec9a88, white: 0xffffff,
} as const

/** Optional overrides accepted by {@link makeToyMaterial}. */
export interface ToyMaterialOptions {
  roughness?: number
  metalness?: number
  transparent?: boolean
  opacity?: number
  emissive?: number
  emissiveIntensity?: number
  side?: Side
}

/** Collector that owns every geometry, material and texture created for one 3D scene and frees them together. */
export interface ToyResourceCollector {
  geo<T extends BufferGeometry>(geometry: T): T
  mat<T extends Material>(material: T): T
  tex<T extends Texture>(texture: T): T
  dispose(): void
}

/**
 * Create a warm low-metalness PBR toy material.
 * @param hex - Base color as a 24-bit RGB hex number.
 * @param options - Optional roughness, metalness, transparency, emissive and side overrides.
 * @returns A configured standard material.
 */
export function makeToyMaterial(hex: number, options?: ToyMaterialOptions): MeshStandardMaterial {
  const { roughness = 0.48, metalness = 0.06, emissive, ...rest } = options ?? {}
  return new MeshStandardMaterial({
    ...rest,
    color: new Color(hex),
    roughness,
    metalness,
    ...(emissive !== undefined ? { emissive: new Color(emissive) } : {}),
  })
}

/**
 * Create a resource collector that tracks geometries, materials and textures for one-shot disposal.
 * @returns A collector with `.geo()`, `.mat()`, `.tex()` and `.dispose()` helpers.
 */
export function createResourceCollector(): ToyResourceCollector {
  const items: { dispose(): void }[] = []
  const track = <T extends { dispose(): void }>(resource: T): T => { items.push(resource); return resource }
  return {
    geo: track,
    mat: track,
    tex: track,
    dispose(): void { for (const item of items) item.dispose(); items.length = 0 },
  }
}

const STUDIO_LIGHTS: readonly (readonly [number, number, number, number, number])[] = [
  [0xffebe1, 0.82, -1, 1, 4],
  [0xfffaf2, 1.45, 2.8, 4.2, 3.6],
  [0x9bc4ff, 0.85, -3.2, 2.2, -2.5],
]

/**
 * Add the same three-point warm studio lighting used by the companion avatar to a scene.
 * @param scene - Target scene that receives the hemisphere, ambient, key, fill and rim lights.
 */
export function addToyLighting(scene: Scene): void {
  scene.add(new HemisphereLight(0xfff8f0, 0x8ea2c8, 1.95), new AmbientLight(0xffffff, 0.77))
  for (const [color, intensity, x, y, z] of STUDIO_LIGHTS) {
    const light = new DirectionalLight(color, intensity)
    light.position.set(x, y, z)
    scene.add(light)
  }
}
