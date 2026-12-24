/** Procedural low-poly 3D growth-diorama bases and twelve collectible models built with Three.js. */
import { Group, Mesh, type BufferGeometry, type Material } from 'three'
import type { RewardTheme } from '../../rewards/schema.ts'
import { SCENE3D_PALETTE as P, type ToyResourceCollector } from './materials.ts'
import { glowMat, makeGeo, makeGroup, makeMats, placeParts, tagTree, type PartSpec, type Vec3 } from './primitives.ts'

/** Reward theme that selects a diorama base and its collectible item set. */
export type DioramaTheme = RewardTheme

/** Identifier for one of the twelve procedural collectible models. */
export type DioramaItemId =
  | 'shell' | 'otter' | 'turtle' | 'whale'
  | 'sprout' | 'fox' | 'pond' | 'newSprout'
  | 'planet' | 'rocket' | 'saturn' | 'probe'

/** Position of one editable placement slot on a diorama base. */
export interface DioramaSlotPosition { slot: number; x: number; y: number; z: number }

/** Animated collectible model rig returned by {@link buildDioramaItem}. */
export interface DioramaItemRig { group: Group; update(time: number, highlighted: boolean): void }

/** Animated remember-starlight decoration returned by {@link buildRememberStarlight}. */
export interface DioramaStarlightRig { group: Group; update(time: number, reducedMotion: boolean): void }

/** Identifier for one of the three mini subject landmarks around the diorama rim. */
export type DioramaLandmarkId = 'math' | 'chinese' | 'english'

/** Animated rig for the three mini subject landmarks. */
export interface DioramaLandmarksRig { group: Group; update(time: number, reducedMotion: boolean): void }

/** Animated rig for the parent-child agreement memorial banner. */
export interface DioramaAgreementRig { group: Group; update(time: number, reducedMotion: boolean): void }

/** Animated rig for the 5-minute micro adventure vehicle assembly stage. */
export interface AdventureVehicleRig {
  group: Group
  setCompleted(count: number): void
  update(time: number, reducedMotion: boolean): void
}

const SLOT_COUNT = 8
const SLOT_RADIUS = 1.24
const HPI = Math.PI / 2

function createRingSlots(y: number): readonly DioramaSlotPosition[] {
  return Array.from({ length: SLOT_COUNT }, (_, slot) => {
    const angle = (slot / SLOT_COUNT) * Math.PI * 2
    return { slot, x: Math.round(Math.cos(angle) * SLOT_RADIUS * 1000) / 1000, y, z: Math.round(Math.sin(angle) * SLOT_RADIUS * 1000) / 1000 }
  })
}

/** Eight evenly spaced placement anchors for each theme, all on the diorama's walkable surface. */
export const DIORAMA_SLOTS: Record<DioramaTheme, readonly DioramaSlotPosition[]> = {
  ocean: createRingSlots(0.13), forest: createRingSlots(0.17), space: createRingSlots(0.14),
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

const dioramaGroundY = (theme: DioramaTheme): number => DIORAMA_SLOTS[theme][0]!.y

function buildOceanBase(group: Group, c: ToyResourceCollector): void {
  const m = makeMats(c, {
    sand: [P.sand, 0.72, 0.02], wetSand: [0xd8ba8c, 0.68, 0.02], coral: [P.coral, 0.5], pearl: [P.pearl, 0.42], stone: [P.stone, 0.6], leaf: [P.leaf, 0.55],
    water: glowMat(P.water, 0.08, { roughness: 0.18, metalness: 0.02, transparent: true, opacity: 0.42 }),
    foam: [P.cream, { roughness: 0.4, transparent: true, opacity: 0.7 }],
  })
  placeParts(group, c, [
    { geo: ['cyl', 1.8, 2.02, 0.2, 28], mat: m.sand, pos: [0, -0.1, 0] },
    { geo: ['sph', 1.62, 22, 14], mat: m.wetSand, scale: [1, 0.12, 1] },
    { geo: ['cyl', 1.66, 1.66, 0.06, 32], mat: m.water, pos: [0, 0.1, 0] },
    { geo: ['tor', 0.82, 0.012, 6, 28], mat: m.foam, pos: [0, 0.135, 0], rot: [HPI, 0, 0] },
    { geo: ['tor', 1.28, 0.01, 6, 32], mat: m.foam, pos: [0, 0.135, 0], rot: [HPI, 0, 0], scale: [1, 0.82, 1] },
    ...([[1.58, 0.1, 0.32, 0.16], [-1.52, 0.1, 0.52, 0.13], [0.42, 0.1, -1.62, 0.14], [-0.68, 0.1, -1.52, 0.11]] as const)
      .map(([x, y, z, r]): PartSpec => ({ geo: ['sph', r, 12, 10], mat: m.coral, pos: [x, y + r * 0.5, z], scale: [1.15, 0.85, 1] })),
    { geo: ['sph', 0.1, 10, 8], mat: m.stone, pos: [1.46, 0.12, -0.52] },
    { geo: ['sph', 0.085, 10, 8], mat: m.pearl, pos: [-1.46, 0.12, -0.62] },
    ...([[1.35, 0.9], [-1.25, 1.0], [-1.15, -1.15]] as const)
      .map(([x, z]): PartSpec => ({ geo: ['cone', 0.055, 0.3, 8], mat: m.leaf, pos: [x, 0.2, z], rot: [0, 0, x > 0 ? 0.18 : -0.18] })),
  ])
}

function buildForestBase(group: Group, c: ToyResourceCollector): void {
  const m = makeMats(c, {
    soil: [P.soil, 0.74, 0.02], wood: [P.wood, 0.66, 0.02], grass: [P.leaf, 0.66, 0.02], grassLight: [P.mint, 0.62, 0.02], stone: [P.stone, 0.58],
    water: glowMat(P.water, 0.08, { roughness: 0.16, metalness: 0.02, transparent: true, opacity: 0.78 }),
  })
  const streamGeo = makeGeo(c, ['sph', 0.3, 14, 10])
  placeParts(group, c, [
    { geo: ['cyl', 1.8, 1.32, 0.4, 24], mat: m.soil, pos: [0, -0.24, 0] },
    { geo: ['cone', 1.3, 0.52, 20], mat: m.wood, pos: [0, -0.68, 0], rot: [Math.PI, 0, 0] },
    { geo: ['cyl', 1.8, 1.78, 0.16, 26], mat: m.grass, pos: [0, 0.03, 0] },
    { geo: ['cyl', 1.68, 1.68, 0.03, 26], mat: m.grassLight, pos: [0, 0.12, 0] },
    ...([[-1.38, 0.15, 0.18, 1.35], [-0.7, 0.15, -0.12, 1.3], [0.02, 0.15, 0.14, 1.25], [0.72, 0.15, -0.1, 1.3], [1.4, 0.15, 0.24, 1.35]] as const)
      .map(([x, y, z, len]): PartSpec => ({ geo: streamGeo, mat: m.water, pos: [x, y, z], scale: [0.85, 0.07, len], rot: [0, x < -0.3 ? 0.4 : x > 0.3 ? -0.4 : 0, 0] })),
    ...([[-1.05, 0.17, 0.58, 0.07], [-0.42, 0.17, -0.58, 0.055], [0.34, 0.17, 0.62, 0.065], [1.02, 0.17, -0.56, 0.06], [1.52, 0.17, 0.72, 0.05]] as const)
      .map(([x, y, z, r]): PartSpec => ({ geo: ['sph', r, 10, 8], mat: m.stone, pos: [x, y, z], scale: [1.15, 0.7, 0.95] })),
    ...([[-1.56, -0.5, 0.16], [1.56, -0.62, 0.14], [0.1, -1.6, 0.12]] as const)
      .map(([x, z, s]): PartSpec => ({ geo: ['sph', s, 12, 10], mat: m.grassLight, pos: [x, 0.16 + s * 0.55, z], scale: [1.2, 0.85, 1.1] })),
  ])
}

function buildSpaceBase(group: Group, c: ToyResourceCollector): void {
  const m = makeMats(c, {
    asteroid: [P.stone, 0.62, 0.04], asteroidLight: [P.lavender, 0.58, 0.04], crater: [P.night, 0.7, 0.02],
    dust: glowMat(P.starlight, 0.25, { roughness: 0.4, metalness: 0.08 }),
  })
  placeParts(group, c, [
    { geo: ['dod', 1.86, 0], mat: m.asteroid, pos: [0, -0.2, 0], scale: [1, 0.18, 1] },
    { geo: ['ico', 1.5, 1], mat: m.asteroidLight, pos: [0, -0.08, 0], scale: [1, 0.1, 1] },
    ...([[0.52, 0.09, 0.44, 0.26], [-0.66, 0.09, -0.32, 0.2], [0.18, 0.09, -0.78, 0.18], [-0.5, 0.09, 0.62, 0.16]] as const)
      .map(([x, y, z, r]): PartSpec => ({ geo: ['sph', r, 14, 10], mat: m.crater, pos: [x, y, z], scale: [1.1, 0.06, 1.1] })),
    ...([[2.02, 0.42, 0.34, 0.12], [-1.78, 0.62, 1.04, 0.1], [-1.94, 0.34, -0.88, 0.14], [1.18, 0.74, -1.68, 0.09], [1.58, 0.28, 1.42, 0.08]] as const)
      .map(([x, y, z, r]): PartSpec => ({ geo: ['ico', r, 0], mat: r > 0.1 ? m.asteroid : m.asteroidLight, pos: [x, y, z], rot: [x, y, z] })),
    ...([[2.24, 0.76, -0.46], [-1.28, 0.9, -1.5], [-2.18, 0.56, 0.28]] as const)
      .map((pos): PartSpec => ({ geo: ['oct', 0.045, 0], mat: m.dust, pos })),
  ])
}

const BASE_BUILDERS: Record<DioramaTheme, (group: Group, c: ToyResourceCollector) => void> = {
  ocean: buildOceanBase, forest: buildForestBase, space: buildSpaceBase,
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
  BASE_BUILDERS[theme](group, collector)
  const ringGeo = makeGeo(collector, ['tor', 0.17, 0.022, 8, 24])
  const { ring } = makeMats(collector, { ring: glowMat(P.starlight, 0.5, { transparent: true, opacity: 0.85 }) })
  placeParts(group, collector, DIORAMA_SLOTS[theme].map(slot => ({
    geo: ringGeo, mat: ring, pos: [slot.x, slot.y + 0.005, slot.z], rot: [HPI, 0, 0],
    visible: false, name: `diorama-slot-${slot.slot}`, userData: { dioramaSlot: slot.slot },
  })))
  return group
}

type ItemBuilder = (content: Group, c: ToyResourceCollector) => (time: number, highlighted: boolean) => void

function buildShell(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, { pearl: glowMat(P.pearl, 0.12, { roughness: 0.3, metalness: 0.12 }), coral: [P.coral, 0.42], cream: [P.cream, 0.45] })
  const ribGeo = makeGeo(c, ['sph', 0.1, 12, 10])
  let pearlBall!: Mesh
  placeParts(content, c, [
    { geo: ['sph', 0.11, 14, 12], mat: m.coral, pos: [0, 0.1, -0.16], scale: [1.3, 0.75, 0.9] },
    ...Array.from({ length: 5 }, (_, i): PartSpec => {
      const a = ((i - 2) / 2) * 0.72
      return { geo: ribGeo, mat: i % 2 === 0 ? m.pearl : m.cream, pos: [Math.sin(a) * 0.26, 0.11 + Math.cos(a) * 0.02, -0.06 + Math.cos(a) * 0.26], rot: [-0.12, -a, 0], scale: [0.72, 0.34, 1.9] }
    }),
    { geo: ['sph', 0.06, 12, 10], mat: m.pearl, pos: [0, 0.17, -0.1], ref: mesh => { pearlBall = mesh } },
  ])
  return (time: number) => {
    content.rotation.y = Math.sin(time * 0.8) * 0.12
    content.position.y = Math.sin(time * 1.8) * 0.012
    pearlBall.position.y = 0.17 + Math.sin(time * 2) * 0.015
  }
}

