/** Procedural low-poly 3D growth-diorama bases and twelve collectible models built with Three.js. */
import {
  BoxGeometry,
  CapsuleGeometry,
  ConeGeometry,
  CylinderGeometry,
  DodecahedronGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  OctahedronGeometry,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
  type Material,
  type Object3D,
} from 'three'
import type { RewardTheme } from '../../rewards/schema.ts'
import { SCENE3D_PALETTE, makeToyMaterial, type ToyResourceCollector } from './materials.ts'

/** Reward theme that selects a diorama base and its collectible item set. */
export type DioramaTheme = RewardTheme

/** Identifier for one of the twelve procedural collectible models. */
export type DioramaItemId =
  | 'shell'
  | 'otter'
  | 'turtle'
  | 'whale'
  | 'sprout'
  | 'fox'
  | 'pond'
  | 'newSprout'
  | 'planet'
  | 'rocket'
  | 'saturn'
  | 'probe'

/** Position of one editable placement slot on a diorama base. */
export interface DioramaSlotPosition {
  /** Zero-based slot index within the theme, from 0 to 7. */
  slot: number
  /** World X coordinate. */
  x: number
  /** World Y coordinate where an item's origin rests. */
  y: number
  /** World Z coordinate. */
  z: number
}

/** Animated collectible model rig returned by {@link buildDioramaItem}. */
export interface DioramaItemRig {
  /** Root group to place at a slot; the caller owns its world position. */
  group: Group
  /**
   * Advance the item's gentle idle animation.
   * @param time - Elapsed seconds used to drive periodic motion.
   * @param highlighted - True when the item is selected or hovered for extra emphasis.
   */
  update(time: number, highlighted: boolean): void
}

/** Animated remember-starlight decoration returned by {@link buildRememberStarlight}. */
export interface DioramaStarlightRig {
  /** Root group containing the soft starlight points. */
  group: Group
  /**
   * Advance or freeze the starlight twinkle.
   * @param time - Elapsed seconds used to drive periodic motion.
   * @param reducedMotion - When true, freeze the stars in a calm resting pose.
   */
  update(time: number, reducedMotion: boolean): void
}

const SLOT_COUNT = 8
const SLOT_RADIUS = 1.24

function round3(value: number): number {
  return Math.round(value * 1000) / 1000
}

function createRingSlots(y: number): readonly DioramaSlotPosition[] {
  const slots: DioramaSlotPosition[] = []
  for (let slot = 0; slot < SLOT_COUNT; slot += 1) {
    const angle = (slot / SLOT_COUNT) * Math.PI * 2
    slots.push({
      slot,
      x: round3(Math.cos(angle) * SLOT_RADIUS),
      y,
      z: round3(Math.sin(angle) * SLOT_RADIUS),
    })
  }
  return slots
}

/** Eight evenly spaced placement anchors for each theme, all on the diorama's walkable surface. */
export const DIORAMA_SLOTS: Record<DioramaTheme, readonly DioramaSlotPosition[]> = {
  ocean: createRingSlots(0.13),
  forest: createRingSlots(0.17),
  space: createRingSlots(0.14),
}

/** Collectible item ids belonging to each reward theme. */
export const DIORAMA_THEME_ITEMS: Record<DioramaTheme, readonly DioramaItemId[]> = {
  ocean: ['shell', 'otter', 'turtle', 'whale'],
  forest: ['sprout', 'fox', 'pond', 'newSprout'],
  space: ['planet', 'rocket', 'saturn', 'probe'],
}

/** Default slot placement list per theme; `null` marks an empty editable slot. */
export const DEFAULT_DIORAMA_SLOTS: Record<DioramaTheme, readonly (DioramaItemId | null)[]> = {
  ocean: ['otter', null, 'shell', null, 'turtle', null, 'whale', null],
  forest: ['fox', null, 'sprout', null, 'pond', null, 'newSprout', null],
  space: ['rocket', null, 'planet', null, 'saturn', null, 'probe', null],
}

function add(parent: Object3D, geometry: BufferGeometry, material: Material, x = 0, y = 0, z = 0): Mesh {
  const mesh = new Mesh(geometry, material)
  mesh.position.set(x, y, z)
  parent.add(mesh)
  return mesh
}

function addSlotRings(group: Group, theme: DioramaTheme, collector: ToyResourceCollector): void {
  const ringGeometry = collector.geo(new TorusGeometry(0.17, 0.022, 8, 24))
  const ringMaterial = collector.mat(makeToyMaterial(SCENE3D_PALETTE.starlight, {
    transparent: true,
    opacity: 0.85,
    emissive: SCENE3D_PALETTE.starlight,
    emissiveIntensity: 0.5,
  }))
  for (const slot of DIORAMA_SLOTS[theme]) {
    const ring = new Mesh(ringGeometry, ringMaterial)
    ring.rotation.x = Math.PI / 2
    ring.position.set(slot.x, slot.y + 0.005, slot.z)
    ring.visible = false
    ring.name = `diorama-slot-${slot.slot}`
    ring.userData = { ...ring.userData, dioramaSlot: slot.slot }
    group.add(ring)
  }
}

function buildOceanBase(group: Group, c: ToyResourceCollector): void {
  const sand = c.mat(makeToyMaterial(SCENE3D_PALETTE.sand, { roughness: 0.72, metalness: 0.02 }))
  const wetSand = c.mat(makeToyMaterial(0xd8ba8c, { roughness: 0.68, metalness: 0.02 }))
  const water = c.mat(makeToyMaterial(SCENE3D_PALETTE.water, {
    roughness: 0.18,
    metalness: 0.02,
    transparent: true,
    opacity: 0.42,
    emissive: SCENE3D_PALETTE.water,
    emissiveIntensity: 0.08,
  }))
  const foam = c.mat(makeToyMaterial(SCENE3D_PALETTE.cream, { roughness: 0.4, transparent: true, opacity: 0.7 }))
  const coral = c.mat(makeToyMaterial(SCENE3D_PALETTE.coral, { roughness: 0.5 }))
  const pearl = c.mat(makeToyMaterial(SCENE3D_PALETTE.pearl, { roughness: 0.42 }))
  const stone = c.mat(makeToyMaterial(SCENE3D_PALETTE.stone, { roughness: 0.6 }))
  const leaf = c.mat(makeToyMaterial(SCENE3D_PALETTE.leaf, { roughness: 0.55 }))

  // Warm sand shoal with a slightly raised dry center.
  add(group, c.geo(new CylinderGeometry(1.8, 2.02, 0.2, 28)), sand, 0, -0.1, 0)
  const mound = add(group, c.geo(new SphereGeometry(1.62, 22, 14)), wetSand, 0, 0.0, 0)
  mound.scale.set(1, 0.12, 1)

  // Shallow translucent water sheet above the sand.
  add(group, c.geo(new CylinderGeometry(1.66, 1.66, 0.06, 32)), water, 0, 0.1, 0)
  const rippleA = add(group, c.geo(new TorusGeometry(0.82, 0.012, 6, 28)), foam, 0, 0.135, 0)
  rippleA.rotation.x = Math.PI / 2
  const rippleB = add(group, c.geo(new TorusGeometry(1.28, 0.01, 6, 32)), foam, 0, 0.135, 0)
  rippleB.rotation.x = Math.PI / 2
  rippleB.scale.set(1, 0.82, 1)

  // Small coral stones and seaweed tufts around the outer rim.
  const coralPositions: readonly (readonly [number, number, number, number])[] = [
    [1.58, 0.1, 0.32, 0.16],
    [-1.52, 0.1, 0.52, 0.13],
    [0.42, 0.1, -1.62, 0.14],
    [-0.68, 0.1, -1.52, 0.11],
  ]
  for (const [x, y, z, radius] of coralPositions) {
    const rock = add(group, c.geo(new SphereGeometry(radius, 12, 10)), coral, x, y + radius * 0.5, z)
    rock.scale.set(1.15, 0.85, 1)
  }
  add(group, c.geo(new SphereGeometry(0.1, 10, 8)), stone, 1.46, 0.12, -0.52)
  add(group, c.geo(new SphereGeometry(0.085, 10, 8)), pearl, -1.46, 0.12, -0.62)
  for (const [x, z] of [[1.35, 0.9], [-1.25, 1.0], [-1.15, -1.15]] as const) {
    const blade = add(group, c.geo(new ConeGeometry(0.055, 0.3, 8)), leaf, x, 0.2, z)
    blade.rotation.z = x > 0 ? 0.18 : -0.18
  }
}

