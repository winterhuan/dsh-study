// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest'
import { Group, Mesh } from 'three'
import { createResourceCollector } from '../src/student/client/scene3d/materials.ts'
import { createWebGLSlotManager } from '../src/student/client/scene3d/slot-manager.ts'
import {
  DEFAULT_DIORAMA_SLOTS,
  DIORAMA_SLOTS,
  DIORAMA_THEME_ITEMS,
  buildAdventureVehicle,
  buildAgreementBanner,
  buildDioramaBase,
  buildDioramaItem,
  buildDioramaLandmarks,
  buildRememberStarlight,
  type DioramaItemId,
} from '../src/student/client/scene3d/diorama-models.ts'
import { createOrbitState, stepOrbit } from '../src/student/client/scene3d/stage.ts'
import type { RewardTheme } from '../src/student/rewards/schema.ts'

const THEMES: readonly RewardTheme[] = ['ocean', 'forest', 'space']
const ALL_ITEMS: readonly DioramaItemId[] = [
  'shell', 'otter', 'turtle', 'whale',
  'sprout', 'fox', 'pond', 'newSprout',
  'planet', 'rocket', 'saturn', 'probe',
]

describe('webgl slot manager', () => {
  it('isolates the companion and aid channels with at most two active holders', () => {
    const slots = createWebGLSlotManager()
    const evictCompanion = vi.fn(() => 'data:image/png;base64,companion')
    const evictAid = vi.fn(() => 'data:image/png;base64,aid')
    slots.acquire('companion', { id: 'c1', channel: 'companion', onEvict: evictCompanion })
    slots.acquire('aid', { id: 'a1', channel: 'aid', onEvict: evictAid })
    expect(slots.getActiveCount()).toBe(2)
    expect(slots.isActive('companion', 'c1')).toBe(true)
    expect(slots.isActive('aid', 'a1')).toBe(true)

    slots.acquire('aid', { id: 'a2', channel: 'aid', onEvict: vi.fn() })
    expect(evictAid).toHaveBeenCalledTimes(1)
    expect(evictCompanion).not.toHaveBeenCalled()
    expect(slots.activeId('companion')).toBe('c1')
    expect(slots.activeId('aid')).toBe('a2')
    expect(slots.getActiveCount()).toBe(2)
  })

  it('evicts the previous holder synchronously, keeps its snapshot and activates the new holder after release', () => {
    const slots = createWebGLSlotManager()
    const order: string[] = []
    const oldLease = {
      id: 'old',
      channel: 'companion' as const,
      onEvict: vi.fn(() => {
        order.push('evict')
        slots.release('companion', 'old')
        order.push('released')
        return 'data:image/png;base64,snapshot'
      }),
    }
    slots.acquire('companion', oldLease)
    const newLease = { id: 'new', channel: 'companion' as const, onEvict: vi.fn() }
    slots.acquire('companion', newLease)

    expect(order).toEqual(['evict', 'released'])
    expect(oldLease.onEvict).toHaveBeenCalledTimes(1)
    expect(slots.lastSnapshot('companion')).toBe('data:image/png;base64,snapshot')
    expect(slots.isActive('companion', 'new')).toBe(true)
    expect(slots.isActive('companion', 'old')).toBe(false)
    expect(slots.getActiveCount()).toBe(1)
  })

  it('does not self-evict on duplicate acquire and ignores releases from non-holders', () => {
    const slots = createWebGLSlotManager()
    const onEvict = vi.fn(() => 'snapshot')
    slots.acquire('companion', { id: 'c1', channel: 'companion', onEvict })
    slots.acquire('companion', { id: 'c1', channel: 'companion', onEvict })
    expect(onEvict).not.toHaveBeenCalled()
    expect(slots.getActiveCount()).toBe(1)

    slots.release('companion', 'someone-else')
    expect(slots.isActive('companion', 'c1')).toBe(true)
    slots.release('aid', 'c1')
    expect(slots.getActiveCount()).toBe(1)
    slots.release('companion', 'c1')
    expect(slots.getActiveCount()).toBe(0)
    expect(slots.activeId('companion')).toBeUndefined()
  })

  it('notifies subscribers on ownership and pause changes and unsubscribes cleanly', () => {
    const slots = createWebGLSlotManager()
    const listener = vi.fn()
    const unsubscribe = slots.subscribe(listener)
    expect(slots.isPaused()).toBe(false)

    slots.setPaused(true)
    expect(slots.isPaused()).toBe(true)
    slots.setPaused(true)
    expect(listener).toHaveBeenCalledTimes(1)

    slots.acquire('companion', { id: 'c1', channel: 'companion', onEvict: () => undefined })
    expect(listener).toHaveBeenCalledTimes(2)
    slots.release('companion', 'c1')
    expect(listener).toHaveBeenCalledTimes(3)
    slots.setPaused(false)
    expect(listener).toHaveBeenCalledTimes(4)

    unsubscribe()
    slots.acquire('aid', { id: 'a1', channel: 'aid', onEvict: () => undefined })
    expect(listener).toHaveBeenCalledTimes(4)
  })
})