function buildOtter(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, { fur: [0xb57f54, 0.58, 0.02], darkFur: [0x8e5f3d, 0.6, 0.02], cream: [P.cream, 0.55], stone: [P.stone, 0.55, 0.05], ink: [P.ink, 0.25, 0.1] })
  let head!: Mesh, pebble!: Mesh
  placeParts(content, c, [
    { geo: ['cap', 0.19, 0.16, 10, 18], mat: m.fur, pos: [0, 0.3, 0], scale: [1, 1, 0.92] },
    { geo: ['sph', 0.17, 16, 14], mat: m.cream, pos: [0, 0.3, 0.09], scale: [0.95, 1.1, 0.62] },
    { geo: ['sph', 0.17, 18, 16], mat: m.fur, pos: [0, 0.55, 0.02], scale: [1.08, 0.96, 0.98], ref: mesh => { head = mesh } },
    { geo: ['sph', 0.1, 14, 12], mat: m.cream, pos: [0, 0.52, 0.14], scale: [1.15, 0.82, 0.75] },
    { geo: ['sph', 0.06, 10, 8], mat: m.darkFur, pos: [0.13, 0.67, -0.01], mirrorX: true },
    { geo: ['sph', 0.032, 8, 8], mat: m.cream, pos: [0.13, 0.67, 0.03], mirrorX: true },
    { geo: ['sph', 0.026, 8, 8], mat: m.ink, pos: [0.07, 0.58, 0.155], mirrorX: true },
    { geo: ['sph', 0.03, 8, 8], mat: m.ink, pos: [0, 0.54, 0.2] },
    { geo: ['sph', 0.085, 12, 10], mat: m.stone, pos: [0, 0.31, 0.21], scale: [1.1, 0.9, 0.85], ref: mesh => { pebble = mesh } },
    { geo: ['sph', 0.05, 10, 8], mat: m.darkFur, pos: [0.11, 0.31, 0.21], mirrorX: true },
    { geo: ['cap', 0.07, 0.2, 8, 12], mat: m.darkFur, pos: [0, 0.16, -0.2], rot: [1.2, 0, 0] },
    { geo: ['sph', 0.07, 10, 8], mat: m.darkFur, pos: [0.13, 0.07, 0.08], scale: [1, 0.6, 1.3], mirrorX: true },
  ])
  return (time: number) => {
    content.rotation.y = Math.sin(time * 0.9) * 0.14
    content.position.y = Math.sin(time * 2) * 0.015
    head.rotation.z = Math.sin(time * 1.6) * 0.04
    pebble.position.y = 0.31 + Math.sin(time * 2.4) * 0.008
  }
}