function buildForestBase(group: Group, c: ToyResourceCollector): void {
  const soil = c.mat(makeToyMaterial(SCENE3D_PALETTE.soil, { roughness: 0.74, metalness: 0.02 }))
  const wood = c.mat(makeToyMaterial(SCENE3D_PALETTE.wood, { roughness: 0.66, metalness: 0.02 }))
  const grass = c.mat(makeToyMaterial(SCENE3D_PALETTE.leaf, { roughness: 0.66, metalness: 0.02 }))
  const grassLight = c.mat(makeToyMaterial(SCENE3D_PALETTE.mint, { roughness: 0.62, metalness: 0.02 }))
  const water = c.mat(makeToyMaterial(SCENE3D_PALETTE.water, {
    roughness: 0.16,
    metalness: 0.02,
    transparent: true,
    opacity: 0.78,
    emissive: SCENE3D_PALETTE.water,
    emissiveIntensity: 0.08,
  }))
  const stone = c.mat(makeToyMaterial(SCENE3D_PALETTE.stone, { roughness: 0.58 }))

  // Floating grassy dirt island with a tapered underside.
  add(group, c.geo(new CylinderGeometry(1.8, 1.32, 0.4, 24)), soil, 0, -0.24, 0)
  const underside = add(group, c.geo(new ConeGeometry(1.3, 0.52, 20)), wood, 0, -0.68, 0)
  underside.rotation.x = Math.PI
  add(group, c.geo(new CylinderGeometry(1.8, 1.78, 0.16, 26)), grass, 0, 0.03, 0)
  add(group, c.geo(new CylinderGeometry(1.68, 1.68, 0.03, 26)), grassLight, 0, 0.12, 0)

  // Winding shallow stream crossing the lawn.
  const streamGeo = c.geo(new SphereGeometry(0.3, 14, 10))
  const streamPoints: readonly (readonly [number, number, number, number])[] = [
    [-1.38, 0.15, 0.18, 1.35],
    [-0.7, 0.15, -0.12, 1.3],
    [0.02, 0.15, 0.14, 1.25],
    [0.72, 0.15, -0.1, 1.3],
    [1.4, 0.15, 0.24, 1.35],
  ]
  for (const [x, y, z, lengthScale] of streamPoints) {
    const ripple = add(group, streamGeo, water, x, y, z)
    ripple.scale.set(0.85, 0.07, lengthScale)
    ripple.rotation.y = x < -0.3 ? 0.4 : x > 0.3 ? -0.4 : 0
  }

  // Mini pebbles hugging the stream banks.
  const pebblePositions: readonly (readonly [number, number, number, number])[] = [
    [-1.05, 0.17, 0.58, 0.07],
    [-0.42, 0.17, -0.58, 0.055],
    [0.34, 0.17, 0.62, 0.065],
    [1.02, 0.17, -0.56, 0.06],
    [1.52, 0.17, 0.72, 0.05],
  ]
  for (const [x, y, z, radius] of pebblePositions) {
    const pebble = add(group, c.geo(new SphereGeometry(radius, 10, 8)), stone, x, y, z)
    pebble.scale.set(1.15, 0.7, 0.95)
  }

  // Little round bushes near the rim.
  for (const [x, z, scale] of [[-1.56, -0.5, 0.16], [1.56, -0.62, 0.14], [0.1, -1.6, 0.12]] as const) {
    const bush = add(group, c.geo(new SphereGeometry(scale, 12, 10)), grassLight, x, 0.16 + scale * 0.55, z)
    bush.scale.set(1.2, 0.85, 1.1)
  }
}

function buildSpaceBase(group: Group, c: ToyResourceCollector): void {
  const asteroid = c.mat(makeToyMaterial(SCENE3D_PALETTE.stone, { roughness: 0.62, metalness: 0.04 }))
  const asteroidLight = c.mat(makeToyMaterial(SCENE3D_PALETTE.lavender, { roughness: 0.58, metalness: 0.04 }))
  const crater = c.mat(makeToyMaterial(SCENE3D_PALETTE.night, { roughness: 0.7, metalness: 0.02 }))
  const dust = c.mat(makeToyMaterial(SCENE3D_PALETTE.starlight, {
    roughness: 0.4,
    metalness: 0.08,
    emissive: SCENE3D_PALETTE.starlight,
    emissiveIntensity: 0.25,
  }))

  // Flattened asteroid with a cratered top surface.
  const rock = add(group, c.geo(new DodecahedronGeometry(1.86, 0)), asteroid, 0, -0.2, 0)
  rock.scale.set(1, 0.18, 1)
  const topPatch = add(group, c.geo(new IcosahedronGeometry(1.5, 1)), asteroidLight, 0, -0.08, 0)
  topPatch.scale.set(1, 0.1, 1)

  const craterPositions: readonly (readonly [number, number, number, number])[] = [
    [0.52, 0.09, 0.44, 0.26],
    [-0.66, 0.09, -0.32, 0.2],
    [0.18, 0.09, -0.78, 0.18],
    [-0.5, 0.09, 0.62, 0.16],
  ]
  for (const [x, y, z, radius] of craterPositions) {
    const bowl = add(group, c.geo(new SphereGeometry(radius, 14, 10)), crater, x, y, z)
    bowl.scale.set(1.1, 0.06, 1.1)
  }

  // Miniature stardust rocks orbiting just outside the asteroid rim.
  const orbitRocks: readonly (readonly [number, number, number, number])[] = [
    [2.02, 0.42, 0.34, 0.12],
    [-1.78, 0.62, 1.04, 0.1],
    [-1.94, 0.34, -0.88, 0.14],
    [1.18, 0.74, -1.68, 0.09],
    [1.58, 0.28, 1.42, 0.08],
  ]
  for (const [x, y, z, radius] of orbitRocks) {
    const chunk = add(group, c.geo(new IcosahedronGeometry(radius, 0)), radius > 0.1 ? asteroid : asteroidLight, x, y, z)
    chunk.rotation.set(x, y, z)
  }
  for (const [x, y, z] of [[2.24, 0.76, -0.46], [-1.28, 0.9, -1.5], [-2.18, 0.56, 0.28]] as const) {
    add(group, c.geo(new OctahedronGeometry(0.045, 0)), dust, x, y, z)
  }
}

/**
 * Build the procedural diorama base for a reward theme, including eight hidden slot indicator rings.
 * @param theme - Reward theme selecting the ocean, forest or space base.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns Root group containing the base meshes and hidden slot rings tagged with `dioramaSlot`.
 */
export function buildDioramaBase(theme: DioramaTheme, collector: ToyResourceCollector): Group {
  const group = new Group()
  group.name = `diorama-base-${theme}`
  if (theme === 'ocean') buildOceanBase(group, collector)
  else if (theme === 'forest') buildForestBase(group, collector)
  else buildSpaceBase(group, collector)
  addSlotRings(group, theme, collector)
  return group
}

function createItemRig(
  itemId: DioramaItemId,
  collector: ToyResourceCollector,
  build: (content: Group, c: ToyResourceCollector) => (time: number, highlighted: boolean) => void,
): DioramaItemRig {
  const group = new Group()
  group.name = `diorama-item-${itemId}`
  const content = new Group()
  group.add(content)
  const update = build(content, collector)
  group.traverse((object) => {
    if (object instanceof Mesh) object.userData = { ...object.userData, dioramaItem: itemId }
  })
  group.userData = { ...group.userData, dioramaItem: itemId }
  return { group, update }
}

function buildShell(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const pearl = c.mat(makeToyMaterial(SCENE3D_PALETTE.pearl, {
    roughness: 0.3,
    metalness: 0.12,
    emissive: SCENE3D_PALETTE.pearl,
    emissiveIntensity: 0.12,
  }))
  const coral = c.mat(makeToyMaterial(SCENE3D_PALETTE.coral, { roughness: 0.42 }))
  const cream = c.mat(makeToyMaterial(SCENE3D_PALETTE.cream, { roughness: 0.45 }))

  const hinge = add(content, c.geo(new SphereGeometry(0.11, 14, 12)), coral, 0, 0.1, -0.16)
  hinge.scale.set(1.3, 0.75, 0.9)
  const ribGeometry = c.geo(new SphereGeometry(0.1, 12, 10))
  for (let index = 0; index < 5; index += 1) {
    const t = (index - 2) / 2
    const angle = t * 0.72
    const rib = new Mesh(ribGeometry, index % 2 === 0 ? pearl : cream)
    rib.position.set(Math.sin(angle) * 0.26, 0.11 + Math.cos(angle) * 0.02, -0.06 + Math.cos(angle) * 0.26)
    rib.rotation.set(-0.12, -angle, 0)
    rib.scale.set(0.72, 0.34, 1.9)
    content.add(rib)
  }
  const pearlBall = add(content, c.geo(new SphereGeometry(0.06, 12, 10)), pearl, 0, 0.17, -0.1)

  return (time, highlighted) => {
    content.rotation.y = Math.sin(time * 0.8) * 0.12
    content.position.y = Math.sin(time * 1.8) * 0.012
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
    pearlBall.position.y = 0.17 + Math.sin(time * 2) * 0.015
  }
}

function buildOtter(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const fur = c.mat(makeToyMaterial(0xb57f54, { roughness: 0.58, metalness: 0.02 }))
  const darkFur = c.mat(makeToyMaterial(0x8e5f3d, { roughness: 0.6, metalness: 0.02 }))
  const cream = c.mat(makeToyMaterial(SCENE3D_PALETTE.cream, { roughness: 0.55 }))
  const stoneMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.stone, { roughness: 0.55, metalness: 0.05 }))
  const ink = c.mat(makeToyMaterial(SCENE3D_PALETTE.ink, { roughness: 0.25, metalness: 0.1 }))

  const body = add(content, c.geo(new CapsuleGeometry(0.19, 0.16, 10, 18)), fur, 0, 0.3, 0)
  body.scale.set(1, 1, 0.92)
  const belly = add(content, c.geo(new SphereGeometry(0.17, 16, 14)), cream, 0, 0.3, 0.09)
  belly.scale.set(0.95, 1.1, 0.62)
  const head = add(content, c.geo(new SphereGeometry(0.17, 18, 16)), fur, 0, 0.55, 0.02)
  head.scale.set(1.08, 0.96, 0.98)
  const muzzle = add(content, c.geo(new SphereGeometry(0.1, 14, 12)), cream, 0, 0.52, 0.14)
  muzzle.scale.set(1.15, 0.82, 0.75)

  const earGeometry = c.geo(new SphereGeometry(0.06, 10, 8))
  const innerEarGeometry = c.geo(new SphereGeometry(0.032, 8, 8))
  const eyeGeometry = c.geo(new SphereGeometry(0.026, 8, 8))
  for (const dir of [-1, 1]) {
    add(content, earGeometry, darkFur, dir * 0.13, 0.67, -0.01)
    add(content, innerEarGeometry, cream, dir * 0.13, 0.67, 0.03)
    add(content, eyeGeometry, ink, dir * 0.07, 0.58, 0.155)
  }
  add(content, c.geo(new SphereGeometry(0.03, 8, 8)), ink, 0, 0.54, 0.2)

  // Small stone held against the belly.
  const pebble = add(content, c.geo(new SphereGeometry(0.085, 12, 10)), stoneMat, 0, 0.31, 0.21)
  pebble.scale.set(1.1, 0.9, 0.85)
  const pawGeometry = c.geo(new SphereGeometry(0.05, 10, 8))
  add(content, pawGeometry, darkFur, -0.11, 0.31, 0.21)
  add(content, pawGeometry, darkFur, 0.11, 0.31, 0.21)

  const tail = add(content, c.geo(new CapsuleGeometry(0.07, 0.2, 8, 12)), darkFur, 0, 0.16, -0.2)
  tail.rotation.x = 1.2
  const footGeometry = c.geo(new SphereGeometry(0.07, 10, 8))
  for (const dir of [-1, 1]) {
    const foot = add(content, footGeometry, darkFur, dir * 0.13, 0.07, 0.08)
    foot.scale.set(1, 0.6, 1.3)
  }

  return (time, highlighted) => {
    content.rotation.y = Math.sin(time * 0.9) * 0.14
    content.position.y = Math.sin(time * 2) * 0.015
    head.rotation.z = Math.sin(time * 1.6) * 0.04
    pebble.position.y = 0.31 + Math.sin(time * 2.4) * 0.008
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
  }
}

