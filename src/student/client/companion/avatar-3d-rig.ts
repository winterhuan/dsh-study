/** Procedural stylized 3D companion rigs (toy/figurine aesthetic) built with Three.js. */
import { Group, PerspectiveCamera, Scene, type BufferGeometry, type Material, type Mesh, type MeshStandardMaterial } from 'three'
import type { CompanionCharacter, CompanionMood } from './avatar-renderer.ts'
import { addToyLighting, createResourceCollector, makeToyMaterial, type ToyResourceCollector } from '../scene3d/materials.ts'
import { glowMat, makeGeo, makeGroup, makeMats, placeParts, type PartSpec, type Vec3 } from '../scene3d/primitives.ts'

/** Live animation inputs fed into a 3D companion rig each frame. */
export interface RigState {
  mood: CompanionMood; mouthOpen: number; speaking: boolean
  pointerX: number; pointerY: number; reducedMotion: boolean
}

/** Handle owning a standalone 3D companion scene, camera, updater and disposer. */
export interface CompanionRigHandle {
  scene: Scene
  camera: PerspectiveCamera
  update(timeSeconds: number, dt: number, state: RigState): void
  dispose(): void
}

interface FaceOptions { z: number; eyeY: number; eyeSep: number; mouthY: number; inkHex: number; blushHex: number; noseHex?: number }
interface LimbSpec { armMat: Material; armZ: number; rotZ: number; handMat?: Material; handY?: number; footMat: Material; footX: number; footZ: number; footScale: Vec3 }

function buildFaceFeatures(head: Group, c: ToyResourceCollector, o: FaceOptions) {
  const m = makeMats(c, {
    eye: [o.inkHex, 0.2, 0.1], smile: [0x8e3f3f, 0.4, 0.05], openMouth: [0xc95555, 0.45, 0.02], tongue: [0xf4978e, 0.5, 0],
    shine: glowMat(0xffffff, 0.35, { roughness: 0.1, metalness: 0 }),
    blush: [o.blushHex, 0.7, 0, { transparent: true, opacity: 0.55 }],
  })
  const eyeGeo = makeGeo(c, ['sph', 0.085, 16, 16]), shineGeo = makeGeo(c, ['sph', 0.028, 10, 10])
  const [leftEye, rightEye] = ([-1, 1] as const).map(dir => {
    const eye = makeGroup(head, [dir * o.eyeSep, o.eyeY, o.z])
    placeParts(eye, c, [{ geo: eyeGeo, mat: m.eye, scale: [1, 1.08, 0.72] }, { geo: shineGeo, mat: m.shine, pos: [0.028, 0.03, 0.058] }])
    return eye
  })
  const happyEyes = makeGroup(head)
  happyEyes.visible = false
  placeParts(happyEyes, c, [{ geo: ['tor', 0.085, 0.024, 10, 20, Math.PI], mat: m.eye, pos: [o.eyeSep, o.eyeY - 0.02, o.z + 0.01], mirrorX: true }])

  let mouthClosed!: Mesh
  placeParts(head, c, [
    { geo: ['sph', 0.085, 14, 12], mat: m.blush, pos: [o.eyeSep + 0.12, o.eyeY - 0.14, o.z - 0.06], scale: [1.2, 0.65, 0.35], mirrorX: true },
    ...(o.noseHex !== undefined ? [{ geo: ['sph', 0.075, 14, 12] as const, mat: c.mat(makeToyMaterial(o.noseHex, { roughness: 0.25, metalness: 0.1 })), pos: [0, o.eyeY - 0.11, o.z + 0.06] as const, scale: [1.25, 0.85, 0.85] as const }] : []),
    { geo: ['tor', 0.095, 0.022, 10, 20, Math.PI], mat: m.smile, pos: [0, o.mouthY + 0.025, o.z + 0.015], rot: [0, 0, Math.PI], ref: mesh => { mouthClosed = mesh } },
  ])
  const mouthOpen = makeGroup(head, [0, o.mouthY - 0.01, o.z + 0.01])
  mouthOpen.visible = false
  placeParts(mouthOpen, c, [
    { geo: ['sph', 0.11, 16, 14], mat: m.openMouth, scale: [1.15, 0.9, 0.45] },
    { geo: ['sph', 0.068, 12, 10], mat: m.tongue, pos: [0, -0.045, 0.03], scale: [1.1, 0.55, 0.45] },
  ])
  return { leftEye: leftEye!, rightEye: rightEye!, happyEyes, mouthClosed, mouthOpen }
}