function buildTurtle(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, { shell: [0x799f6a, 0.5], shellLight: [0xa4c186, 0.48], skin: [0x9bbd7a, 0.55], ink: [P.ink, 0.25, 0.1] })
  const spotGeo = makeGeo(c, ['sph', 0.07, 10, 8]), flipperGeo = makeGeo(c, ['sph', 0.09, 10, 8])
  let head!: Mesh
  const flippers: Mesh[] = []
  placeParts(content, c, [
    { geo: ['sph', 0.24, 18, 12, 0, Math.PI * 2, 0, HPI], mat: m.shell, pos: [0, 0.13, 0], scale: [1.15, 0.85, 1] },
    { geo: ['sph', 0.23, 16, 12], mat: m.skin, pos: [0, 0.12, 0], scale: [1.1, 0.35, 0.95] },
    ...([[0, 0], [0.13, 0.09], [-0.12, -0.08]] as const).map(([x, z]): PartSpec => ({ geo: spotGeo, mat: m.shellLight, pos: [x, 0.3, z], scale: [1.1, 0.35, 1.1] })),
    { geo: ['sph', 0.12, 16, 14], mat: m.skin, pos: [0, 0.17, 0.29], scale: [1.05, 0.95, 1.08], ref: mesh => { head = mesh } },
    { geo: ['sph', 0.024, 8, 8], mat: m.ink, pos: [0.055, 0.21, 0.385], mirrorX: true },
    { geo: flipperGeo, mat: m.skin, pos: [0.27, 0.1, 0.14], scale: [1.4, 0.35, 0.8], rot: [0, 0.45, 0], mirrorX: true, ref: mesh => flippers.push(mesh) },
    { geo: flipperGeo, mat: m.skin, pos: [0.25, 0.1, -0.17], scale: [1.15, 0.32, 0.7], rot: [0, -0.35, 0], mirrorX: true },
    { geo: ['cone', 0.05, 0.14, 8], mat: m.skin, pos: [0, 0.11, -0.27], rot: [-HPI, 0, 0] },
  ])
  return (time: number) => {
    content.position.y = Math.sin(time * 1.7) * 0.02
    content.rotation.y = Math.sin(time * 0.7) * 0.12
    head.position.y = 0.17 + Math.sin(time * 1.7 + 0.6) * 0.012
    for (const [i, flipper] of flippers.entries()) flipper.rotation.z = Math.sin(time * 2.4 + i) * 0.14
  }
}

function buildWhale(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, {
    body: [0x7ea9b9, 0.45, 0.04], belly: [0xcce1df, 0.5], fin: [0x6997a9, 0.5], ink: [0x335269, 0.25, 0.1],
    spout: glowMat(P.sky, 0.3, { roughness: 0.25, metalness: 0.05, transparent: true, opacity: 0.85 }),
  })
  const flukeGeo = makeGeo(c, ['sph', 0.08, 10, 8])
  placeParts(content, c, [
    { geo: ['sph', 0.26, 20, 16], mat: m.body, pos: [0, 0.22, 0], scale: [0.95, 0.9, 1.4] },
    { geo: ['sph', 0.23, 16, 12], mat: m.belly, pos: [0, 0.15, 0.03], scale: [0.85, 0.55, 1.3] },
    { geo: ['sph', 0.1, 10, 8], mat: m.fin, pos: [0, 0.28, -0.34], scale: [1.7, 0.28, 0.8], rot: [-0.35, 0, 0] },
    { geo: flukeGeo, mat: m.fin, pos: [0.15, 0.34, -0.4], scale: [1.2, 0.25, 0.7], rot: [0, 0.5, 0], mirrorX: true },
    { geo: flukeGeo, mat: m.fin, pos: [0.25, 0.16, 0.08], scale: [1.4, 0.3, 0.7], rot: [0, 0, 0.4], mirrorX: true },
    { geo: ['sph', 0.026, 8, 8], mat: m.ink, pos: [0.16, 0.27, 0.27], mirrorX: true },
  ])
  const spout = makeGroup(content, [0, 0.46, 0.04])
  const [, jetLeft, jetRight, jetTop] = placeParts(spout, c, [
    { geo: ['sph', 0.045, 8, 8], mat: m.spout },
    { geo: ['sph', 0.035, 8, 8], mat: m.spout, pos: [0.07, 0.06, 0], mirrorX: true },
    { geo: ['sph', 0.032, 8, 8], mat: m.spout, pos: [0, 0.13, 0] },
  ])
  return (time: number) => {
    content.position.y = Math.sin(time * 1.6) * 0.025
    content.rotation.y = Math.sin(time * 0.6) * 0.12
    const pulse = (Math.sin(time * 2.6) + 1) / 2
    spout.scale.setScalar(0.75 + pulse * 0.45)
    jetLeft!.position.y = jetRight!.position.y = 0.05 + pulse * 0.05
    jetTop!.position.y = 0.11 + pulse * 0.09
  }
}

function buildSprout(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, { soil: [P.soil, 0.72], stem: [0x7b9961, 0.55], leaf: [0xa8bb83, 0.52], bud: [P.mint, 0.45] })
  placeParts(content, c, [
    { geo: ['sph', 0.18, 14, 10], mat: m.soil, pos: [0, 0.06, 0], scale: [1.2, 0.42, 1.2] },
    { geo: ['cyl', 0.025, 0.035, 0.26, 10], mat: m.stem, pos: [0, 0.2, 0] },
    { geo: ['sph', 0.045, 10, 8], mat: m.bud, pos: [0, 0.38, 0] },
  ])
  const leftPivot = makeGroup(content, [0, 0.31, 0]), rightPivot = makeGroup(content, [0, 0.32, 0])
  placeParts(leftPivot, c, [{ geo: ['sph', 0.12, 14, 10], mat: m.leaf, pos: [-0.14, 0.04, 0], scale: [1.5, 0.35, 0.8], rot: [0, 0, 0.35] }])
  placeParts(rightPivot, c, [{ geo: ['sph', 0.12, 14, 10], mat: m.leaf, pos: [0.14, 0.04, 0], scale: [1.5, 0.35, 0.8], rot: [0, 0, -0.35] }])
  return (time: number) => {
    content.position.y = Math.sin(time * 1.8) * 0.012
    leftPivot.rotation.z = Math.sin(time * 1.6) * 0.08
    rightPivot.rotation.z = -leftPivot.rotation.z
  }
}

function buildFox(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, { orange: [0xd98c4a, 0.54, 0.03], deepOrange: [0xc37438, 0.56, 0.03], cream: [0xf8edd8, 0.52, 0.02], pink: [0xf1c2aa, 0.55], ink: [0x3e2f26, 0.25, 0.1] })
  let head!: Mesh
  placeParts(content, c, [
    { geo: ['cap', 0.17, 0.14, 10, 16], mat: m.orange, pos: [0, 0.24, 0], scale: [1, 1, 0.95] },
    { geo: ['sph', 0.13, 14, 12], mat: m.cream, pos: [0, 0.24, 0.09], scale: [0.85, 1.05, 0.6] },
    { geo: ['sph', 0.17, 18, 16], mat: m.orange, pos: [0, 0.46, 0.02], scale: [1.06, 0.95, 0.96], ref: mesh => { head = mesh } },
    { geo: ['sph', 0.09, 14, 12], mat: m.cream, pos: [0, 0.42, 0.15], scale: [1.1, 0.75, 0.8] },
    { geo: ['sph', 0.028, 8, 8], mat: m.ink, pos: [0, 0.45, 0.22] },
    { geo: ['sph', 0.024, 8, 8], mat: m.ink, pos: [0.07, 0.5, 0.15], mirrorX: true },
    { geo: ['cone', 0.075, 0.19, 12], mat: m.orange, pos: [0.11, 0.61, -0.01], rot: [0, 0, -0.22], mirrorX: true },
    { geo: ['cone', 0.045, 0.13, 10], mat: m.pink, pos: [0.11, 0.6, 0.03], rot: [0, 0, -0.22], mirrorX: true },
    { geo: ['sph', 0.05, 10, 8], mat: m.cream, pos: [0.09, 0.24, 0.15], scale: [0.9, 0.8, 0.9], mirrorX: true },
    { geo: ['sph', 0.06, 10, 8], mat: m.deepOrange, pos: [0.09, 0.06, 0.05], scale: [1, 0.6, 1.3], mirrorX: true },
  ])
  const tailPivot = makeGroup(content, [0.1, 0.17, -0.14])
  placeParts(tailPivot, c, [
    { geo: ['cap', 0.075, 0.22, 8, 12], mat: m.deepOrange, pos: [0.06, 0.08, -0.1], rot: [0.85, 0.3, -0.35] },
    { geo: ['sph', 0.075, 10, 8], mat: m.cream, pos: [0.12, 0.2, -0.2] },
  ])
  return (time: number) => {
    content.position.y = Math.sin(time * 1.9) * 0.014
    content.rotation.y = Math.sin(time * 0.7) * 0.1
    tailPivot.rotation.y = Math.sin(time * 2.2) * 0.25
    head.rotation.z = Math.sin(time * 1.3) * 0.03
  }
}