function buildTurtle(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const shellMat = c.mat(makeToyMaterial(0x799f6a, { roughness: 0.5 }))
  const shellLight = c.mat(makeToyMaterial(0xa4c186, { roughness: 0.48 }))
  const skin = c.mat(makeToyMaterial(0x9bbd7a, { roughness: 0.55 }))
  const ink = c.mat(makeToyMaterial(SCENE3D_PALETTE.ink, { roughness: 0.25, metalness: 0.1 }))

  const dome = add(content, c.geo(new SphereGeometry(0.24, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2)), shellMat, 0, 0.13, 0)
  dome.scale.set(1.15, 0.85, 1)
  const belly = add(content, c.geo(new SphereGeometry(0.23, 16, 12)), skin, 0, 0.12, 0)
  belly.scale.set(1.1, 0.35, 0.95)
  const spotGeometry = c.geo(new SphereGeometry(0.07, 10, 8))
  for (const [x, z] of [[0, 0], [0.13, 0.09], [-0.12, -0.08]] as const) {
    const spot = add(content, spotGeometry, shellLight, x, 0.3, z)
    spot.scale.set(1.1, 0.35, 1.1)
  }

  const head = add(content, c.geo(new SphereGeometry(0.12, 16, 14)), skin, 0, 0.17, 0.29)
  head.scale.set(1.05, 0.95, 1.08)
  const eyeGeometry = c.geo(new SphereGeometry(0.024, 8, 8))
  for (const dir of [-1, 1]) {
    add(content, eyeGeometry, ink, dir * 0.055, 0.21, 0.385)
  }

  const flipperGeometry = c.geo(new SphereGeometry(0.09, 10, 8))
  const flippers: Mesh[] = []
  for (const dir of [-1, 1]) {
    const front = add(content, flipperGeometry, skin, dir * 0.27, 0.1, 0.14)
    front.scale.set(1.4, 0.35, 0.8)
    front.rotation.y = dir * 0.45
    flippers.push(front)
    const back = add(content, flipperGeometry, skin, dir * 0.25, 0.1, -0.17)
    back.scale.set(1.15, 0.32, 0.7)
    back.rotation.y = -dir * 0.35
  }
  const tail = add(content, c.geo(new ConeGeometry(0.05, 0.14, 8)), skin, 0, 0.11, -0.27)
  tail.rotation.x = -Math.PI / 2

  return (time, highlighted) => {
    content.position.y = Math.sin(time * 1.7) * 0.02
    content.rotation.y = Math.sin(time * 0.7) * 0.12
    head.position.y = 0.17 + Math.sin(time * 1.7 + 0.6) * 0.012
    for (const [index, flipper] of flippers.entries()) {
      flipper.rotation.z = Math.sin(time * 2.4 + index) * 0.14
    }
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
  }
}

function buildWhale(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const bodyMat = c.mat(makeToyMaterial(0x7ea9b9, { roughness: 0.45, metalness: 0.04 }))
  const bellyMat = c.mat(makeToyMaterial(0xcce1df, { roughness: 0.5 }))
  const finMat = c.mat(makeToyMaterial(0x6997a9, { roughness: 0.5 }))
  const ink = c.mat(makeToyMaterial(0x335269, { roughness: 0.25, metalness: 0.1 }))
  const spoutMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.sky, {
    roughness: 0.25,
    metalness: 0.05,
    transparent: true,
    opacity: 0.85,
    emissive: SCENE3D_PALETTE.sky,
    emissiveIntensity: 0.3,
  }))

  const body = add(content, c.geo(new SphereGeometry(0.26, 20, 16)), bodyMat, 0, 0.22, 0)
  body.scale.set(0.95, 0.9, 1.4)
  const belly = add(content, c.geo(new SphereGeometry(0.23, 16, 12)), bellyMat, 0, 0.15, 0.03)
  belly.scale.set(0.85, 0.55, 1.3)

  const tail = add(content, c.geo(new SphereGeometry(0.1, 10, 8)), finMat, 0, 0.28, -0.34)
  tail.scale.set(1.7, 0.28, 0.8)
  tail.rotation.x = -0.35
  const flukeGeometry = c.geo(new SphereGeometry(0.08, 10, 8))
  for (const dir of [-1, 1]) {
    const fluke = add(content, flukeGeometry, finMat, dir * 0.15, 0.34, -0.4)
    fluke.scale.set(1.2, 0.25, 0.7)
    fluke.rotation.y = dir * 0.5
    const fin = add(content, flukeGeometry, finMat, dir * 0.25, 0.16, 0.08)
    fin.scale.set(1.4, 0.3, 0.7)
    fin.rotation.z = dir * 0.4
  }

  const eyeGeometry = c.geo(new SphereGeometry(0.026, 8, 8))
  for (const dir of [-1, 1]) {
    add(content, eyeGeometry, ink, dir * 0.16, 0.27, 0.27)
  }

  const spout = new Group()
  spout.position.set(0, 0.46, 0.04)
  content.add(spout)
  add(spout, c.geo(new SphereGeometry(0.045, 8, 8)), spoutMat, 0, 0, 0)
  const jetLeft = add(spout, c.geo(new SphereGeometry(0.035, 8, 8)), spoutMat, -0.07, 0.06, 0)
  const jetRight = add(spout, c.geo(new SphereGeometry(0.035, 8, 8)), spoutMat, 0.07, 0.06, 0)
  const jetTop = add(spout, c.geo(new SphereGeometry(0.032, 8, 8)), spoutMat, 0, 0.13, 0)

  return (time, highlighted) => {
    content.position.y = Math.sin(time * 1.6) * 0.025
    content.rotation.y = Math.sin(time * 0.6) * 0.12
    const pulse = (Math.sin(time * 2.6) + 1) / 2
    spout.scale.setScalar(0.75 + pulse * 0.45)
    jetLeft.position.y = 0.05 + pulse * 0.05
    jetRight.position.y = 0.05 + pulse * 0.05
    jetTop.position.y = 0.11 + pulse * 0.09
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
  }
}

function buildSprout(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const soil = c.mat(makeToyMaterial(SCENE3D_PALETTE.soil, { roughness: 0.72 }))
  const stemMat = c.mat(makeToyMaterial(0x7b9961, { roughness: 0.55 }))
  const leafMat = c.mat(makeToyMaterial(0xa8bb83, { roughness: 0.52 }))
  const budMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.mint, { roughness: 0.45 }))

  const mound = add(content, c.geo(new SphereGeometry(0.18, 14, 10)), soil, 0, 0.06, 0)
  mound.scale.set(1.2, 0.42, 1.2)
  add(content, c.geo(new CylinderGeometry(0.025, 0.035, 0.26, 10)), stemMat, 0, 0.2, 0)

  const leftPivot = new Group()
  leftPivot.position.set(0, 0.31, 0)
  content.add(leftPivot)
  const leftLeaf = add(leftPivot, c.geo(new SphereGeometry(0.12, 14, 10)), leafMat, -0.14, 0.04, 0)
  leftLeaf.scale.set(1.5, 0.35, 0.8)
  leftLeaf.rotation.z = 0.35

  const rightPivot = new Group()
  rightPivot.position.set(0, 0.32, 0)
  content.add(rightPivot)
  const rightLeaf = add(rightPivot, c.geo(new SphereGeometry(0.12, 14, 10)), leafMat, 0.14, 0.04, 0)
  rightLeaf.scale.set(1.5, 0.35, 0.8)
  rightLeaf.rotation.z = -0.35

  add(content, c.geo(new SphereGeometry(0.045, 10, 8)), budMat, 0, 0.38, 0)

  return (time, highlighted) => {
    content.position.y = Math.sin(time * 1.8) * 0.012
    leftPivot.rotation.z = Math.sin(time * 1.6) * 0.08
    rightPivot.rotation.z = -Math.sin(time * 1.6) * 0.08
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
  }
}

function buildFox(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const orange = c.mat(makeToyMaterial(0xd98c4a, { roughness: 0.54, metalness: 0.03 }))
  const deepOrange = c.mat(makeToyMaterial(0xc37438, { roughness: 0.56, metalness: 0.03 }))
  const cream = c.mat(makeToyMaterial(0xf8edd8, { roughness: 0.52, metalness: 0.02 }))
  const pink = c.mat(makeToyMaterial(0xf1c2aa, { roughness: 0.55 }))
  const ink = c.mat(makeToyMaterial(0x3e2f26, { roughness: 0.25, metalness: 0.1 }))

  const body = add(content, c.geo(new CapsuleGeometry(0.17, 0.14, 10, 16)), orange, 0, 0.24, 0)
  body.scale.set(1, 1, 0.95)
  const chest = add(content, c.geo(new SphereGeometry(0.13, 14, 12)), cream, 0, 0.24, 0.09)
  chest.scale.set(0.85, 1.05, 0.6)
  const head = add(content, c.geo(new SphereGeometry(0.17, 18, 16)), orange, 0, 0.46, 0.02)
  head.scale.set(1.06, 0.95, 0.96)
  const muzzle = add(content, c.geo(new SphereGeometry(0.09, 14, 12)), cream, 0, 0.42, 0.15)
  muzzle.scale.set(1.1, 0.75, 0.8)

  add(content, c.geo(new SphereGeometry(0.028, 8, 8)), ink, 0, 0.45, 0.22)
  const eyeGeometry = c.geo(new SphereGeometry(0.024, 8, 8))
  for (const dir of [-1, 1]) {
    add(content, eyeGeometry, ink, dir * 0.07, 0.5, 0.15)
    const ear = add(content, c.geo(new ConeGeometry(0.075, 0.19, 12)), orange, dir * 0.11, 0.61, -0.01)
    ear.rotation.z = -dir * 0.22
    const inner = add(content, c.geo(new ConeGeometry(0.045, 0.13, 10)), pink, dir * 0.11, 0.6, 0.03)
    inner.rotation.z = -dir * 0.22
    const paw = add(content, c.geo(new SphereGeometry(0.05, 10, 8)), cream, dir * 0.09, 0.24, 0.15)
    paw.scale.set(0.9, 0.8, 0.9)
    const foot = add(content, c.geo(new SphereGeometry(0.06, 10, 8)), deepOrange, dir * 0.09, 0.06, 0.05)
    foot.scale.set(1, 0.6, 1.3)
  }

  const tailPivot = new Group()
  tailPivot.position.set(0.1, 0.17, -0.14)
  content.add(tailPivot)
  const tailBase = add(tailPivot, c.geo(new CapsuleGeometry(0.075, 0.22, 8, 12)), deepOrange, 0.06, 0.08, -0.1)
  tailBase.rotation.set(0.85, 0.3, -0.35)
  add(tailPivot, c.geo(new SphereGeometry(0.075, 10, 8)), cream, 0.12, 0.2, -0.2)

  return (time, highlighted) => {
    content.position.y = Math.sin(time * 1.9) * 0.014
    content.rotation.y = Math.sin(time * 0.7) * 0.1
    tailPivot.rotation.y = Math.sin(time * 2.2) * 0.25
    head.rotation.z = Math.sin(time * 1.3) * 0.03
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
  }
}