function attachLimbs(body: Group, pivots: readonly [Group, Group], c: ToyResourceCollector, armGeo: BufferGeometry, handGeo: BufferGeometry, footGeo: BufferGeometry, s: LimbSpec): void {
  for (const [pivot, dir] of [[pivots[0], -1], [pivots[1], 1]] as const) {
    placeParts(pivot, c, [
      { geo: armGeo, mat: s.armMat, pos: [0, -0.18, s.armZ] },
      ...(s.handMat ? [{ geo: handGeo, mat: s.handMat, pos: [0, s.handY ?? -0.37, 0.03] as const }] : []),
    ])
    pivot.rotation.z = dir * s.rotZ
  }
  placeParts(body, c, [{ geo: footGeo, mat: s.footMat, pos: [s.footX, -0.78, s.footZ], scale: s.footScale, mirrorX: true }])
}

function buildCompanionRig(character: CompanionCharacter, c: ToyResourceCollector): { handle: CompanionRigHandle; characterGroup: Group } {
  const scene = new Scene()
  const camera = new PerspectiveCamera(24, 1, 0.1, 30)
  camera.position.set(0, 0.42, character === 'astronaut' ? 4.94 : 4.62)
  camera.lookAt(0, character === 'astronaut' ? 0.48 : 0.39, 0)
  addToyLighting(scene)

  const root = makeGroup(scene), characterGroup = makeGroup(root), bodyGroup = makeGroup(characterGroup)
  const headPivot = makeGroup(bodyGroup, [0, 0.42, 0])
  const leftArmPivot = makeGroup(bodyGroup, [-0.56, 0.06, 0.04]), rightArmPivot = makeGroup(bodyGroup, [0.56, 0.06, 0.04])
  const armPivots: readonly [Group, Group] = [leftArmPivot, rightArmPivot]
  const armGeo = makeGeo(c, ['cap', 0.125, 0.28, 10, 16]), handGeo = makeGeo(c, ['sph', 0.11, 14, 14]), footGeo = makeGeo(c, ['sph', 0.145, 16, 14])

  let tailPivot: Group | undefined, antennaTipMat: MeshStandardMaterial | undefined
  let face: ReturnType<typeof buildFaceFeatures>

  if (character === 'teacher') {
    const m = makeMats(c, {
      skin: [0xfde1ca, 0.46, 0.02], hair: [0x523b32, 0.56, 0.05], sweater: [0x4f7eb0, 0.62, 0.02], shirt: [0xf9f6ef, 0.5, 0.02],
      tie: [0xe2795e, 0.48, 0.04], frame: [0x4b403c, 0.25, 0.55], shoe: [0x4b3d39, 0.45, 0.1],
      lens: [0xffffff, 0.08, 0.1, { transparent: true, opacity: 0.065 }],
    })
    placeParts(bodyGroup, c, [
      { geo: ['cap', 0.42, 0.36, 14, 24], mat: m.sweater, pos: [0, -0.28, 0] },
      { geo: ['cyl', 0.26, 0.34, 0.16, 20], mat: m.shirt, pos: [0, -0.02, 0.04] },
      { geo: ['cone', 0.085, 0.15, 12], mat: m.tie, pos: [0.075, -0.1, 0.42], rot: [0, 0, Math.PI / 2], mirrorX: true },
      { geo: ['sph', 0.048, 12, 12], mat: m.tie, pos: [0, -0.1, 0.43] },
    ])
    attachLimbs(bodyGroup, armPivots, c, armGeo, handGeo, footGeo, { armMat: m.sweater, armZ: 0, rotZ: 0.18, handMat: m.skin, footMat: m.shoe, footX: 0.22, footZ: 0.08, footScale: [0.95, 0.65, 1.3] })
    placeParts(headPivot, c, [
      { geo: ['sph', 0.62, 28, 24], mat: m.skin, scale: [1.04, 0.96, 0.96] },
      { geo: ['sph', 0.655, 28, 22], mat: m.hair, pos: [0, 0.115, -0.175], scale: [1.08, 1.02, 0.99] },
      { geo: ['sph', 0.24, 20, 18], mat: m.hair, pos: [0, 0.58, -0.26] },
      { geo: ['sph', 0.28, 18, 16], mat: m.hair, pos: [0.24, 0.389, 0.41], scale: [1.12, 0.58, 0.55], rot: [0, 0, -0.27], mirrorX: true },
      { geo: ['tor', 0.185, 0.022, 12, 26], mat: m.frame, pos: [0.23, 0.03, 0.59], mirrorX: true },
      { geo: ['cyl', 0.175, 0.175, 0.015, 22], mat: m.lens, pos: [0.23, 0.03, 0.585], rot: [Math.PI / 2, 0, 0], mirrorX: true },
      { geo: ['box', 0.11, 0.024, 0.024], mat: m.frame, pos: [0, 0.04, 0.59] },
    ])
    face = buildFaceFeatures(headPivot, c, { z: 0.6, eyeY: 0.03, eyeSep: 0.23, mouthY: -0.22, inkHex: 0x342925, blushHex: 0xec9a88 })
  } else if (character === 'otter') {
    const m = makeMats(c, { fur: [0xb57f54, 0.58, 0.02], darkFur: [0x8e5f3d, 0.6, 0.02], cream: [0xf5e2c6, 0.55, 0.02], shell: [0xf1b5a0, 0.38, 0.06], whisker: [0x6f4d3b, 0.5, 0.05] })
    placeParts(bodyGroup, c, [
      { geo: ['cap', 0.45, 0.34, 14, 24], mat: m.fur, pos: [0, -0.3, 0] },
      { geo: ['sph', 0.35, 20, 18], mat: m.cream, pos: [0, -0.32, 0.22], scale: [0.92, 1.12, 0.65] },
      { geo: ['sph', 0.18, 16, 14], mat: m.shell, pos: [0, -0.3, 0.47], scale: [1.15, 0.92, 0.48] },
    ])
    tailPivot = makeGroup(bodyGroup, [0, -0.58, -0.35])
    placeParts(tailPivot, c, [{ geo: ['cap', 0.14, 0.42, 10, 16], mat: m.darkFur, pos: [0, -0.05, -0.22], rot: [1.15, 0, 0] }])
    attachLimbs(bodyGroup, armPivots, c, armGeo, handGeo, footGeo, { armMat: m.darkFur, armZ: 0.04, rotZ: 0.24, footMat: m.darkFur, footX: 0.24, footZ: 0.1, footScale: [1.05, 0.58, 1.35] })
    const whiskerGeo = makeGeo(c, ['cyl', 0.012, 0.012, 0.26, 8])
    placeParts(headPivot, c, [
      { geo: ['sph', 0.62, 28, 24], mat: m.fur, scale: [1.1, 0.92, 0.95] },
      { geo: ['sph', 0.46, 24, 20], mat: m.cream, pos: [0, -0.08, 0.25], scale: [1.12, 0.85, 0.72] },
      { geo: ['sph', 0.17, 16, 14], mat: m.darkFur, pos: [0.54, 0.36, -0.04], mirrorX: true },
      { geo: ['sph', 0.095, 14, 12], mat: m.cream, pos: [0.54, 0.36, 0.06], mirrorX: true },
      ...([-1, 1] as const).flatMap(dir => ([-0.07, -0.16] as const).map((dy): PartSpec => ({
        geo: whiskerGeo, mat: m.whisker, pos: [dir * 0.52, dy, 0.44], rot: [0, 0, Math.PI / 2 + dir * (dy < -0.1 ? -0.16 : 0.14)],
      }))),
    ])
    face = buildFaceFeatures(headPivot, c, { z: 0.59, eyeY: 0.05, eyeSep: 0.24, mouthY: -0.22, inkHex: 0x3b2f29, blushHex: 0xdc9980, noseHex: 0x3f332c })
  } else if (character === 'fox') {
    const m = makeMats(c, { orange: [0xd98c4a, 0.54, 0.03], deepOrange: [0xc37438, 0.56, 0.03], cream: [0xf8edd8, 0.52, 0.02], earPink: [0xf1c2aa, 0.55, 0.02] })
    placeParts(bodyGroup, c, [
      { geo: ['cap', 0.41, 0.36, 14, 24], mat: m.orange, pos: [0, -0.28, 0] },
      { geo: ['sph', 0.32, 20, 18], mat: m.cream, pos: [0, -0.25, 0.22], scale: [0.88, 1.12, 0.65] },
    ])
    tailPivot = makeGroup(bodyGroup, [0, -0.56, -0.32])
    placeParts(tailPivot, c, [
      { geo: ['cap', 0.19, 0.44, 12, 18], mat: m.deepOrange, pos: [0.16, 0.04, -0.24], rot: [0.85, 0.3, -0.35] },
      { geo: ['sph', 0.185, 16, 14], mat: m.cream, pos: [0.28, 0.22, -0.44] },
    ])
    attachLimbs(bodyGroup, armPivots, c, armGeo, handGeo, footGeo, { armMat: m.deepOrange, armZ: 0.02, rotZ: 0.2, handMat: m.cream, handY: -0.36, footMat: m.deepOrange, footX: 0.22, footZ: 0.08, footScale: [0.95, 0.62, 1.3] })
    placeParts(headPivot, c, [
      { geo: ['sph', 0.61, 28, 24], mat: m.orange, scale: [1.08, 0.94, 0.96] },
      { geo: ['sph', 0.48, 24, 20], mat: m.cream, pos: [0, -0.12, 0.24], scale: [1.16, 0.78, 0.72] },
      { geo: ['cone', 0.22, 0.56, 16], mat: m.orange, pos: [0.38, 0.58, -0.02], rot: [0, 0, -0.28], mirrorX: true },
      { geo: ['cone', 0.13, 0.38, 14], mat: m.earPink, pos: [0.38, 0.55, 0.07], rot: [0, 0, -0.28], mirrorX: true },
    ])
    face = buildFaceFeatures(headPivot, c, { z: 0.59, eyeY: 0.03, eyeSep: 0.24, mouthY: -0.23, inkHex: 0x3e2f26, blushHex: 0xe9a38c, noseHex: 0x45352b })
  } else {
    const m = makeMats(c, {
      suit: [0xf2efe7, 0.38, 0.08], trim: [0x8893c4, 0.42, 0.22], skin: [0xfde1ca, 0.46, 0.02], hair: [0x4b4059, 0.55, 0.05], visorBack: [0x283552, 0.35, 0.15],
      glass: [0xdceeff, 0.08, 0.16, { transparent: true, opacity: 0.09 }],
      antennaTip: glowMat(0xf4be49, 0.35, { roughness: 0.25, metalness: 0.15 }),
      dotA: glowMat(0xf5cf72, 0.3, { roughness: 0.3, metalness: 0.1 }),
      dotB: glowMat(0xe57c63, 0.3, { roughness: 0.3, metalness: 0.1 }),
    })
    antennaTipMat = m.antennaTip
    placeParts(bodyGroup, c, [
      { geo: ['cap', 0.44, 0.36, 14, 24], mat: m.suit, pos: [0, -0.28, 0] },
      { geo: ['box', 0.42, 0.26, 0.12], mat: m.trim, pos: [0, -0.24, 0.42] },
      { geo: ['sph', 0.045, 10, 10], mat: m.dotA, pos: [-0.09, -0.24, 0.49] },
      { geo: ['sph', 0.045, 10, 10], mat: m.dotB, pos: [0.09, -0.24, 0.49] },
      { geo: ['box', 0.56, 0.52, 0.26], mat: m.trim, pos: [0, -0.24, -0.44] },
    ])
    attachLimbs(bodyGroup, armPivots, c, armGeo, handGeo, footGeo, { armMat: m.suit, armZ: 0.02, rotZ: 0.2, handMat: m.trim, footMat: m.trim, footX: 0.23, footZ: 0.08, footScale: [1.02, 0.68, 1.32] })
    placeParts(headPivot, c, [
      { geo: ['sph', 0.68, 28, 24], mat: m.suit, pos: [0, 0.02, -0.06], scale: [1, 1, 0.68] },
      { geo: ['tor', 0.51, 0.055, 14, 32], mat: m.trim, pos: [0, 0.01, 0.36] },
      { geo: ['sph', 0.52, 24, 20], mat: m.visorBack, pos: [0, 0.01, 0.02] },
      { geo: ['sph', 0.45, 24, 20], mat: m.skin, pos: [0, -0.02, 0.225] },
      { geo: ['sph', 0.47, 22, 18], mat: m.hair, pos: [0, 0.23, 0.22], scale: [0.85, 0.43, 0.73] },
      { geo: ['sph', 0.55, 28, 22], mat: m.glass, pos: [0, 0.01, 0.24], renderOrder: 2 },
      { geo: ['cyl', 0.025, 0.032, 0.28, 10], mat: m.trim, pos: [0, 0.78, -0.04] },
      { geo: ['sph', 0.085, 14, 14], mat: m.antennaTip, pos: [0, 0.94, -0.04] },
    ])
    face = buildFaceFeatures(headPivot, c, { z: 0.66, eyeY: 0.01, eyeSep: 0.18, mouthY: -0.18, inkHex: 0x2e2636, blushHex: 0xeb9b8a })
  }

  const propMats = makeMats(c, {
    bubble: [0x7ca7e8, 0.25, 0.1, { transparent: true, opacity: 0.85, emissive: 0x5c8ad6, emissiveIntensity: 0.22 }],
    ring: [0x5da4e8, 0.3, 0.1, { transparent: true, opacity: 0.7, emissive: 0x4c95e0, emissiveIntensity: 0.28 }],
    gold: [0xf5c44c, 0.25, 0.3, { emissive: 0xf5b832, emissiveIntensity: 0.45 }],
    mint: [0x6cc5a1, 0.3, 0.2, { emissive: 0x5ab892, emissiveIntensity: 0.35 }],
  })
  const thinkingGroup = makeGroup(root), listeningGroup = makeGroup(root), starGroup = makeGroup(root)
  thinkingGroup.visible = listeningGroup.visible = starGroup.visible = false
  placeParts(thinkingGroup, c, [
    { geo: ['sph', 0.065, 12, 12], mat: propMats.bubble, pos: [0.68, 0.72, 0.25] },
    { geo: ['sph', 0.095, 14, 14], mat: propMats.bubble, pos: [0.84, 0.92, 0.18] },
    { geo: ['sph', 0.13, 16, 16], mat: propMats.bubble, pos: [1.02, 1.14, 0.12] },
  ])
  const [waveRing1, waveRing2] = placeParts(listeningGroup, c, [
    { geo: ['tor', 0.24, 0.022, 10, 24], mat: propMats.ring, pos: [0.84, 0.42, 0.15], rot: [0, Math.PI / 2, 0] },
    { geo: ['tor', 0.36, 0.018, 10, 24], mat: propMats.ring, pos: [0.95, 0.42, 0.15], rot: [0, Math.PI / 2, 0] },
  ])
  const starGeo = makeGeo(c, ['oct', 0.1, 0])
  const [starA, starB] = placeParts(starGroup, c, [
    { geo: starGeo, mat: propMats.gold, pos: [0.88, 0.85, 0.22] },
    { geo: starGeo, mat: propMats.mint, pos: [-0.84, 0.72, 0.28], scale: 0.75 },
    { geo: starGeo, mat: propMats.gold, pos: [0.76, -0.05, 0.45], scale: 0.62 },
  ])

  let smoothHeadY = 0, smoothHeadX = 0, smoothMouth = 0
  const handle: CompanionRigHandle = {
    scene,
    camera,
    update(time, dt, state) {
      const motion = state.reducedMotion ? 0 : 1
      const factor = Math.min(1, dt * 10)
      smoothMouth += (Math.max(0, Math.min(1, state.mouthOpen)) - smoothMouth) * Math.min(1, dt * 18)
      const mouthActive = smoothMouth > 0.12
      face.mouthOpen.visible = mouthActive
      face.mouthClosed.visible = !mouthActive
      if (mouthActive) face.mouthOpen.scale.set(0.82 + smoothMouth * 0.38, 0.38 + smoothMouth * 0.92, 1)

      const celebrating = state.mood === 'celebrating'
      face.happyEyes.visible = celebrating
      face.leftEye.visible = face.rightEye.visible = !celebrating
      if (!celebrating) face.leftEye.scale.y = face.rightEye.scale.y = motion && (time % 4.4) > 4.22 ? 0.12 : 1

      let targetY = motion ? Math.sin(time * 2.2) * 0.032 : 0
      let targetHeadY = motion * state.pointerX * 0.22
      let targetHeadX = -motion * state.pointerY * 0.12
      let targetHeadZ = motion ? Math.sin(time * 1.1) * 0.03 : 0
      let targetLeftArmZ = -0.2, targetRightArmZ = 0.2, targetRightArmX = 0

      if (state.mood === 'thinking') {
        targetHeadX -= 0.1; targetHeadZ = 0.12; targetRightArmZ = 0.85; targetRightArmX = -0.75
      } else if (state.mood === 'listening') {
        targetHeadY -= 0.14; targetHeadZ = -0.1; targetHeadX += 0.08
      } else if (state.mood === 'speaking' || state.speaking) {
        const gesture = motion ? Math.sin(time * 6.5) : 0
        targetHeadX += motion ? Math.sin(time * 5.2) * 0.045 : 0
        targetLeftArmZ = -0.35 - Math.abs(gesture) * 0.28
        targetRightArmZ = 0.35 + Math.abs(gesture) * 0.32
        targetRightArmX = -0.28 - gesture * 0.14
      } else if (state.mood === 'celebrating' || state.mood === 'encouraging') {
        targetY = motion ? Math.abs(Math.sin(time * 5.6)) * 0.055 : 0
        const wave = motion ? Math.sin(time * 9.5) * 0.24 : 0
        targetLeftArmZ = celebrating ? -1.85 + wave : -0.22
        targetRightArmZ = (character === 'teacher' ? 1.7 : 1.95) - wave
        if (character === 'fox') targetHeadZ = 0.1
        if (character === 'otter') targetHeadX += motion * Math.sin(time * 6) * 0.08
      }

      smoothHeadY += (targetHeadY - smoothHeadY) * factor
      smoothHeadX += (targetHeadX - smoothHeadX) * factor
      characterGroup.position.y += (targetY - characterGroup.position.y) * factor
      headPivot.rotation.set(smoothHeadX, smoothHeadY, targetHeadZ)
      leftArmPivot.rotation.z += (targetLeftArmZ - leftArmPivot.rotation.z) * factor
      leftArmPivot.rotation.x += (0 - leftArmPivot.rotation.x) * factor
      rightArmPivot.rotation.z += (targetRightArmZ - rightArmPivot.rotation.z) * factor
      rightArmPivot.rotation.x += (targetRightArmX - rightArmPivot.rotation.x) * factor

      if (tailPivot && motion) tailPivot.rotation.y = Math.sin(time * 3.4) * 0.28
      if (antennaTipMat) antennaTipMat.emissiveIntensity = state.mood === 'thinking' || state.speaking ? 0.55 + Math.sin(time * 8) * 0.35 : 0.25

      thinkingGroup.visible = state.mood === 'thinking'
      if (thinkingGroup.visible && motion) thinkingGroup.position.y = Math.sin(time * 3) * 0.05
      listeningGroup.visible = state.mood === 'listening'
      if (listeningGroup.visible && motion) {
        const s = Math.sin(time * 5.2) * 0.12
        waveRing1!.scale.setScalar(0.92 + s)
        waveRing2!.scale.setScalar(1.06 - s)
      }
      starGroup.visible = celebrating
      if (starGroup.visible && motion) { starGroup.rotation.y = time * 1.4; starA!.rotation.x = time * 2.2; starB!.rotation.z = -time * 2 }
    },
    dispose() { c.dispose() },
  }
  return { handle, characterGroup }
}