function buildPond(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, {
    shell: [0x8aa86f, 0.52], shellTrim: [0xd5e2b5, 0.48], skin: [0xb4ca8e, 0.55],
    stone: [P.stone, 0.6], pad: [0x7fa36e, 0.55], flower: [P.cream, 0.4], ink: [0x3d5946, 0.25, 0.1],
  })
  const spotGeo = makeGeo(c, ['sph', 0.055, 10, 8])
  const turtle = makeGroup(content, [-0.05, 0, 0])
  let head!: Mesh
  placeParts(turtle, c, [
    { geo: ['sph', 0.22, 14, 10], mat: m.stone, pos: [0, 0.06, 0], scale: [1.25, 0.35, 1.1] },
    { geo: ['sph', 0.19, 16, 12, 0, Math.PI * 2, 0, HPI], mat: m.shell, pos: [0, 0.19, 0], scale: [1.1, 0.85, 1] },
    { geo: ['sph', 0.18, 14, 10], mat: m.skin, pos: [0, 0.18, 0], scale: [1.05, 0.32, 0.92] },
    ...([[0, 0], [0.09, 0.07], [-0.1, -0.06]] as const).map(([x, z]): PartSpec => ({ geo: spotGeo, mat: m.shellTrim, pos: [x, 0.33, z], scale: [1.1, 0.3, 1.1] })),
    { geo: ['sph', 0.095, 14, 12], mat: m.skin, pos: [0, 0.24, 0.2], ref: mesh => { head = mesh } },
    { geo: ['sph', 0.02, 8, 8], mat: m.ink, pos: [0.04, 0.27, 0.28], mirrorX: true },
    { geo: ['sph', 0.055, 10, 8], mat: m.skin, pos: [0.16, 0.16, 0.06], scale: [1.3, 0.4, 0.8], mirrorX: true },
  ])
  const [pad, flower] = placeParts(content, c, [
    { geo: ['cyl', 0.13, 0.13, 0.02, 14], mat: m.pad, pos: [0.27, 0.04, 0.17] },
    { geo: ['sph', 0.035, 10, 8], mat: m.flower, pos: [0.27, 0.07, 0.17], scale: [1, 0.7, 1] },
  ])
  return (time: number) => {
    content.position.y = Math.sin(time * 1.7) * 0.014
    content.rotation.y = Math.sin(time * 0.75) * 0.1
    head.position.y = 0.24 + Math.sin(time * 2) * 0.012
    pad!.rotation.y = flower!.rotation.y = time * 0.25
  }
}

function buildNewSprout(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, {
    wood: [P.wood, 0.62], leaf: glowMat(P.leaf, 0.3, { roughness: 0.48 }),
    mint: glowMat(P.mint, 0.42, { roughness: 0.42 }), sparkle: glowMat(P.amber, 0.5, { roughness: 0.25, metalness: 0.1 }),
  })
  const sparkleGeo = makeGeo(c, ['oct', 0.045, 0])
  const sparklePos: readonly Vec3[] = [[0.24, 0.54, 0.05], [-0.22, 0.5, -0.08], [0.04, 0.68, 0.02]]
  const [, canopy, leftCanopy, rightCanopy, topCanopy, ...sparkles] = placeParts(content, c, [
    { geo: ['cyl', 0.07, 0.1, 0.28, 12], mat: m.wood, pos: [0, 0.17, 0] },
    { geo: ['sph', 0.2, 16, 14], mat: m.mint, pos: [0, 0.42, 0], scale: [1.08, 0.95, 1] },
    { geo: ['sph', 0.14, 14, 12], mat: m.leaf, pos: [-0.14, 0.36, 0.02] },
    { geo: ['sph', 0.14, 14, 12], mat: m.leaf, pos: [0.14, 0.37, -0.01] },
    { geo: ['sph', 0.11, 12, 10], mat: m.mint, pos: [0, 0.56, 0] },
    ...sparklePos.map((pos): PartSpec => ({ geo: sparkleGeo, mat: m.sparkle, pos })),
  ])
  return (time: number, highlighted: boolean) => {
    const pulse = 0.5 + Math.sin(time * 2.2) * 0.25
    content.position.y = Math.sin(time * 1.5) * 0.016
    content.rotation.y = Math.sin(time * 0.6) * 0.1
    m.mint.emissiveIntensity = (highlighted ? 0.65 : 0.4) + pulse * 0.25
    m.leaf.emissiveIntensity = (highlighted ? 0.5 : 0.28) + pulse * 0.16
    m.sparkle.emissiveIntensity = 0.4 + pulse * 0.4
    canopy!.scale.setScalar(1 + pulse * 0.04)
    leftCanopy!.scale.setScalar(1 + pulse * 0.05)
    rightCanopy!.scale.setScalar(1 + pulse * 0.05)
    topCanopy!.scale.setScalar(1 + pulse * 0.06)
    for (const [i, mesh] of sparkles.entries()) {
      mesh.rotation.y = time * (1.4 + i * 0.3)
      mesh.position.y = sparklePos[i]![1] + Math.sin(time * 2.6 + i) * 0.02
    }
  }
}

function buildPlanet(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, {
    sand: [P.sand, 0.55, 0.02], coral: [P.coral, 0.5], sky: [P.sky, 0.48],
    moon: [P.cream, { roughness: 0.42, emissive: P.starlight, emissiveIntensity: 0.2 }],
  })
  const [planet] = placeParts(content, c, [{ geo: ['sph', 0.24, 22, 18], mat: m.sand, pos: [0, 0.3, 0] }])
  placeParts(planet!, c, [
    { geo: ['tor', 0.243, 0.024, 8, 28], mat: m.coral, pos: [0, 0.02, 0], rot: [HPI, 0, 0] },
    { geo: ['tor', 0.228, 0.018, 8, 26], mat: m.sky, pos: [0, -0.1, 0], rot: [HPI, 0, 0] },
    { geo: ['sph', 0.075, 10, 8], mat: m.sky, pos: [0, 0.21, 0], scale: [1, 0.35, 1] },
  ])
  const moonOrbit = makeGroup(content, [0, 0.3, 0])
  placeParts(moonOrbit, c, [{ geo: ['sph', 0.06, 12, 10], mat: m.moon, pos: [0.38, 0.04, 0] }])
  return (time: number) => {
    content.position.y = Math.sin(time * 1.7) * 0.018
    planet!.rotation.y = time * 0.25
    moonOrbit.rotation.y = time * 0.8
    moonOrbit.rotation.x = 0.25
  }
}