function buildPond(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const shellMat = c.mat(makeToyMaterial(0x8aa86f, { roughness: 0.52 }))
  const shellTrim = c.mat(makeToyMaterial(0xd5e2b5, { roughness: 0.48 }))
  const skin = c.mat(makeToyMaterial(0xb4ca8e, { roughness: 0.55 }))
  const stone = c.mat(makeToyMaterial(SCENE3D_PALETTE.stone, { roughness: 0.6 }))
  const padMat = c.mat(makeToyMaterial(0x7fa36e, { roughness: 0.55 }))
  const flowerMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.cream, { roughness: 0.4 }))
  const ink = c.mat(makeToyMaterial(0x3d5946, { roughness: 0.25, metalness: 0.1 }))

  const rock = add(content, c.geo(new SphereGeometry(0.22, 14, 10)), stone, -0.05, 0.06, 0)
  rock.scale.set(1.25, 0.35, 1.1)
  const dome = add(content, c.geo(new SphereGeometry(0.19, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2)), shellMat, -0.05, 0.19, 0)
  dome.scale.set(1.1, 0.85, 1)
  const belly = add(content, c.geo(new SphereGeometry(0.18, 14, 10)), skin, -0.05, 0.18, 0)
  belly.scale.set(1.05, 0.32, 0.92)
  const spotGeometry = c.geo(new SphereGeometry(0.055, 10, 8))
  for (const [x, z] of [[0, 0], [0.09, 0.07], [-0.1, -0.06]] as const) {
    const spot = add(content, spotGeometry, shellTrim, -0.05 + x, 0.33, z)
    spot.scale.set(1.1, 0.3, 1.1)
  }
  const head = add(content, c.geo(new SphereGeometry(0.095, 14, 12)), skin, -0.05, 0.24, 0.2)
  const eyeGeometry = c.geo(new SphereGeometry(0.02, 8, 8))
  for (const dir of [-1, 1]) {
    add(content, eyeGeometry, ink, -0.05 + dir * 0.04, 0.27, 0.28)
    const leg = add(content, c.geo(new SphereGeometry(0.055, 10, 8)), skin, -0.05 + dir * 0.16, 0.16, 0.06)
    leg.scale.set(1.3, 0.4, 0.8)
  }

  const pad = add(content, c.geo(new CylinderGeometry(0.13, 0.13, 0.02, 14)), padMat, 0.27, 0.04, 0.17)
  const flower = add(content, c.geo(new SphereGeometry(0.035, 10, 8)), flowerMat, 0.27, 0.07, 0.17)
  flower.scale.set(1, 0.7, 1)

  return (time, highlighted) => {
    content.position.y = Math.sin(time * 1.7) * 0.014
    content.rotation.y = Math.sin(time * 0.75) * 0.1
    head.position.y = 0.24 + Math.sin(time * 2) * 0.012
    pad.rotation.y = time * 0.25
    flower.rotation.y = time * 0.25
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
  }
}

function buildNewSprout(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const wood = c.mat(makeToyMaterial(SCENE3D_PALETTE.wood, { roughness: 0.62 }))
  const leafMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.leaf, {
    roughness: 0.48,
    emissive: SCENE3D_PALETTE.leaf,
    emissiveIntensity: 0.3,
  }))
  const mintMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.mint, {
    roughness: 0.42,
    emissive: SCENE3D_PALETTE.mint,
    emissiveIntensity: 0.42,
  }))
  const sparkleMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.amber, {
    roughness: 0.25,
    metalness: 0.1,
    emissive: SCENE3D_PALETTE.amber,
    emissiveIntensity: 0.5,
  }))

  add(content, c.geo(new CylinderGeometry(0.07, 0.1, 0.28, 12)), wood, 0, 0.17, 0)
  const canopy = add(content, c.geo(new SphereGeometry(0.2, 16, 14)), mintMat, 0, 0.42, 0)
  canopy.scale.set(1.08, 0.95, 1)
  const leftCanopy = add(content, c.geo(new SphereGeometry(0.14, 14, 12)), leafMat, -0.14, 0.36, 0.02)
  const rightCanopy = add(content, c.geo(new SphereGeometry(0.14, 14, 12)), leafMat, 0.14, 0.37, -0.01)
  const topCanopy = add(content, c.geo(new SphereGeometry(0.11, 12, 10)), mintMat, 0, 0.56, 0)

  const sparkleGeometry = c.geo(new OctahedronGeometry(0.045, 0))
  const sparkles: { mesh: Mesh; baseY: number }[] = []
  for (const [x, y, z] of [[0.24, 0.54, 0.05], [-0.22, 0.5, -0.08], [0.04, 0.68, 0.02]] as const) {
    sparkles.push({ mesh: add(content, sparkleGeometry, sparkleMat, x, y, z), baseY: y })
  }

  return (time, highlighted) => {
    const pulse = 0.5 + Math.sin(time * 2.2) * 0.25
    content.position.y = Math.sin(time * 1.5) * 0.016
    content.rotation.y = Math.sin(time * 0.6) * 0.1
    mintMat.emissiveIntensity = (highlighted ? 0.65 : 0.4) + pulse * 0.25
    leafMat.emissiveIntensity = (highlighted ? 0.5 : 0.28) + pulse * 0.16
    sparkleMat.emissiveIntensity = 0.4 + pulse * 0.4
    canopy.scale.setScalar(1 + pulse * 0.04)
    leftCanopy.scale.setScalar(1 + pulse * 0.05)
    rightCanopy.scale.setScalar(1 + pulse * 0.05)
    topCanopy.scale.setScalar(1 + pulse * 0.06)
    for (const [index, sparkle] of sparkles.entries()) {
      sparkle.mesh.rotation.y = time * (1.4 + index * 0.3)
      sparkle.mesh.position.y = sparkle.baseY + Math.sin(time * 2.6 + index) * 0.02
    }
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
  }
}

function buildPlanet(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const sandMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.sand, { roughness: 0.55, metalness: 0.02 }))
  const coralMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.coral, { roughness: 0.5 }))
  const skyMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.sky, { roughness: 0.48 }))
  const moonMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.cream, {
    roughness: 0.42,
    emissive: SCENE3D_PALETTE.starlight,
    emissiveIntensity: 0.2,
  }))

  const planet = add(content, c.geo(new SphereGeometry(0.24, 22, 18)), sandMat, 0, 0.3, 0)
  const bandA = add(planet, c.geo(new TorusGeometry(0.243, 0.024, 8, 28)), coralMat, 0, 0.02, 0)
  bandA.rotation.x = Math.PI / 2
  const bandB = add(planet, c.geo(new TorusGeometry(0.228, 0.018, 8, 26)), skyMat, 0, -0.1, 0)
  bandB.rotation.x = Math.PI / 2
  const cap = add(planet, c.geo(new SphereGeometry(0.075, 10, 8)), skyMat, 0, 0.21, 0)
  cap.scale.set(1, 0.35, 1)

  const moonOrbit = new Group()
  moonOrbit.position.set(0, 0.3, 0)
  content.add(moonOrbit)
  add(moonOrbit, c.geo(new SphereGeometry(0.06, 12, 10)), moonMat, 0.38, 0.04, 0)

  return (time, highlighted) => {
    content.position.y = Math.sin(time * 1.7) * 0.018
    planet.rotation.y = time * 0.25
    moonOrbit.rotation.y = time * 0.8
    moonOrbit.rotation.x = 0.25
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
  }
}