/**
 * Build a complete Three.js scene and animated 3D figurine for one companion persona.
 * @param character - Selected companion persona.
 * @returns Scene, camera, per-frame updater and resource disposer.
 */
export function createCompanionRig(character: CompanionCharacter): CompanionRigHandle {
  return buildCompanionRig(character, createResourceCollector()).handle
}

/** Compact animation state accepted by a diorama-embedded companion character. */
export interface CompanionCharacterState {
  mood?: CompanionMood | undefined
  celebrating?: boolean | undefined
  reducedMotion?: boolean | undefined
}

/** Handle for a companion character group embedded in another 3D scene. */
export interface CompanionCharacterGroupHandle {
  group: Group
  update(timeSeconds: number, dt: number, state?: CompanionCharacterState): void
}

/**
 * Build a companion figurine group for embedding in the reward diorama.
 * @param character - Selected companion persona to construct.
 * @param collector - Resource collector that owns every geometry and material created.
 * @returns A root group positioned with its feet at the origin and an idle/celebration updater.
 */
export function createCompanionCharacterGroup(character: CompanionCharacter, collector: ToyResourceCollector): CompanionCharacterGroupHandle {
  const { handle, characterGroup } = buildCompanionRig(character, collector)
  characterGroup.removeFromParent()
  const group = new Group()
  group.name = `companion-character-${character}`
  makeGroup(group, [0, 0.86, 0]).add(characterGroup)
  return {
    group,
    update(timeSeconds, dt, state = {}) {
      const mood: CompanionMood = state.celebrating === true || state.mood === 'celebrating' ? 'celebrating' : state.mood ?? 'idle'
      handle.update(timeSeconds, dt, { mood, mouthOpen: 0, speaking: false, pointerX: 0, pointerY: 0, reducedMotion: state.reducedMotion ?? false })
    },
  }
}