function buildRocket(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, {
    white: [0xf2efe7, 0.4, 0.04], red: [P.coral, 0.45], lavender: [P.lavender, 0.42, 0.08],
    glass: glowMat(P.sky, 0.25, { roughness: 0.2, metalness: 0.1 }),
    flame: glowMat(P.amber, 0.6, { roughness: 0.3, transparent: true, opacity: 0.9 }),
    flameCore: [P.cream, { roughness: 0.3, transparent: true, opacity: 0.9, emissive: P.starlight, emissiveIntensity: 0.5 }],
  })
  const finGeo = makeGeo(c, ['box', 0.035, 0.16, 0.13])
  placeParts(content, c, [
    { geo: ['cyl', 0.11, 0.13, 0.34, 16], mat: m.white, pos: [0, 0.28, 0] },
    { geo: ['cone', 0.13, 0.2, 16], mat: m.red, pos: [0, 0.55, 0] },
    { geo: ['tor', 0.06, 0.016, 8, 20], mat: m.lavender, pos: [0, 0.34, 0.12] },
    { geo: ['cyl', 0.052, 0.052, 0.02, 16], mat: m.glass, pos: [0, 0.34, 0.12], rot: [HPI, 0, 0] },
    ...Array.from({ length: 3 }, (_, i): PartSpec => {
      const a = (i / 3) * Math.PI * 2
      return { geo: finGeo, mat: m.red, pos: [Math.cos(a) * 0.15, 0.16, Math.sin(a) * 0.15], rot: [0, -a, 0] }
    }),
  ])
  const flame = makeGroup(content, [0, 0.09, 0])
  placeParts(flame, c, [
    { geo: ['cone', 0.075, 0.18, 12], mat: m.flame, pos: [0, -0.09, 0], rot: [Math.PI, 0, 0] },
    { geo: ['cone', 0.045, 0.12, 10], mat: m.flameCore, pos: [0, -0.06, 0], rot: [Math.PI, 0, 0] },
  ])
  return (time: number) => {
    content.position.y = Math.sin(time * 1.8) * 0.018
    content.rotation.y = Math.sin(time * 0.5) * 0.14
    flame.scale.set(0.9 + Math.sin(time * 9) * 0.08, 0.85 + Math.sin(time * 12) * 0.18, 0.9 + Math.cos(time * 10) * 0.08)
  }
}

function buildSaturn(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, {
    planet: [P.lavender, 0.52, 0.03], band: [P.sand, 0.5],
    ring: glowMat(P.amber, 0.12, { roughness: 0.38, metalness: 0.1 }),
    ringLight: [P.pearl, { roughness: 0.4, metalness: 0.08, transparent: true, opacity: 0.85 }],
  })
  const [planet] = placeParts(content, c, [{ geo: ['sph', 0.2, 20, 16], mat: m.planet, pos: [0, 0.3, 0] }])
  placeParts(planet!, c, [
    { geo: ['tor', 0.202, 0.022, 8, 26], mat: m.band, pos: [0, 0.02, 0], rot: [HPI, 0, 0] },
    { geo: ['tor', 0.19, 0.016, 8, 24], mat: m.band, pos: [0, -0.1, 0], rot: [HPI, 0, 0] },
  ])
  const ringGroup = makeGroup(content, [0, 0.3, 0], [HPI - 0.38, 0, 0.2])
  placeParts(ringGroup, c, [{ geo: ['tor', 0.34, 0.045, 10, 32], mat: m.ring }, { geo: ['tor', 0.43, 0.02, 8, 32], mat: m.ringLight }])
  return (time: number) => {
    content.position.y = Math.sin(time * 1.6) * 0.018
    planet!.rotation.y = time * 0.3
    ringGroup.rotation.z = 0.2 + Math.sin(time * 0.6) * 0.06
  }
}

function buildProbe(content: Group, c: ToyResourceCollector) {
  const m = makeMats(c, {
    cream: [P.cream, 0.42, 0.05], lavender: [P.lavender, 0.45, 0.08], grid: [P.sky, 0.4, 0.1],
    panel: [P.night, { roughness: 0.28, metalness: 0.22, emissive: P.sky, emissiveIntensity: 0.16 }],
    beacon: glowMat(P.amber, 0.5, { roughness: 0.25, metalness: 0.1 }),
  })
  let tip!: Mesh
  placeParts(content, c, [
    { geo: ['box', 0.18, 0.16, 0.18], mat: m.cream, pos: [0, 0.3, 0] },
    { geo: ['box', 0.12, 0.08, 0.02], mat: m.lavender, pos: [0, 0.3, 0.1] },
    { geo: ['cyl', 0.12, 0.06, 0.06, 16], mat: m.lavender, pos: [0, 0.43, 0] },
    { geo: ['cyl', 0.012, 0.012, 0.16, 8], mat: m.grid, pos: [0, 0.52, 0] },
    { geo: ['sph', 0.03, 10, 8], mat: m.beacon, pos: [0, 0.61, 0], ref: mesh => { tip = mesh } },
  ])
  const panelGeo = makeGeo(c, ['box', 0.28, 0.02, 0.2]), gridGeo = makeGeo(c, ['box', 0.27, 0.024, 0.018]), strutGeo = makeGeo(c, ['cyl', 0.015, 0.015, 0.14, 8])
  const wings = ([-1, 1] as const).map(dir => {
    const pivot = makeGroup(content, [dir * 0.09, 0.3, 0])
    placeParts(pivot, c, [
      { geo: strutGeo, mat: m.lavender, pos: [dir * 0.08, 0, 0], rot: [0, 0, HPI] },
      { geo: panelGeo, mat: m.panel, pos: [dir * 0.27, 0, 0] },
      ...([-0.06, 0, 0.06] as const).map((z): PartSpec => ({ geo: gridGeo, mat: m.grid, pos: [dir * 0.27, 0.002, z] })),
    ])
    return pivot
  })
  return (time: number) => {
    content.position.y = Math.sin(time * 1.5) * 0.018
    content.rotation.y = Math.sin(time * 0.55) * 0.16
    tip.scale.setScalar(0.9 + Math.sin(time * 4) * 0.18)
    for (const [i, wing] of wings.entries()) wing.rotation.z = (i === 0 ? -1 : 1) * (0.04 + Math.sin(time * 1.2 + i) * 0.06)
  }
}

const ITEM_BUILDERS: Record<DioramaItemId, ItemBuilder> = {
  shell: buildShell, otter: buildOtter, turtle: buildTurtle, whale: buildWhale,
  sprout: buildSprout, fox: buildFox, pond: buildPond, newSprout: buildNewSprout,
  planet: buildPlanet, rocket: buildRocket, saturn: buildSaturn, probe: buildProbe,
}

/**
 * Build one procedural collectible item rig, tagging every mesh with `userData.dioramaItem`.
 * @param itemId - Which of the twelve collectible models to construct.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns An item rig with its root group and idle animation updater.
 */
export function buildDioramaItem(itemId: DioramaItemId, collector: ToyResourceCollector): DioramaItemRig {
  const group = new Group()
  group.name = `diorama-item-${itemId}`
  const content = makeGroup(group)
  const step = ITEM_BUILDERS[itemId](content, collector)
  tagTree(group, { dioramaItem: itemId })
  return {
    group,
    update(time, highlighted) {
      step(time, highlighted)
      content.scale.setScalar(highlighted ? 1.08 + Math.sin(time * 5) * 0.04 : 1)
    },
  }
}