function buildRocket(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const white = c.mat(makeToyMaterial(0xf2efe7, { roughness: 0.4, metalness: 0.04 }))
  const red = c.mat(makeToyMaterial(SCENE3D_PALETTE.coral, { roughness: 0.45 }))
  const lavender = c.mat(makeToyMaterial(SCENE3D_PALETTE.lavender, { roughness: 0.42, metalness: 0.08 }))
  const glass = c.mat(makeToyMaterial(SCENE3D_PALETTE.sky, {
    roughness: 0.2,
    metalness: 0.1,
    emissive: SCENE3D_PALETTE.sky,
    emissiveIntensity: 0.25,
  }))
  const flameMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.amber, {
    roughness: 0.3,
    transparent: true,
    opacity: 0.9,
    emissive: SCENE3D_PALETTE.amber,
    emissiveIntensity: 0.6,
  }))
  const flameCore = c.mat(makeToyMaterial(SCENE3D_PALETTE.cream, {
    roughness: 0.3,
    transparent: true,
    opacity: 0.9,
    emissive: SCENE3D_PALETTE.starlight,
    emissiveIntensity: 0.5,
  }))

  add(content, c.geo(new CylinderGeometry(0.11, 0.13, 0.34, 16)), white, 0, 0.28, 0)
  add(content, c.geo(new ConeGeometry(0.13, 0.2, 16)), red, 0, 0.55, 0)
  add(content, c.geo(new TorusGeometry(0.06, 0.016, 8, 20)), lavender, 0, 0.34, 0.12)
  const windowGlass = add(content, c.geo(new CylinderGeometry(0.052, 0.052, 0.02, 16)), glass, 0, 0.34, 0.12)
  windowGlass.rotation.x = Math.PI / 2

  const finGeometry = c.geo(new BoxGeometry(0.035, 0.16, 0.13))
  for (let index = 0; index < 3; index += 1) {
    const angle = (index / 3) * Math.PI * 2
    const fin = add(content, finGeometry, red, Math.cos(angle) * 0.15, 0.16, Math.sin(angle) * 0.15)
    fin.rotation.y = -angle
  }

  const flame = new Group()
  flame.position.set(0, 0.09, 0)
  content.add(flame)
  const outer = add(flame, c.geo(new ConeGeometry(0.075, 0.18, 12)), flameMat, 0, -0.09, 0)
  outer.rotation.x = Math.PI
  const inner = add(flame, c.geo(new ConeGeometry(0.045, 0.12, 10)), flameCore, 0, -0.06, 0)
  inner.rotation.x = Math.PI

  return (time, highlighted) => {
    content.position.y = Math.sin(time * 1.8) * 0.018
    content.rotation.y = Math.sin(time * 0.5) * 0.14
    flame.scale.y = 0.85 + Math.sin(time * 12) * 0.18
    flame.scale.x = 0.9 + Math.sin(time * 9) * 0.08
    flame.scale.z = 0.9 + Math.cos(time * 10) * 0.08
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
  }
}

function buildSaturn(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const planetMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.lavender, { roughness: 0.52, metalness: 0.03 }))
  const bandMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.sand, { roughness: 0.5 }))
  const ringMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.amber, {
    roughness: 0.38,
    metalness: 0.1,
    emissive: SCENE3D_PALETTE.amber,
    emissiveIntensity: 0.12,
  }))
  const ringLight = c.mat(makeToyMaterial(SCENE3D_PALETTE.pearl, {
    roughness: 0.4,
    metalness: 0.08,
    transparent: true,
    opacity: 0.85,
  }))

  const planet = add(content, c.geo(new SphereGeometry(0.2, 20, 16)), planetMat, 0, 0.3, 0)
  const band = add(planet, c.geo(new TorusGeometry(0.202, 0.022, 8, 26)), bandMat, 0, 0.02, 0)
  band.rotation.x = Math.PI / 2
  const bandLow = add(planet, c.geo(new TorusGeometry(0.19, 0.016, 8, 24)), bandMat, 0, -0.1, 0)
  bandLow.rotation.x = Math.PI / 2

  const ringGroup = new Group()
  ringGroup.position.set(0, 0.3, 0)
  ringGroup.rotation.set(Math.PI / 2 - 0.38, 0, 0.2)
  content.add(ringGroup)
  add(ringGroup, c.geo(new TorusGeometry(0.34, 0.045, 10, 32)), ringMat)
  add(ringGroup, c.geo(new TorusGeometry(0.43, 0.02, 8, 32)), ringLight)

  return (time, highlighted) => {
    content.position.y = Math.sin(time * 1.6) * 0.018
    planet.rotation.y = time * 0.3
    ringGroup.rotation.z = 0.2 + Math.sin(time * 0.6) * 0.06
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
  }
}

function buildProbe(content: Group, c: ToyResourceCollector): (time: number, highlighted: boolean) => void {
  const cream = c.mat(makeToyMaterial(SCENE3D_PALETTE.cream, { roughness: 0.42, metalness: 0.05 }))
  const lavender = c.mat(makeToyMaterial(SCENE3D_PALETTE.lavender, { roughness: 0.45, metalness: 0.08 }))
  const panel = c.mat(makeToyMaterial(SCENE3D_PALETTE.night, {
    roughness: 0.28,
    metalness: 0.22,
    emissive: SCENE3D_PALETTE.sky,
    emissiveIntensity: 0.16,
  }))
  const grid = c.mat(makeToyMaterial(SCENE3D_PALETTE.sky, { roughness: 0.4, metalness: 0.1 }))
  const beacon = c.mat(makeToyMaterial(SCENE3D_PALETTE.amber, {
    roughness: 0.25,
    metalness: 0.1,
    emissive: SCENE3D_PALETTE.amber,
    emissiveIntensity: 0.5,
  }))

  add(content, c.geo(new BoxGeometry(0.18, 0.16, 0.18)), cream, 0, 0.3, 0)
  add(content, c.geo(new BoxGeometry(0.12, 0.08, 0.02)), lavender, 0, 0.3, 0.1)
  add(content, c.geo(new CylinderGeometry(0.12, 0.06, 0.06, 16)), lavender, 0, 0.43, 0)
  add(content, c.geo(new CylinderGeometry(0.012, 0.012, 0.16, 8)), grid, 0, 0.52, 0)
  const tip = add(content, c.geo(new SphereGeometry(0.03, 10, 8)), beacon, 0, 0.61, 0)

  const panelGeometry = c.geo(new BoxGeometry(0.28, 0.02, 0.2))
  const gridGeometry = c.geo(new BoxGeometry(0.27, 0.024, 0.018))
  const strutGeometry = c.geo(new CylinderGeometry(0.015, 0.015, 0.14, 8))
  const wings: Group[] = []
  for (const dir of [-1, 1]) {
    const pivot = new Group()
    pivot.position.set(dir * 0.09, 0.3, 0)
    content.add(pivot)
    const strut = add(pivot, strutGeometry, lavender, dir * 0.08, 0, 0)
    strut.rotation.z = Math.PI / 2
    add(pivot, panelGeometry, panel, dir * 0.27, 0, 0)
    for (const z of [-0.06, 0, 0.06]) {
      add(pivot, gridGeometry, grid, dir * 0.27, 0.002, z)
    }
    wings.push(pivot)
  }

  return (time, highlighted) => {
    content.position.y = Math.sin(time * 1.5) * 0.018
    content.rotation.y = Math.sin(time * 0.55) * 0.16
    tip.scale.setScalar(0.9 + Math.sin(time * 4) * 0.18)
    for (const [index, wing] of wings.entries()) {
      const dir = index === 0 ? -1 : 1
      wing.rotation.z = dir * (0.04 + Math.sin(time * 1.2 + index) * 0.06)
    }
    content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
  }
}

/**
 * Build one procedural collectible item rig, tagging every mesh with `userData.dioramaItem`.
 * @param itemId - Which of the twelve collectible models to construct.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns An item rig with its root group and idle animation updater.
 */
export function buildDioramaItem(itemId: DioramaItemId, collector: ToyResourceCollector): DioramaItemRig {
  switch (itemId) {
    case 'shell':
      return createItemRig(itemId, collector, buildShell)
    case 'otter':
      return createItemRig(itemId, collector, buildOtter)
    case 'turtle':
      return createItemRig(itemId, collector, buildTurtle)
    case 'whale':
      return createItemRig(itemId, collector, buildWhale)
    case 'sprout':
      return createItemRig(itemId, collector, buildSprout)
    case 'fox':
      return createItemRig(itemId, collector, buildFox)
    case 'pond':
      return createItemRig(itemId, collector, buildPond)
    case 'newSprout':
      return createItemRig(itemId, collector, buildNewSprout)
    case 'planet':
      return createItemRig(itemId, collector, buildPlanet)
    case 'rocket':
      return createItemRig(itemId, collector, buildRocket)
    case 'saturn':
      return createItemRig(itemId, collector, buildSaturn)
    case 'probe':
      return createItemRig(itemId, collector, buildProbe)
  }
}

const STARLIGHT_POSITIONS: Record<DioramaTheme, readonly (readonly [number, number, number])[]> = {
  ocean: [
    [-1.2, 1.15, 0.5],
    [1.05, 1.3, -0.35],
    [0.2, 1.55, 0.85],
    [-0.75, 1.45, -0.8],
    [1.35, 0.95, 0.8],
    [-1.35, 0.95, -0.4],
    [0.35, 1.75, -0.65],
  ],
  forest: [
    [-1.15, 1.25, 0.45],
    [1.1, 1.4, -0.3],
    [0.15, 1.65, 0.8],
    [-0.7, 1.55, -0.85],
    [1.3, 1.05, 0.75],
    [-1.3, 1.05, -0.45],
    [0.3, 1.85, -0.6],
  ],
  space: [
    [-1.45, 1.35, 0.65],
    [1.35, 1.55, -0.5],
    [0.25, 1.9, 0.95],
    [-0.85, 1.7, -1.0],
    [1.55, 1.15, 0.95],
    [-1.6, 1.1, -0.55],
    [0.4, 2.05, -0.75],
  ],
}

/**
 * Build soft starlight points shown when a "remembered the next day" receipt exists.
 * @param theme - Reward theme selecting star positions around the diorama.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns A starlight rig whose updater freezes the points when reduced motion is requested.
 */