describe('diorama slots and procedural models', () => {
  it('defines eight well-spaced slots per theme with matching default placements', () => {
    for (const theme of THEMES) {
      const slots = DIORAMA_SLOTS[theme]
      expect(slots).toHaveLength(8)
      expect(slots.map(slot => slot.slot)).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
      for (let i = 0; i < slots.length; i += 1) {
        for (let j = i + 1; j < slots.length; j += 1) {
          const a = slots[i]!
          const b = slots[j]!
          expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(0.5)
        }
      }
      const defaults = DEFAULT_DIORAMA_SLOTS[theme]
      expect(defaults).toHaveLength(8)
      const items = DIORAMA_THEME_ITEMS[theme]
      for (const id of defaults) {
        if (id !== null) expect(items).toContain(id)
      }
      for (const item of items) expect(defaults).toContain(item)
    }
  })

  it('builds every diorama base with hidden slot rings and disposes cleanly', () => {
    for (const theme of THEMES) {
      const collector = createResourceCollector()
      const base = buildDioramaBase(theme, collector)
      expect(base).toBeInstanceOf(Group)
      const rings: Mesh[] = []
      base.traverse((object) => {
        if (object instanceof Mesh && typeof object.userData.dioramaSlot === 'number') rings.push(object)
      })
      expect(rings).toHaveLength(8)
      expect(new Set(rings.map(ring => ring.userData.dioramaSlot))).toEqual(new Set([0, 1, 2, 3, 4, 5, 6, 7]))
      expect(rings.every(ring => ring.visible === false)).toBe(true)
      expect(() => collector.dispose()).not.toThrow()
    }
  })

  it('builds all twelve collectible items per theme with userData tags and clean disposal', () => {
    for (const theme of THEMES) {
      expect(DIORAMA_THEME_ITEMS[theme]).toHaveLength(4)
      for (const itemId of ALL_ITEMS) {
        const collector = createResourceCollector()
        const rig = buildDioramaItem(itemId, collector)
        expect(rig.group).toBeInstanceOf(Group)
        expect(rig.group.userData.dioramaItem).toBe(itemId)
        const meshes: Mesh[] = []
        rig.group.traverse((object) => {
          if (object instanceof Mesh) meshes.push(object)
        })
        expect(meshes.length).toBeGreaterThan(0)
        for (const mesh of meshes) expect(mesh.userData.dioramaItem).toBe(itemId)
        expect(() => {
          rig.update(0.5, false)
          rig.update(1.75, true)
        }).not.toThrow()
        expect(() => collector.dispose()).not.toThrow()
      }
    }
  })

  it('builds remember starlight for each theme and freezes under reduced motion', () => {
    for (const theme of THEMES) {
      const collector = createResourceCollector()
      const rig = buildRememberStarlight(theme, collector)
      expect(rig.group).toBeInstanceOf(Group)
      expect(() => rig.update(1.2, false)).not.toThrow()
      expect(() => rig.update(2.4, true)).not.toThrow()
      expect(rig.group.rotation.y).toBe(0)
      expect(() => collector.dispose()).not.toThrow()
    }
  })

  it('builds three raycast-tagged subject landmarks per theme and animates calmly', () => {
    for (const theme of THEMES) {
      const collector = createResourceCollector()
      const rig = buildDioramaLandmarks(theme, collector)
      expect(rig.group).toBeInstanceOf(Group)
      const landmarks = new Set<string>()
      rig.group.traverse(object => {
        if (object instanceof Mesh && typeof object.userData.dioramaLandmark === 'string') landmarks.add(object.userData.dioramaLandmark)
      })
      expect(landmarks).toEqual(new Set(['math', 'chinese', 'english']))
      expect(() => {
        rig.update(0.5, false)
        rig.update(1.75, true)
      }).not.toThrow()
      expect(() => collector.dispose()).not.toThrow()
    }
  })

  it('lights agreement beads, raises the flag with progress and sways only when complete', () => {
    for (const theme of THEMES) {
      for (const [progress, fulfilled] of [[0, false], [3, false], [5, false], [5, true]] as const) {
        const collector = createResourceCollector()
        const rig = buildAgreementBanner(theme, progress, fulfilled, collector)
        const beads: Mesh[] = []
        let flag: Group | undefined
        let tagged = false
        rig.group.traverse(object => {
          if (object.userData.dioramaAgreement === true) tagged = true
          if (object instanceof Mesh && typeof object.userData.agreementBead === 'number') beads.push(object)
          if (object instanceof Group && object.name === 'diorama-agreement-flag') flag = object
        })
        expect(tagged).toBe(true)
        expect(beads).toHaveLength(5)
        expect(beads.filter(bead => bead.userData.agreementLit === true)).toHaveLength(Math.min(5, progress))
        expect(flag).toBeDefined()
        if (progress >= 5 || fulfilled) expect(flag!.position.y).toBeGreaterThan(0.6)
        else if (progress === 0) expect(flag!.position.y).toBeLessThan(0.3)
        else expect(flag!.position.y).toBeGreaterThan(0.5)
        expect(() => {
          rig.update(0.6, false)
          rig.update(1.8, true)
        }).not.toThrow()
        expect(() => collector.dispose()).not.toThrow()
      }
    }
  })

  it('builds three themed adventure vehicles, advances completed pieces and clamps steps without leaks', () => {
    for (const theme of THEMES) {
      for (const [requested, expected] of [[0, 1], [3, 3], [10, 8]] as const) {
        const collector = createResourceCollector()
        const rig = buildAdventureVehicle(theme, requested, collector)
        expect(rig.group).toBeInstanceOf(Group)
        const countPieces = (solid: boolean): number => {
          let count = 0
          rig.group.traverse(object => {
            if (!(object instanceof Mesh)) return
            if (solid && object.userData.adventurePieceSolid === true && object.visible) count += 1
            if (!solid && object.userData.adventurePieceGhost === true && object.visible) count += 1
          })
          return count
        }
        expect(countPieces(true)).toBe(0)
        expect(countPieces(false)).toBe(expected)
        rig.setCompleted(2)
        expect(countPieces(true)).toBe(Math.min(2, expected))
        expect(countPieces(false)).toBe(Math.max(0, expected - 2))
        rig.setCompleted(expected)
        expect(countPieces(true)).toBe(expected)
        expect(countPieces(false)).toBe(0)
        expect(() => {
          rig.update(0.4, false)
          rig.update(1.2, false)
          rig.update(2.5, true)
        }).not.toThrow()
        expect(() => collector.dispose()).not.toThrow()
      }
    }
  })
})

describe('orbit state', () => {
  it('clamps polar angles and damps toward the target after release', () => {
    const state = createOrbitState({ polar: 0.01, azimuth: 1 })
    expect(state.polar).toBeCloseTo((15 * Math.PI) / 180, 5)
    expect(state.targetPolar).toBeCloseTo((15 * Math.PI) / 180, 5)
    expect(state.targetAzimuth).toBe(1)
    expect(createOrbitState({ polar: 3 }).polar).toBeCloseTo((65 * Math.PI) / 180, 5)

    state.targetAzimuth = 2
    stepOrbit(state, 0.016)
    expect(state.azimuth).toBeGreaterThan(1)
    expect(state.azimuth).toBeLessThan(2)
    stepOrbit(state, 5)
    expect(state.azimuth).toBeCloseTo(2, 5)
  })
})