const STARLIGHT_POSITIONS: Record<DioramaTheme, readonly Vec3[]> = {
  ocean: [[-1.2, 1.15, 0.5], [1.05, 1.3, -0.35], [0.2, 1.55, 0.85], [-0.75, 1.45, -0.8], [1.35, 0.95, 0.8], [-1.35, 0.95, -0.4], [0.35, 1.75, -0.65]],
  forest: [[-1.15, 1.25, 0.45], [1.1, 1.4, -0.3], [0.15, 1.65, 0.8], [-0.7, 1.55, -0.85], [1.3, 1.05, 0.75], [-1.3, 1.05, -0.45], [0.3, 1.85, -0.6]],
  space: [[-1.45, 1.35, 0.65], [1.35, 1.55, -0.5], [0.25, 1.9, 0.95], [-0.85, 1.7, -1.0], [1.55, 1.15, 0.95], [-1.6, 1.1, -0.55], [0.4, 2.05, -0.75]],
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
  const starGeo = makeGeo(collector, ['oct', 0.075, 0]), dotGeo = makeGeo(collector, ['sph', 0.035, 8, 8])
  const m = makeMats(collector, {
    amber: glowMat(P.amber, 0.55, { roughness: 0.25, metalness: 0.1, transparent: true, opacity: 0.92 }),
    star: glowMat(P.starlight, 0.6, { roughness: 0.25, metalness: 0.08, transparent: true, opacity: 0.95 }),
    sky: glowMat(P.sky, 0.45, { roughness: 0.3, metalness: 0.08, transparent: true, opacity: 0.85 }),
  })
  const palette = [m.amber, m.star, m.sky]
  const positions = STARLIGHT_POSITIONS[theme]
  const meshes = placeParts(group, collector, positions.map((pos, i): PartSpec => ({ geo: i % 2 === 0 ? starGeo : dotGeo, mat: palette[i % 3]!, pos })))
  return {
    group,
    update(time, reducedMotion) {
      group.rotation.y = reducedMotion ? 0 : Math.sin(time * 0.35) * 0.12
      for (const [i, mesh] of meshes.entries()) {
        if (reducedMotion) { mesh.position.y = positions[i]![1]; mesh.scale.setScalar(1); mesh.rotation.set(0, 0, 0); continue }
        const phase = i * 0.9
        mesh.position.y = positions[i]![1] + Math.sin(time * 1.4 + phase) * 0.06
        mesh.scale.setScalar(0.85 + Math.sin(time * 2.2 + phase) * 0.15)
        mesh.rotation.y = time * (0.6 + i * 0.12)
      }
    },
  }
}

type LandmarkBuilder = (node: Group, c: ToyResourceCollector) => (time: number, reducedMotion: boolean) => void

function buildMathObservatory(node: Group, c: ToyResourceCollector) {
  const m = makeMats(c, { cream: [P.cream, 0.5], stone: [P.stone, 0.58], sky: [P.sky, 0.4, 0.08], night: [P.night, 0.5, 0.06], star: glowMat(P.amber, 0.55, { roughness: 0.25, metalness: 0.1 }) })
  placeParts(node, c, [
    { geo: ['cyl', 0.2, 0.23, 0.05, 18], mat: m.stone, pos: [0, 0.025, 0] },
    { geo: ['cyl', 0.13, 0.16, 0.15, 16], mat: m.cream, pos: [0, 0.125, 0] },
    { geo: ['sph', 0.16, 16, 12, 0, Math.PI * 2, 0, HPI], mat: m.sky, pos: [0, 0.2, 0], scale: [1, 0.85, 1] },
    { geo: ['tor', 0.155, 0.018, 8, 20], mat: m.night, pos: [0, 0.2, 0], rot: [HPI, 0, 0] },
  ])
  const telescope = makeGroup(node, [0.02, 0.26, 0.02], [-0.9, 0.5, 0])
  const [, , beacon] = placeParts(telescope, c, [
    { geo: ['cyl', 0.032, 0.04, 0.24, 12], mat: m.night, pos: [0, 0.04, 0] },
    { geo: ['cyl', 0.042, 0.042, 0.04, 12], mat: m.cream, pos: [0, 0.16, 0] },
    { geo: ['sph', 0.028, 10, 8], mat: m.star, pos: [0, 0.19, 0] },
  ])
  return (time: number, reducedMotion: boolean) => {
    if (reducedMotion) { telescope.rotation.z = 0; beacon!.scale.setScalar(1); m.star.emissiveIntensity = 0.55; return }
    telescope.rotation.z = Math.sin(time * 0.8) * 0.16
    const pulse = (Math.sin(time * 2.2) + 1) / 2
    beacon!.scale.setScalar(0.85 + pulse * 0.35)
    m.star.emissiveIntensity = 0.4 + pulse * 0.4
  }
}

function buildChineseBookHouse(node: Group, c: ToyResourceCollector) {
  const m = makeMats(c, { stone: [P.stone, 0.58], wall: [P.cream, 0.52], roof: [P.coral, 0.5], window: glowMat(P.amber, 0.45, { roughness: 0.3 }) })
  placeParts(node, c, [
    { geo: ['box', 0.3, 0.04, 0.24], mat: m.stone, pos: [0, 0.02, 0] },
    { geo: ['box', 0.24, 0.16, 0.18], mat: m.wall, pos: [0, 0.12, 0] },
    { geo: ['cone', 0.2, 0.15, 4], mat: m.roof, pos: [0, 0.27, 0], rot: [0, Math.PI / 4, 0], scale: [1.1, 1, 0.9] },
    { geo: ['box', 0.08, 0.075, 0.02], mat: m.window, pos: [0, 0.13, 0.1] },
  ])
  return (time: number, reducedMotion: boolean) => {
    m.window.emissiveIntensity = reducedMotion ? 0.45 : 0.35 + ((Math.sin(time * 1.9) + 1) / 2) * 0.35
  }
}

function buildEnglishLighthouse(node: Group, c: ToyResourceCollector) {
  const m = makeMats(c, { stone: [P.stone, 0.58], cream: [P.cream, 0.5], coral: [P.coral, 0.5], night: [P.night, 0.48, 0.06], orb: glowMat(P.sky, 0.55, { roughness: 0.25, metalness: 0.08 }) })
  const [, , , , light, antenna] = placeParts(node, c, [
    { geo: ['cyl', 0.16, 0.18, 0.04, 16], mat: m.stone, pos: [0, 0.02, 0] },
    { geo: ['cyl', 0.08, 0.12, 0.28, 14], mat: m.cream, pos: [0, 0.18, 0] },
    { geo: ['cyl', 0.105, 0.115, 0.05, 14], mat: m.coral, pos: [0, 0.16, 0] },
    { geo: ['cyl', 0.09, 0.09, 0.05, 14], mat: m.night, pos: [0, 0.34, 0] },
    { geo: ['sph', 0.06, 12, 10], mat: m.orb, pos: [0, 0.4, 0] },
    { geo: ['cyl', 0.012, 0.012, 0.16, 8], mat: m.stone, pos: [0, 0.5, 0] },
    { geo: ['sph', 0.022, 8, 8], mat: m.orb, pos: [0, 0.59, 0] },
  ])
  return (time: number, reducedMotion: boolean) => {
    if (reducedMotion) { light!.scale.setScalar(1); antenna!.rotation.z = 0; m.orb.emissiveIntensity = 0.55; return }
    const pulse = (Math.sin(time * 2.4) + 1) / 2
    light!.scale.setScalar(0.85 + pulse * 0.3)
    antenna!.rotation.z = Math.sin(time * 1.2) * 0.08
    m.orb.emissiveIntensity = 0.4 + pulse * 0.4
  }
}