export function buildRememberStarlight(theme: DioramaTheme, collector: ToyResourceCollector): DioramaStarlightRig {
  const group = new Group()
  group.name = `diorama-starlight-${theme}`
  const positions = STARLIGHT_POSITIONS[theme]
  const starGeometry = collector.geo(new OctahedronGeometry(0.075, 0))
  const dotGeometry = collector.geo(new SphereGeometry(0.035, 8, 8))
  const amberMat = collector.mat(makeToyMaterial(SCENE3D_PALETTE.amber, {
    roughness: 0.25,
    metalness: 0.1,
    emissive: SCENE3D_PALETTE.amber,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.92,
  }))
  const starMat = collector.mat(makeToyMaterial(SCENE3D_PALETTE.starlight, {
    roughness: 0.25,
    metalness: 0.08,
    emissive: SCENE3D_PALETTE.starlight,
    emissiveIntensity: 0.6,
    transparent: true,
    opacity: 0.95,
  }))
  const skyMat = collector.mat(makeToyMaterial(SCENE3D_PALETTE.sky, {
    roughness: 0.3,
    metalness: 0.08,
    emissive: SCENE3D_PALETTE.sky,
    emissiveIntensity: 0.45,
    transparent: true,
    opacity: 0.85,
  }))
  const stars: { mesh: Mesh; baseY: number; phase: number }[] = []
  for (const [index, [x, y, z]] of positions.entries()) {
    const material = index % 3 === 0 ? amberMat : index % 3 === 1 ? starMat : skyMat
    const mesh = new Mesh(index % 2 === 0 ? starGeometry : dotGeometry, material)
    mesh.position.set(x, y, z)
    group.add(mesh)
    stars.push({ mesh, baseY: y, phase: index * 0.9 })
  }

  return {
    group,
    update(time, reducedMotion) {
      if (reducedMotion) {
        group.rotation.y = 0
        for (const star of stars) {
          star.mesh.position.y = star.baseY
          star.mesh.scale.setScalar(1)
          star.mesh.rotation.set(0, 0, 0)
        }
        return
      }
      group.rotation.y = Math.sin(time * 0.35) * 0.12
      for (const [index, star] of stars.entries()) {
        star.mesh.position.y = star.baseY + Math.sin(time * 1.4 + star.phase) * 0.06
        star.mesh.scale.setScalar(0.85 + Math.sin(time * 2.2 + star.phase) * 0.15)
        star.mesh.rotation.y = time * (0.6 + index * 0.12)
      }
    },
  }
}

/** Identifier for one of the three mini subject landmarks around the diorama rim. */
export type DioramaLandmarkId = 'math' | 'chinese' | 'english'

/** Animated rig for the three mini subject landmarks. */
export interface DioramaLandmarksRig {
  /** Root group containing all three landmark clusters. */
  group: Group
  /**
   * Advance gentle landmark animation.
   * @param time - Elapsed seconds driving periodic motion.
   * @param reducedMotion - When true, hold a calm static pose.
   */
  update(time: number, reducedMotion: boolean): void
}

/** Animated rig for the parent-child agreement memorial banner. */
export interface DioramaAgreementRig {
  /** Root group containing the flagpole, progress beads and flag. */
  group: Group
  /**
   * Advance flag sway and progress light pulse.
   * @param time - Elapsed seconds driving periodic motion.
   * @param reducedMotion - When true, hold a calm static pose.
   */
  update(time: number, reducedMotion: boolean): void
}

/** Animated rig for the 5-minute micro adventure vehicle assembly stage. */
export interface AdventureVehicleRig {
  /** Root group containing the vehicle and its step pieces. */
  group: Group
  /**
   * Show the first `count` pieces as solid and the rest as translucent ghosts.
   * @param count - Number of completed steps.
   */
  setCompleted(count: number): void
  /**
   * Advance pop-in, propeller, lantern, flame and float animation.
   * @param time - Elapsed seconds driving periodic motion.
   * @param reducedMotion - When true, hold a calm static pose.
   */
  update(time: number, reducedMotion: boolean): void
}

function dioramaGroundY(theme: DioramaTheme): number {
  return theme === 'ocean' ? 0.13 : theme === 'forest' ? 0.17 : 0.14
}

function tagLandmarkTree(root: Group, landmark: DioramaLandmarkId): void {
  root.userData = { ...root.userData, dioramaLandmark: landmark }
  root.traverse(object => {
    if (object instanceof Mesh) object.userData = { ...object.userData, dioramaLandmark: landmark }
  })
}

function tagAgreementTree(root: Group): void {
  root.userData = { ...root.userData, dioramaAgreement: true }
  root.traverse(object => {
    if (object instanceof Mesh) object.userData = { ...object.userData, dioramaAgreement: true }
  })
}

function buildMathObservatory(c: ToyResourceCollector): { node: Group; update: (time: number, reducedMotion: boolean) => void } {
  const node = new Group()
  node.name = 'diorama-landmark-math'
  const cream = c.mat(makeToyMaterial(SCENE3D_PALETTE.cream, { roughness: 0.5 }))
  const stone = c.mat(makeToyMaterial(SCENE3D_PALETTE.stone, { roughness: 0.58 }))
  const sky = c.mat(makeToyMaterial(SCENE3D_PALETTE.sky, { roughness: 0.4, metalness: 0.08 }))
  const night = c.mat(makeToyMaterial(SCENE3D_PALETTE.night, { roughness: 0.5, metalness: 0.06 }))
  const star = c.mat(makeToyMaterial(SCENE3D_PALETTE.amber, {
    roughness: 0.25,
    metalness: 0.1,
    emissive: SCENE3D_PALETTE.amber,
    emissiveIntensity: 0.55,
  }))

  add(node, c.geo(new CylinderGeometry(0.2, 0.23, 0.05, 18)), stone, 0, 0.025, 0)
  add(node, c.geo(new CylinderGeometry(0.13, 0.16, 0.15, 16)), cream, 0, 0.125, 0)
  const dome = add(node, c.geo(new SphereGeometry(0.16, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2)), sky, 0, 0.2, 0)
  dome.scale.set(1, 0.85, 1)
  const ring = add(node, c.geo(new TorusGeometry(0.155, 0.018, 8, 20)), night, 0, 0.2, 0)
  ring.rotation.x = Math.PI / 2
  const telescope = new Group()
  telescope.position.set(0.02, 0.26, 0.02)
  telescope.rotation.set(-0.9, 0.5, 0)
  node.add(telescope)
  add(telescope, c.geo(new CylinderGeometry(0.032, 0.04, 0.24, 12)), night, 0, 0.04, 0)
  add(telescope, c.geo(new CylinderGeometry(0.042, 0.042, 0.04, 12)), cream, 0, 0.16, 0)
  const beacon = add(telescope, c.geo(new SphereGeometry(0.028, 10, 8)), star, 0, 0.19, 0)

  return {
    node,
    update(time, reducedMotion) {
      if (reducedMotion) {
        telescope.rotation.z = 0
        beacon.scale.setScalar(1)
        star.emissiveIntensity = 0.55
        return
      }
      telescope.rotation.z = Math.sin(time * 0.8) * 0.16
      const pulse = (Math.sin(time * 2.2) + 1) / 2
      beacon.scale.setScalar(0.85 + pulse * 0.35)
      star.emissiveIntensity = 0.4 + pulse * 0.4
    },
  }
}

function buildChineseBookHouse(c: ToyResourceCollector): { node: Group; update: (time: number, reducedMotion: boolean) => void } {
  const node = new Group()
  node.name = 'diorama-landmark-chinese'
  const stone = c.mat(makeToyMaterial(SCENE3D_PALETTE.stone, { roughness: 0.58 }))
  const wall = c.mat(makeToyMaterial(SCENE3D_PALETTE.cream, { roughness: 0.52 }))
  const roof = c.mat(makeToyMaterial(SCENE3D_PALETTE.coral, { roughness: 0.5 }))
  const windowMat = c.mat(makeToyMaterial(SCENE3D_PALETTE.amber, {
    roughness: 0.3,
    emissive: SCENE3D_PALETTE.amber,
    emissiveIntensity: 0.45,
  }))

  add(node, c.geo(new BoxGeometry(0.3, 0.04, 0.24)), stone, 0, 0.02, 0)
  add(node, c.geo(new BoxGeometry(0.24, 0.16, 0.18)), wall, 0, 0.12, 0)
  const roofMesh = add(node, c.geo(new ConeGeometry(0.2, 0.15, 4)), roof, 0, 0.27, 0)
  roofMesh.rotation.y = Math.PI / 4
  roofMesh.scale.set(1.1, 1, 0.9)
  add(node, c.geo(new BoxGeometry(0.08, 0.075, 0.02)), windowMat, 0, 0.13, 0.1)

  return {
    node,
    update(time, reducedMotion) {
      if (reducedMotion) {
        windowMat.emissiveIntensity = 0.45
        return
      }
      const pulse = (Math.sin(time * 1.9) + 1) / 2
      windowMat.emissiveIntensity = 0.35 + pulse * 0.35
    },
  }
}

function buildEnglishLighthouse(c: ToyResourceCollector): { node: Group; update: (time: number, reducedMotion: boolean) => void } {
  const node = new Group()
  node.name = 'diorama-landmark-english'
  const stone = c.mat(makeToyMaterial(SCENE3D_PALETTE.stone, { roughness: 0.58 }))
  const cream = c.mat(makeToyMaterial(SCENE3D_PALETTE.cream, { roughness: 0.5 }))
  const coral = c.mat(makeToyMaterial(SCENE3D_PALETTE.coral, { roughness: 0.5 }))
  const night = c.mat(makeToyMaterial(SCENE3D_PALETTE.night, { roughness: 0.48, metalness: 0.06 }))
  const orb = c.mat(makeToyMaterial(SCENE3D_PALETTE.sky, {
    roughness: 0.25,
    metalness: 0.08,
    emissive: SCENE3D_PALETTE.sky,
    emissiveIntensity: 0.55,
  }))

  add(node, c.geo(new CylinderGeometry(0.16, 0.18, 0.04, 16)), stone, 0, 0.02, 0)
  add(node, c.geo(new CylinderGeometry(0.08, 0.12, 0.28, 14)), cream, 0, 0.18, 0)
  add(node, c.geo(new CylinderGeometry(0.105, 0.115, 0.05, 14)), coral, 0, 0.16, 0)
  add(node, c.geo(new CylinderGeometry(0.09, 0.09, 0.05, 14)), night, 0, 0.34, 0)
  const light = add(node, c.geo(new SphereGeometry(0.06, 12, 10)), orb, 0, 0.4, 0)
  const antenna = add(node, c.geo(new CylinderGeometry(0.012, 0.012, 0.16, 8)), stone, 0, 0.5, 0)
  add(node, c.geo(new SphereGeometry(0.022, 8, 8)), orb, 0, 0.59, 0)

  return {
    node,
    update(time, reducedMotion) {
      if (reducedMotion) {
        light.scale.setScalar(1)
        antenna.rotation.z = 0
        orb.emissiveIntensity = 0.55
        return
      }
      const pulse = (Math.sin(time * 2.4) + 1) / 2
      light.scale.setScalar(0.85 + pulse * 0.3)
      antenna.rotation.z = Math.sin(time * 1.2) * 0.08
      orb.emissiveIntensity = 0.4 + pulse * 0.4
    },
  }
}

/**
 * Build the three mini subject landmarks placed around the outer rim of a diorama.
 * Every mesh carries `userData.dioramaLandmark` with `math`, `chinese` or `english` for raycast taps.
 * @param theme - Reward theme selecting the diorama surface height.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns A landmark rig with its root group and calm idle updater.
 */
export function buildDioramaLandmarks(theme: DioramaTheme, collector: ToyResourceCollector): DioramaLandmarksRig {
  const group = new Group()
  group.name = `diorama-landmarks-${theme}`
  const groundY = dioramaGroundY(theme)
  const updates: ((time: number, reducedMotion: boolean) => void)[] = []
  const positions: Record<DioramaLandmarkId, readonly [number, number]> = {
    math: [-1.92, 0.72],
    chinese: [1.86, 0.78],
    english: [0.08, -1.96],
  }
  const place = (id: DioramaLandmarkId, built: { node: Group; update: (time: number, reducedMotion: boolean) => void }): void => {
    const [x, z] = positions[id]
    built.node.position.set(x, groundY, z)
    built.node.rotation.y = Math.atan2(-x, -z)
    tagLandmarkTree(built.node, id)
    group.add(built.node)
    updates.push(built.update)
  }
  place('math', buildMathObservatory(collector))
  place('chinese', buildChineseBookHouse(collector))
  place('english', buildEnglishLighthouse(collector))

  return {
    group,
    update(time, reducedMotion) {
      for (const update of updates) update(time, reducedMotion)
    },
  }
}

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
export function buildAgreementBanner(
  theme: DioramaTheme,
  progress: number,
  fulfilled: boolean,
  collector: ToyResourceCollector,
): DioramaAgreementRig {
  const group = new Group()
  group.name = `diorama-agreement-${theme}`
  group.position.set(0, dioramaGroundY(theme), 1.98)
  const clamped = Math.min(5, Math.max(0, Math.round(Number.isFinite(progress) ? progress : 0)))
  const litCount = clamped
  const top = fulfilled || clamped >= 5
  const stone = collector.mat(makeToyMaterial(SCENE3D_PALETTE.stone, { roughness: 0.58 }))
  const wood = collector.mat(makeToyMaterial(SCENE3D_PALETTE.wood, { roughness: 0.62 }))
  const clothColor = theme === 'ocean' ? SCENE3D_PALETTE.coral : theme === 'forest' ? SCENE3D_PALETTE.mint : SCENE3D_PALETTE.sky
  const cloth = collector.mat(makeToyMaterial(clothColor, { roughness: 0.55 }))
  const lit = collector.mat(makeToyMaterial(SCENE3D_PALETTE.amber, {
    roughness: 0.3,
    metalness: 0.08,
    emissive: SCENE3D_PALETTE.amber,
    emissiveIntensity: 0.6,
  }))
  const dim = collector.mat(makeToyMaterial(SCENE3D_PALETTE.cream, { roughness: 0.55 }))

  add(group, collector.geo(new CylinderGeometry(0.18, 0.22, 0.05, 18)), stone, 0, 0.025, 0)
  add(group, collector.geo(new CylinderGeometry(0.024, 0.03, 0.82, 12)), wood, 0, 0.46, 0)
  add(group, collector.geo(new SphereGeometry(0.04, 10, 8)), lit, 0, 0.89, 0)

  const beadGeometry = collector.geo(new SphereGeometry(0.03, 10, 8))
  for (let index = 0; index < 5; index += 1) {
    const isLit = index < litCount
    const bead = new Mesh(beadGeometry, isLit ? lit : dim)
    bead.position.set((index - 2) * 0.075, 0.075, 0.13)
    bead.name = `diorama-agreement-bead-${index}`
    bead.userData = { ...bead.userData, agreementBead: index, agreementLit: isLit }
    group.add(bead)
  }

  const ratio = top ? 1 : clamped / 5
  const flagBaseY = 0.24 + ratio * 0.46
  const flagPivot = new Group()
  flagPivot.name = 'diorama-agreement-flag'
  flagPivot.position.set(0, flagBaseY, 0)
  group.add(flagPivot)
  add(flagPivot, collector.geo(new BoxGeometry(0.3, 0.18, 0.024)), cloth, 0.17, 0, 0)
  add(flagPivot, collector.geo(new SphereGeometry(0.025, 8, 8)), lit, 0.17, 0, 0.02)
  tagAgreementTree(group)

  return {
    group,
    update(time, reducedMotion) {
      if (reducedMotion) {
        flagPivot.rotation.set(0, 0, 0)
        flagPivot.position.y = flagBaseY
        lit.emissiveIntensity = 0.6
        return
      }
      if (top) {
        flagPivot.rotation.y = Math.sin(time * 2.1) * 0.35
        flagPivot.rotation.z = Math.sin(time * 1.4) * 0.06
      } else {
        flagPivot.rotation.set(0, 0, 0)
      }
      const pulse = (Math.sin(time * 2.6) + 1) / 2
      lit.emissiveIntensity = 0.45 + pulse * 0.25
    },
  }
}

interface AdventurePieceRig {
  group: Group
  ghost: Mesh
  solid: Mesh
  pop: number
}

interface AdventureVehicleBuild {
  pieces: AdventurePieceRig[]
  update(time: number, reducedMotion: boolean, allDone: boolean): void
}

function makeAdventurePiece(
  parent: Group,
  geometry: BufferGeometry,
  ghostMaterial: Material,
  solidMaterial: Material,
  position: readonly [number, number, number],
  rotation?: readonly [number, number, number],
): AdventurePieceRig {
  const pieceGroup = new Group()
  pieceGroup.position.set(position[0], position[1], position[2])
  if (rotation) pieceGroup.rotation.set(rotation[0], rotation[1], rotation[2])
  const ghost = new Mesh(geometry, ghostMaterial)
  const solid = new Mesh(geometry, solidMaterial)
  solid.visible = false
  pieceGroup.add(ghost, solid)
  parent.add(pieceGroup)
  return { group: pieceGroup, ghost, solid, pop: 0 }
}

function buildOceanVehicle(content: Group, steps: number, c: ToyResourceCollector): AdventureVehicleBuild {
  const yellow = c.mat(makeToyMaterial(0xf2c14e, { roughness: 0.42, metalness: 0.06 }))
  const deepYellow = c.mat(makeToyMaterial(0xe0a93a, { roughness: 0.46, metalness: 0.04 }))
  const cream = c.mat(makeToyMaterial(SCENE3D_PALETTE.cream, { roughness: 0.45 }))
  const ink = c.mat(makeToyMaterial(SCENE3D_PALETTE.ink, { roughness: 0.3, metalness: 0.08 }))
  const fin = c.mat(makeToyMaterial(SCENE3D_PALETTE.coral, { roughness: 0.45 }))
  const panelSolid = c.mat(makeToyMaterial(0x6fc3e0, {
    roughness: 0.32,
    metalness: 0.08,
    emissive: 0x4fb7d9,
    emissiveIntensity: 0.45,
  }))
  const panelGhost = c.mat(makeToyMaterial(0x8fd6ea, {
    roughness: 0.4,
    transparent: true,
    opacity: 0.18,
    emissive: 0x4fb7d9,
    emissiveIntensity: 0.12,
  }))

  const hull = add(content, c.geo(new CapsuleGeometry(0.24, 0.56, 10, 18)), yellow, 0, 0.36, 0)
  hull.rotation.x = Math.PI / 2
  add(content, c.geo(new CylinderGeometry(0.1, 0.13, 0.15, 14)), deepYellow, 0, 0.58, 0.04)
  const towerTop = add(content, c.geo(new SphereGeometry(0.11, 14, 10)), deepYellow, 0, 0.66, 0.04)
  towerTop.scale.set(1, 0.45, 1)
  add(content, c.geo(new CylinderGeometry(0.012, 0.012, 0.14, 8)), ink, 0, 0.76, 0.04)
  const portholeGeometry = c.geo(new SphereGeometry(0.045, 10, 8))
  for (const dir of [-1, 1]) {
    for (const z of [-0.18, 0.14]) {
      const hole = add(content, portholeGeometry, cream, dir * 0.22, 0.38, z)
      hole.scale.set(0.45, 1, 1)
    }
  }
  const propeller = new Group()
  propeller.position.set(0, 0.36, -0.6)
  content.add(propeller)
  const hub = add(propeller, c.geo(new CylinderGeometry(0.035, 0.035, 0.08, 10)), ink)
  hub.rotation.x = Math.PI / 2
  const bladeGeometry = c.geo(new BoxGeometry(0.055, 0.2, 0.022))
  for (let index = 0; index < 3; index += 1) {
    const angle = (index / 3) * Math.PI * 2
    const blade = add(propeller, bladeGeometry, fin, Math.cos(angle) * 0.1, Math.sin(angle) * 0.1, 0)
    blade.rotation.z = angle
  }

  const panelPositions: readonly (readonly [number, number, number])[] = [
    [0, 0.61, 0.3], [0.2, 0.56, 0.2], [-0.2, 0.56, 0.2], [0.24, 0.5, -0.02],
    [-0.24, 0.5, -0.02], [0.18, 0.6, -0.18], [-0.18, 0.6, -0.18], [0, 0.62, -0.38],
  ]
  const panelGeometry = c.geo(new BoxGeometry(0.14, 0.028, 0.14))
  const pieces: AdventurePieceRig[] = []
  for (let index = 0; index < steps; index += 1) {
    pieces.push(makeAdventurePiece(content, panelGeometry, panelGhost, panelSolid, panelPositions[index]!))
  }

  return {
    pieces,
    update(time, reducedMotion, allDone) {
      if (reducedMotion) {
        propeller.rotation.z = 0
        content.position.y = 0
        panelSolid.emissiveIntensity = 0.45
        return
      }
      if (allDone) {
        propeller.rotation.z = time * 7
        content.position.y = Math.sin(time * 2.2) * 0.035
        panelSolid.emissiveIntensity = 0.55 + (Math.sin(time * 3) + 1) * 0.12
      } else {
        propeller.rotation.z = 0
        content.position.y = 0
        panelSolid.emissiveIntensity = 0.42
      }
    },
  }
}