const LANDMARK_SPECS: readonly (readonly [DioramaLandmarkId, readonly [number, number], LandmarkBuilder])[] = [
  ['math', [-1.92, 0.72], buildMathObservatory],
  ['chinese', [1.86, 0.78], buildChineseBookHouse],
  ['english', [0.08, -1.96], buildEnglishLighthouse],
]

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
  const updates = LANDMARK_SPECS.map(([id, [x, z], build]) => {
    const node = makeGroup(group, [x, groundY, z], [0, Math.atan2(-x, -z), 0], `diorama-landmark-${id}`)
    const update = build(node, collector)
    tagTree(node, { dioramaLandmark: id })
    return update
  })
  return { group, update(time, reducedMotion) { for (const update of updates) update(time, reducedMotion) } }
}

const AGREEMENT_CLOTH_COLOR: Record<DioramaTheme, number> = { ocean: P.coral, forest: P.mint, space: P.sky }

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
export function buildAgreementBanner(theme: DioramaTheme, progress: number, fulfilled: boolean, collector: ToyResourceCollector): DioramaAgreementRig {
  const group = new Group()
  group.name = `diorama-agreement-${theme}`
  group.position.set(0, dioramaGroundY(theme), 1.98)
  const clamped = Math.min(5, Math.max(0, Math.round(Number.isFinite(progress) ? progress : 0)))
  const top = fulfilled || clamped >= 5
  const m = makeMats(collector, {
    stone: [P.stone, 0.58], wood: [P.wood, 0.62], cloth: [AGREEMENT_CLOTH_COLOR[theme], 0.55], dim: [P.cream, 0.55],
    lit: glowMat(P.amber, 0.6, { roughness: 0.3, metalness: 0.08 }),
  })
  const beadGeo = makeGeo(collector, ['sph', 0.03, 10, 8])
  placeParts(group, collector, [
    { geo: ['cyl', 0.18, 0.22, 0.05, 18], mat: m.stone, pos: [0, 0.025, 0] },
    { geo: ['cyl', 0.024, 0.03, 0.82, 12], mat: m.wood, pos: [0, 0.46, 0] },
    { geo: ['sph', 0.04, 10, 8], mat: m.lit, pos: [0, 0.89, 0] },
    ...Array.from({ length: 5 }, (_, i): PartSpec => ({
      geo: beadGeo, mat: i < clamped ? m.lit : m.dim, pos: [(i - 2) * 0.075, 0.075, 0.13],
      name: `diorama-agreement-bead-${i}`, userData: { agreementBead: i, agreementLit: i < clamped },
    })),
  ])
  const flagBaseY = 0.24 + (top ? 1 : clamped / 5) * 0.46
  const flagPivot = makeGroup(group, [0, flagBaseY, 0], undefined, 'diorama-agreement-flag')
  placeParts(flagPivot, collector, [
    { geo: ['box', 0.3, 0.18, 0.024], mat: m.cloth, pos: [0.17, 0, 0] },
    { geo: ['sph', 0.025, 8, 8], mat: m.lit, pos: [0.17, 0, 0.02] },
  ])
  tagTree(group, { dioramaAgreement: true })
  return {
    group,
    update(time, reducedMotion) {
      if (reducedMotion) { flagPivot.rotation.set(0, 0, 0); flagPivot.position.y = flagBaseY; m.lit.emissiveIntensity = 0.6; return }
      if (top) { flagPivot.rotation.y = Math.sin(time * 2.1) * 0.35; flagPivot.rotation.z = Math.sin(time * 1.4) * 0.06 }
      else flagPivot.rotation.set(0, 0, 0)
      m.lit.emissiveIntensity = 0.45 + ((Math.sin(time * 2.6) + 1) / 2) * 0.25
    },
  }
}

interface AdventurePieceRig { group: Group; ghost: Mesh; solid: Mesh; pop: number }
interface AdventureVehicleBuild { pieces: AdventurePieceRig[]; update(time: number, reducedMotion: boolean, allDone: boolean): void }

function makeAdventurePiece(parent: Group, geometry: BufferGeometry, ghostMat: Material, solidMat: Material, pos: Vec3, rot?: Vec3): AdventurePieceRig {
  const pieceGroup = makeGroup(parent, pos, rot)
  const ghost = new Mesh(geometry, ghostMat), solid = new Mesh(geometry, solidMat)
  solid.visible = false
  pieceGroup.add(ghost, solid)
  return { group: pieceGroup, ghost, solid, pop: 0 }
}

function buildOceanVehicle(content: Group, steps: number, c: ToyResourceCollector): AdventureVehicleBuild {
  const m = makeMats(c, {
    yellow: [0xf2c14e, 0.42, 0.06], deepYellow: [0xe0a93a, 0.46, 0.04], cream: [P.cream, 0.45], ink: [P.ink, 0.3, 0.08], fin: [P.coral, 0.45],
    panelSolid: [0x6fc3e0, { roughness: 0.32, metalness: 0.08, emissive: 0x4fb7d9, emissiveIntensity: 0.45 }],
    panelGhost: [0x8fd6ea, { roughness: 0.4, transparent: true, opacity: 0.18, emissive: 0x4fb7d9, emissiveIntensity: 0.12 }],
  })
  const portholeGeo = makeGeo(c, ['sph', 0.045, 10, 8]), bladeGeo = makeGeo(c, ['box', 0.055, 0.2, 0.022])
  placeParts(content, c, [
    { geo: ['cap', 0.24, 0.56, 10, 18], mat: m.yellow, pos: [0, 0.36, 0], rot: [HPI, 0, 0] },
    { geo: ['cyl', 0.1, 0.13, 0.15, 14], mat: m.deepYellow, pos: [0, 0.58, 0.04] },
    { geo: ['sph', 0.11, 14, 10], mat: m.deepYellow, pos: [0, 0.66, 0.04], scale: [1, 0.45, 1] },
    { geo: ['cyl', 0.012, 0.012, 0.14, 8], mat: m.ink, pos: [0, 0.76, 0.04] },
    ...([-0.18, 0.14] as const).map((z): PartSpec => ({ geo: portholeGeo, mat: m.cream, pos: [0.22, 0.38, z], scale: [0.45, 1, 1], mirrorX: true })),
  ])
  const propeller = makeGroup(content, [0, 0.36, -0.6])
  placeParts(propeller, c, [
    { geo: ['cyl', 0.035, 0.035, 0.08, 10], mat: m.ink, rot: [HPI, 0, 0] },
    ...Array.from({ length: 3 }, (_, i): PartSpec => {
      const a = (i / 3) * Math.PI * 2
      return { geo: bladeGeo, mat: m.fin, pos: [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0], rot: [0, 0, a] }
    }),
  ])
  const panelGeo = makeGeo(c, ['box', 0.14, 0.028, 0.14])
  const pieces = ([[0, 0.61, 0.3], [0.2, 0.56, 0.2], [-0.2, 0.56, 0.2], [0.24, 0.5, -0.02], [-0.24, 0.5, -0.02], [0.18, 0.6, -0.18], [-0.18, 0.6, -0.18], [0, 0.62, -0.38]] as const)
    .slice(0, steps).map(pos => makeAdventurePiece(content, panelGeo, m.panelGhost, m.panelSolid, pos))
  return {
    pieces,
    update(time, reducedMotion, allDone) {
      if (reducedMotion || !allDone) { propeller.rotation.z = content.position.y = 0; m.panelSolid.emissiveIntensity = reducedMotion ? 0.45 : 0.42; return }
      propeller.rotation.z = time * 7
      content.position.y = Math.sin(time * 2.2) * 0.035
      m.panelSolid.emissiveIntensity = 0.55 + (Math.sin(time * 3) + 1) * 0.12
    },
  }
}

function buildForestVehicle(content: Group, steps: number, c: ToyResourceCollector): AdventureVehicleBuild {
  const m = makeMats(c, {
    soil: [P.soil, 0.72], grass: [P.leaf, 0.62], post: [P.wood, 0.66],
    water: glowMat(P.water, 0.08, { roughness: 0.2, transparent: true, opacity: 0.72 }),
    wood: [0xc09163, { roughness: 0.64, emissive: 0x6b4a2f, emissiveIntensity: 0.14 }],
    woodGhost: [0xe0c09a, { roughness: 0.5, transparent: true, opacity: 0.22, emissive: 0x9c7a52, emissiveIntensity: 0.08 }],
    lantern: glowMat(P.amber, 0.12, { roughness: 0.3 }),
  })
  const pebbleGeo = makeGeo(c, ['sph', 0.04, 8, 6])
  const lanterns: Mesh[] = []
  placeParts(content, c, [
    ...([-1, 1] as const).flatMap((dir): PartSpec[] => [
      { geo: ['box', 1.15, 0.16, 0.42], mat: m.soil, pos: [0, 0.08, dir * 0.58] },
      { geo: ['box', 1.15, 0.04, 0.42], mat: m.grass, pos: [0, 0.18, dir * 0.58] },
    ]),
    { geo: ['box', 1.05, 0.035, 0.68], mat: m.water, pos: [0, 0.045, 0] },
    ...([[-0.46, 0.18], [0.44, -0.14], [-0.3, -0.24], [0.36, 0.26]] as const).map(([x, z]): PartSpec => ({ geo: pebbleGeo, mat: m.soil, pos: [x, 0.075, z] })),
    ...([-0.4, 0.4] as const).flatMap((z): PartSpec[] => [
      { geo: ['cyl', 0.018, 0.024, 0.26, 8], mat: m.post, pos: [0.3, 0.31, z], mirrorX: true },
      { geo: ['sph', 0.055, 10, 8], mat: m.lantern, pos: [0.3, 0.48, z], mirrorX: true, ref: mesh => lanterns.push(mesh) },
    ]),
  ])
  const plankGeo = makeGeo(c, ['box', 0.36, 0.05, (0.68 / steps) * 0.82])
  const pieces = Array.from({ length: steps }, (_, i) => {
    const ratio = (i + 0.5) / steps
    return makeAdventurePiece(content, plankGeo, m.woodGhost, m.wood, [0, 0.2 + Math.sin(ratio * Math.PI) * 0.045, 0.34 - ratio * 0.68])
  })
  return {
    pieces,
    update(time, reducedMotion, allDone) {
      if (reducedMotion || !allDone) { m.lantern.emissiveIntensity = reducedMotion && allDone ? 0.8 : 0.12; for (const b of lanterns) b.scale.setScalar(1); return }
      const pulse = (Math.sin(time * 2.8) + 1) / 2
      m.lantern.emissiveIntensity = 0.65 + pulse * 0.3
      for (const [i, bulb] of lanterns.entries()) bulb.scale.setScalar(0.92 + pulse * 0.14 + Math.sin(time * 3 + i) * 0.03)
    },
  }
}

function buildSpaceVehicle(content: Group, steps: number, c: ToyResourceCollector): AdventureVehicleBuild {
  const m = makeMats(c, {
    white: [0xf2efe7, 0.4, 0.04], red: [P.coral, 0.45], lavender: [P.lavender, 0.45, 0.08],
    redGhost: glowMat(P.coral, 0.1, { roughness: 0.45, transparent: true, opacity: 0.2 }),
    whiteGhost: [0xf2efe7, { roughness: 0.45, transparent: true, opacity: 0.2 }],
    glass: glowMat(P.sky, 0.25, { roughness: 0.2, metalness: 0.1 }),
    flame: glowMat(P.amber, 0.2, { roughness: 0.3, transparent: true, opacity: 0.35 }),
  })
  placeParts(content, c, [
    { geo: ['cyl', 0.15, 0.19, 0.5, 18], mat: m.white, pos: [0, 0.42, 0] },
    { geo: ['cone', 0.17, 0.24, 18], mat: m.red, pos: [0, 0.79, 0] },
    { geo: ['tor', 0.055, 0.016, 8, 18], mat: m.lavender, pos: [0, 0.5, 0.165] },
    { geo: ['cyl', 0.05, 0.05, 0.02, 14], mat: m.glass, pos: [0, 0.5, 0.17], rot: [HPI, 0, 0] },
    { geo: ['cyl', 0.2, 0.23, 0.06, 18], mat: m.lavender, pos: [0, 0.15, 0] },
  ])
  const flameGroup = makeGroup(content, [0, 0.13, 0])
  placeParts(flameGroup, c, [{ geo: ['cone', 0.09, 0.22, 12], mat: m.flame, pos: [0, -0.11, 0], rot: [Math.PI, 0, 0] }])
  const panelGeo = makeGeo(c, ['box', 0.22, 0.15, 0.035])
  const pieces = Array.from({ length: steps }, (_, i) => {
    const a = (i / steps) * Math.PI * 2, isRed = i % 2 === 0
    return makeAdventurePiece(content, panelGeo, isRed ? m.redGhost : m.whiteGhost, isRed ? m.red : m.white,
      [Math.cos(a) * 0.28, 0.36 + (i % 2) * 0.17, Math.sin(a) * 0.28], [0, HPI - a, 0])
  })
  return {
    pieces,
    update(time, reducedMotion, allDone) {
      if (reducedMotion || !allDone) {
        content.position.y = 0
        m.flame.opacity = reducedMotion && allDone ? 0.85 : 0.35
        m.flame.emissiveIntensity = reducedMotion && allDone ? 0.65 : 0.2
        flameGroup.scale.setScalar(1)
        return
      }
      content.position.y = Math.sin(time * 2.1) * 0.04
      const pulse = (Math.sin(time * 8) + 1) / 2
      m.flame.opacity = 0.78 + pulse * 0.12
      m.flame.emissiveIntensity = 0.55 + pulse * 0.25
      flameGroup.scale.set(0.92 + pulse * 0.12, 0.88 + pulse * 0.22, 0.92 + pulse * 0.12)
    },
  }
}

const VEHICLE_BUILDERS: Record<DioramaTheme, (content: Group, steps: number, c: ToyResourceCollector) => AdventureVehicleBuild> = {
  ocean: buildOceanVehicle, forest: buildForestVehicle, space: buildSpaceVehicle,
}

/**
 * Build the 3D vehicle assembly stage used by the 5-minute micro adventure.
 * `totalSteps` is clamped to 1..8 pieces; each completed step pops one solid piece in over its translucent ghost.
 * @param theme - Reward theme selecting the submarine, bridge or rocket assembly.
 * @param totalSteps - Number of assembly pieces to create, clamped to 1..8.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns A vehicle rig with `setCompleted` and frame updater hooks.
 */
export function buildAdventureVehicle(theme: DioramaTheme, totalSteps: number, collector: ToyResourceCollector): AdventureVehicleRig {
  const group = new Group()
  group.name = `adventure-vehicle-${theme}`
  const steps = Math.min(8, Math.max(1, Math.round(Number.isFinite(totalSteps) ? totalSteps : 1)))
  const content = makeGroup(group, undefined, undefined, `adventure-vehicle-content-${theme}`)
  const built = VEHICLE_BUILDERS[theme](content, steps, collector)
  built.pieces.forEach((piece, index) => {
    piece.ghost.userData = { ...piece.ghost.userData, adventurePiece: index, adventurePieceGhost: true }
    piece.solid.userData = { ...piece.solid.userData, adventurePiece: index, adventurePieceSolid: true }
  })
  const state = { completed: 0, lastTime: 0 }
  return {
    group,
    setCompleted(count) {
      const next = Math.min(steps, Math.max(0, Math.round(Number.isFinite(count) ? count : 0)))
      for (const [index, piece] of built.pieces.entries()) {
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