function buildForestVehicle(content: Group, steps: number, c: ToyResourceCollector): AdventureVehicleBuild {
  const soil = c.mat(makeToyMaterial(SCENE3D_PALETTE.soil, { roughness: 0.72 }))
  const grass = c.mat(makeToyMaterial(SCENE3D_PALETTE.leaf, { roughness: 0.62 }))
  const water = c.mat(makeToyMaterial(SCENE3D_PALETTE.water, {
    roughness: 0.2,
    transparent: true,
    opacity: 0.72,
    emissive: SCENE3D_PALETTE.water,
    emissiveIntensity: 0.08,
  }))
  const wood = c.mat(makeToyMaterial(0xc09163, { roughness: 0.64, emissive: 0x6b4a2f, emissiveIntensity: 0.14 }))
  const woodGhost = c.mat(makeToyMaterial(0xe0c09a, {
    roughness: 0.5,
    transparent: true,
    opacity: 0.22,
    emissive: 0x9c7a52,
    emissiveIntensity: 0.08,
  }))
  const post = c.mat(makeToyMaterial(SCENE3D_PALETTE.wood, { roughness: 0.66 }))
  const lantern = c.mat(makeToyMaterial(SCENE3D_PALETTE.amber, {
    roughness: 0.3,
    emissive: SCENE3D_PALETTE.amber,
    emissiveIntensity: 0.12,
  }))

  for (const dir of [-1, 1]) {
    add(content, c.geo(new BoxGeometry(1.15, 0.16, 0.42)), soil, 0, 0.08, dir * 0.58)
    add(content, c.geo(new BoxGeometry(1.15, 0.04, 0.42)), grass, 0, 0.18, dir * 0.58)
  }
  add(content, c.geo(new BoxGeometry(1.05, 0.035, 0.68)), water, 0, 0.045, 0)
  const pebbleGeometry = c.geo(new SphereGeometry(0.04, 8, 6))
  for (const [x, z] of [[-0.46, 0.18], [0.44, -0.14], [-0.3, -0.24], [0.36, 0.26]] as const) {
    add(content, pebbleGeometry, soil, x, 0.075, z)
  }
  const lanterns: Mesh[] = []
  for (const z of [-0.4, 0.4]) {
    for (const dir of [-1, 1]) {
      add(content, c.geo(new CylinderGeometry(0.018, 0.024, 0.26, 8)), post, dir * 0.3, 0.31, z)
      lanterns.push(add(content, c.geo(new SphereGeometry(0.055, 10, 8)), lantern, dir * 0.3, 0.48, z))
    }
  }

  const plankDepth = (0.68 / steps) * 0.82
  const plankGeometry = c.geo(new BoxGeometry(0.36, 0.05, plankDepth))
  const pieces: AdventurePieceRig[] = []
  for (let index = 0; index < steps; index += 1) {
    const ratio = (index + 0.5) / steps
    const z = 0.34 - ratio * 0.68
    const y = 0.2 + Math.sin(ratio * Math.PI) * 0.045
    pieces.push(makeAdventurePiece(content, plankGeometry, woodGhost, wood, [0, y, z]))
  }

  return {
    pieces,
    update(time, reducedMotion, allDone) {
      if (reducedMotion) {
        lantern.emissiveIntensity = allDone ? 0.8 : 0.12
        for (const bulb of lanterns) bulb.scale.setScalar(1)
        return
      }
      if (allDone) {
        const pulse = (Math.sin(time * 2.8) + 1) / 2
        lantern.emissiveIntensity = 0.65 + pulse * 0.3
        for (const [index, bulb] of lanterns.entries()) {
          bulb.scale.setScalar(0.92 + pulse * 0.14 + Math.sin(time * 3 + index) * 0.03)
        }
      } else {
        lantern.emissiveIntensity = 0.12
        for (const bulb of lanterns) bulb.scale.setScalar(1)
      }
    },
  }
}

function buildSpaceVehicle(content: Group, steps: number, c: ToyResourceCollector): AdventureVehicleBuild {
  const white = c.mat(makeToyMaterial(0xf2efe7, { roughness: 0.4, metalness: 0.04 }))
  const red = c.mat(makeToyMaterial(SCENE3D_PALETTE.coral, { roughness: 0.45 }))
  const redGhost = c.mat(makeToyMaterial(SCENE3D_PALETTE.coral, {
    roughness: 0.45,
    transparent: true,
    opacity: 0.2,
    emissive: SCENE3D_PALETTE.coral,
    emissiveIntensity: 0.1,
  }))
  const whiteGhost = c.mat(makeToyMaterial(0xf2efe7, { roughness: 0.45, transparent: true, opacity: 0.2 }))
  const glass = c.mat(makeToyMaterial(SCENE3D_PALETTE.sky, {
    roughness: 0.2,
    metalness: 0.1,
    emissive: SCENE3D_PALETTE.sky,
    emissiveIntensity: 0.25,
  }))
  const lavender = c.mat(makeToyMaterial(SCENE3D_PALETTE.lavender, { roughness: 0.45, metalness: 0.08 }))
  const flame = c.mat(makeToyMaterial(SCENE3D_PALETTE.amber, {
    roughness: 0.3,
    transparent: true,
    opacity: 0.35,
    emissive: SCENE3D_PALETTE.amber,
    emissiveIntensity: 0.2,
  }))

  add(content, c.geo(new CylinderGeometry(0.15, 0.19, 0.5, 18)), white, 0, 0.42, 0)
  add(content, c.geo(new ConeGeometry(0.17, 0.24, 18)), red, 0, 0.79, 0)
  add(content, c.geo(new TorusGeometry(0.055, 0.016, 8, 18)), lavender, 0, 0.5, 0.165)
  const windowGlass = add(content, c.geo(new CylinderGeometry(0.05, 0.05, 0.02, 14)), glass, 0, 0.5, 0.17)
  windowGlass.rotation.x = Math.PI / 2
  add(content, c.geo(new CylinderGeometry(0.2, 0.23, 0.06, 18)), lavender, 0, 0.15, 0)
  const flameGroup = new Group()
  flameGroup.position.set(0, 0.13, 0)
  content.add(flameGroup)
  const outerFlame = add(flameGroup, c.geo(new ConeGeometry(0.09, 0.22, 12)), flame, 0, -0.11, 0)
  outerFlame.rotation.x = Math.PI

  const panelGeometry = c.geo(new BoxGeometry(0.22, 0.15, 0.035))
  const pieces: AdventurePieceRig[] = []
  for (let index = 0; index < steps; index += 1) {
    const angle = (index / steps) * Math.PI * 2
    const radius = 0.28
    const y = 0.36 + (index % 2) * 0.17
    const isRed = index % 2 === 0
    pieces.push(makeAdventurePiece(
      content,
      panelGeometry,
      isRed ? redGhost : whiteGhost,
      isRed ? red : white,
      [Math.cos(angle) * radius, y, Math.sin(angle) * radius],
      [0, Math.PI / 2 - angle, 0],
    ))
  }

  return {
    pieces,
    update(time, reducedMotion, allDone) {
      if (reducedMotion) {
        content.position.y = 0
        flame.opacity = allDone ? 0.85 : 0.35
        flame.emissiveIntensity = allDone ? 0.65 : 0.2
        flameGroup.scale.setScalar(1)
        return
      }
      if (allDone) {
        content.position.y = Math.sin(time * 2.1) * 0.04
        const pulse = (Math.sin(time * 8) + 1) / 2
        flame.opacity = 0.78 + pulse * 0.12
        flame.emissiveIntensity = 0.55 + pulse * 0.25
        flameGroup.scale.set(0.92 + pulse * 0.12, 0.88 + pulse * 0.22, 0.92 + pulse * 0.12)
      } else {
        content.position.y = 0
        flame.opacity = 0.35
        flame.emissiveIntensity = 0.2
        flameGroup.scale.setScalar(1)
      }
    },
  }
}

/**
 * Build the 3D vehicle assembly stage used by the 5-minute micro adventure.
 * `totalSteps` is clamped to 1..8 pieces; each completed step pops one solid piece in over its translucent ghost.
 * @param theme - Reward theme selecting the submarine, bridge or rocket assembly.
 * @param totalSteps - Number of assembly pieces to create, clamped to 1..8.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns A vehicle rig with `setCompleted` and frame updater hooks.
 */
export function buildAdventureVehicle(
  theme: DioramaTheme,
  totalSteps: number,
  collector: ToyResourceCollector,
): AdventureVehicleRig {
  const group = new Group()
  group.name = `adventure-vehicle-${theme}`
  const steps = Math.min(8, Math.max(1, Math.round(Number.isFinite(totalSteps) ? totalSteps : 1)))
  const content = new Group()
  content.name = `adventure-vehicle-content-${theme}`
  group.add(content)
  const built = theme === 'ocean'
    ? buildOceanVehicle(content, steps, collector)
    : theme === 'forest'
      ? buildForestVehicle(content, steps, collector)
      : buildSpaceVehicle(content, steps, collector)
  built.pieces.forEach((piece, index) => {
    piece.ghost.userData = { ...piece.ghost.userData, adventurePiece: index, adventurePieceGhost: true }
    piece.solid.userData = { ...piece.solid.userData, adventurePiece: index, adventurePieceSolid: true }
  })
  const state = { completed: 0, lastTime: 0 }

  return {
    group,
    setCompleted(count) {
      const next = Math.min(steps, Math.max(0, Math.round(Number.isFinite(count) ? count : 0)))
      for (let index = 0; index < built.pieces.length; index += 1) {
        const piece = built.pieces[index]!
        const done = index < next
        piece.ghost.visible = !done
        piece.solid.visible = done
        if (done && index >= state.completed) piece.pop = 1
        if (!done) piece.pop = 0
      }
      state.completed = next
    },
    update(time, reducedMotion) {
      const dt = Math.max(0, Math.min(0.1, time - state.lastTime))
      state.lastTime = time
      for (const piece of built.pieces) {
        piece.pop = reducedMotion ? 0 : Math.max(0, piece.pop - dt * 3.2)
        piece.group.scale.setScalar(1 + piece.pop * 0.28)
      }
      built.update(time, reducedMotion, state.completed >= steps)
    },
  }
}
