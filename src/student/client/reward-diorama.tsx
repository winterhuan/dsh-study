/** Interactive 3D growth diorama with a 2D picture-book and keyboard-accessible fallback. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Mesh, PerspectiveCamera, Raycaster, Scene, Vector2, Vector3, type Object3D } from 'three'
import type { DioramaPlacement, RewardTheme } from '../rewards/schema.ts'
import type { TtsReply, TtsRequest } from '../tts/config.ts'
import type { Translate } from './locales.ts'
import { rewardArt } from './reward-art.ts'
import {
  DEFAULT_DIORAMA_SLOTS,
  DIORAMA_SLOTS,
  DIORAMA_THEME_ITEMS,
  buildAgreementBanner,
  buildDioramaBase,
  buildDioramaItem,
  buildDioramaLandmarks,
  buildRememberStarlight,
  type DioramaItemId,
  type DioramaItemRig,
} from './scene3d/diorama-models.ts'
import { addToyLighting, createResourceCollector } from './scene3d/materials.ts'
import { webglSlots } from './scene3d/slot-manager.ts'
import {
  attachOrbitPointer,
  createOrbitState,
  mountSceneStage,
  probeWebGLSupport,
  type OrbitState,
  type SceneStageHandle,
} from './scene3d/stage.ts'
import { createCompanionCharacterGroup } from './companion/avatar-3d-rig.ts'
import type { CompanionCharacter } from './companion/avatar-renderer.ts'
import {
  companionAudioState,
  isCompanionExamQuiet,
  onCompanionInterrupt,
  subscribeCompanionBus,
} from './companion/companion-bus.ts'
import { createCompanionSpeechPlayer, type CompanionSpeechPlayer } from './companion/speech-player.ts'
import { saveDioramaSnapshot } from './diorama-snapshot.ts'
import css from './reward-diorama.module.css'

const DIORAMA_LEASE_ID = 'reward-diorama'
const SLOT_COUNT = 8

type RewardArtCharacter = Exclude<Parameters<typeof rewardArt>[1], '' | undefined>

const DIORAMA_ART_CHARACTER: Record<DioramaItemId, RewardArtCharacter> = {
  shell: 'shell',
  otter: 'otter',
  turtle: 'turtle',
  whale: 'whale',
  sprout: 'sprout',
  fox: 'fox',
  pond: 'turtle',
  newSprout: 'sprout',
  planet: 'planet',
  rocket: 'rocket',
  saturn: 'planet',
  probe: 'rocket',
}

/** Props for the interactive growth diorama embedded in the reward album. */
export interface RewardDioramaProps {
  /** Active reward theme selecting the diorama base and collectible set. */
  theme: RewardTheme
  /** Collectible ids unlocked by the learner's current step count. */
  unlockedIds: readonly DioramaItemId[]
  /** Whether a next-day remembered receipt lights the soft starlight. */
  hasRemember: boolean
  /** Merged saved and default placements for unlocked collectibles. */
  placements: Record<string, DioramaPlacement>
  /** Companion character standing at the center of the island. */
  companionCharacter: CompanionCharacter
  /** Trigger a short celebration jump after earning a new growth mark. */
  celebrating?: boolean | undefined
  /** Whether the rewards album is currently visible in the workbench. */
  visible: boolean
  /** Whether the rewards ledger is writable for placement saves. */
  available: boolean
  /** Whether a reward command is currently in flight. */
  busy: boolean
  /** Current settings revision used for optimistic locking and conflict notices. */
  revision: number
  /** Persist an edited placement map for the active theme. */
  onSavePlacements(placements: Record<string, DioramaPlacement>): Promise<void>
  /** Optional host TTS callback for reading collectible facts aloud. */
  synthesizeSpeech?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  /** Localized names and fun facts for every collectible id. */
  itemMeta: Record<DioramaItemId, { name: string; fact: string }>
  /** Show inline collectible buttons outside edit mode; embedded album views can rely on their own grid. */
  showItemPicker?: boolean | undefined
  /** Optional parent-child agreement shown as a memorial banner and compact status badge. */
  agreement?: { title: string; fulfilledAt: number | null } | null | undefined
  /** Accumulated parent-child agreement progress from 0 to 5. */
  agreementProgress?: number | undefined
  /** Launch a subject shortcut when a landmark or quick button is activated. */
  onLaunchSubject?: ((subject: 'math' | 'chinese' | 'english') => void) | undefined
  /** Open the parent-child agreement view from the banner or status badge. */
  onOpenAgreement?: (() => void) | undefined
  /** Locale translator for all user-visible copy. */
  t: Translate
}

interface DioramaTag {
  item?: DioramaItemId
  slot?: number
  landmark?: 'math' | 'chinese' | 'english'
  agreement?: boolean
}

function isValidSlot(value: number): boolean {
  return Number.isInteger(value) && value >= 0 && value < SLOT_COUNT
}

function normalizePlacements(
  theme: RewardTheme,
  unlockedIds: readonly DioramaItemId[],
  source: Record<string, DioramaPlacement>,
): Record<string, DioramaPlacement> {
  const result: Record<string, DioramaPlacement> = {}
  const used = new Set<number>()
  for (const itemId of unlockedIds) {
    const candidate = source[itemId]
    if (!candidate || !isValidSlot(candidate.slot) || used.has(candidate.slot)) continue
    const facing = Number.isInteger(candidate.facing) && candidate.facing >= 0 && candidate.facing <= 3 ? candidate.facing : 0
    result[itemId] = { slot: candidate.slot, facing }
    used.add(candidate.slot)
  }
  const defaults = DEFAULT_DIORAMA_SLOTS[theme]
  for (let slot = 0; slot < defaults.length; slot += 1) {
    const itemId = defaults[slot]
    if (!itemId || !unlockedIds.includes(itemId) || result[itemId]) continue
    let targetSlot = slot
    if (used.has(targetSlot)) {
      const free = Array.from({ length: SLOT_COUNT }, (_, index) => index).find(index => !used.has(index))
      if (free === undefined) continue
      targetSlot = free
    }
    result[itemId] = { slot: targetSlot, facing: 0 }
    used.add(targetSlot)
  }
  for (const itemId of unlockedIds) {
    if (result[itemId]) continue
    const free = Array.from({ length: SLOT_COUNT }, (_, index) => index).find(index => !used.has(index))
    if (free === undefined) continue
    result[itemId] = { slot: free, facing: 0 }
    used.add(free)
  }
  return result
}

function findDioramaTag(object: Object3D, theme: RewardTheme): DioramaTag | undefined {
  let current: Object3D | null = object
  while (current) {
    const data = current.userData
    const item = DIORAMA_THEME_ITEMS[theme].find(candidate => candidate === data.dioramaItem)
    if (item) return { item }
    if (data.dioramaLandmark === 'math' || data.dioramaLandmark === 'chinese' || data.dioramaLandmark === 'english') {
      return { landmark: data.dioramaLandmark }
    }
    if (data.dioramaAgreement === true) return { agreement: true }
    if (typeof data.dioramaSlot === 'number') return { slot: data.dioramaSlot }
    current = current.parent
  }
  return undefined
}

/**
 * Render the reward diorama in WebGL when available, falling back to an accessible 2D picture book.
 * @param props - Theme, unlocked items, placements, companion character and localized copy.
 * @returns Interactive diorama stage with item facts, reading controls and placement editing.
 */
export function RewardDiorama({
  theme,
  unlockedIds,
  hasRemember,
  placements,
  companionCharacter,
  celebrating,
  visible,
  available,
  busy,
  revision,
  onSavePlacements,
  synthesizeSpeech,
  itemMeta,
  showItemPicker = true,
  agreement,
  agreementProgress,
  onLaunchSubject,
  onOpenAgreement,
  t,
}: RewardDioramaProps) {
  const [mode, setMode] = useState<'3d' | '2d'>('3d')
  const [webglSupported] = useState(() => probeWebGLSupport())
  const [contextLost, setContextLost] = useState(false)
  const [slotLost, setSlotLost] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Record<string, DioramaPlacement>>({})
  const [draftBaseRevision, setDraftBaseRevision] = useState(revision)
  const [selectedItem, setSelectedItem] = useState<DioramaItemId | undefined>(undefined)
  const [notice, setNotice] = useState('')
  const [reading, setReading] = useState(false)
  const [saving, setSaving] = useState(false)

  const examQuiet = useSyncExternalStore(subscribeCompanionBus, isCompanionExamQuiet)
  const audioState = useSyncExternalStore(subscribeCompanionBus, companionAudioState)
  const unlockedKey = unlockedIds.join(',')
  const normalizedPlacements = normalizePlacements(theme, unlockedIds, placements)
  const activePlacements = editing ? normalizePlacements(theme, unlockedIds, draft) : normalizedPlacements
  const activePlacementsKey = JSON.stringify(activePlacements)
  const agreementKey = agreement ? `${agreement.title}\u0000${agreement.fulfilledAt ?? 'null'}\u0000${agreementProgress ?? 0}` : ''
  const conflict = editing && draftBaseRevision !== revision
  const selectedMeta = selectedItem ? itemMeta[selectedItem] : undefined
  const use3d = visible && mode === '3d' && !examQuiet && webglSupported && !contextLost && !slotLost

  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<SceneStageHandle | undefined>(undefined)
  const orbitRef = useRef<OrbitState | undefined>(undefined)
  const itemRigsRef = useRef<Map<DioramaItemId, DioramaItemRig>>(new Map())
  const slotRingsRef = useRef<Map<number, Mesh>>(new Map())
  const playerRef = useRef<CompanionSpeechPlayer | undefined>(undefined)
  const synthesizeRef = useRef(synthesizeSpeech)
  synthesizeRef.current = synthesizeSpeech
  const editingRef = useRef(editing)
  editingRef.current = editing
  const selectedRef = useRef(selectedItem)
  selectedRef.current = selectedItem
  const celebratingRef = useRef(celebrating === true)
  celebratingRef.current = celebrating === true
  const activePlacementsRef = useRef(activePlacements)
  activePlacementsRef.current = activePlacements
  const onLaunchSubjectRef = useRef(onLaunchSubject)
  onLaunchSubjectRef.current = onLaunchSubject
  const onOpenAgreementRef = useRef(onOpenAgreement)
  onOpenAgreementRef.current = onOpenAgreement

  function launchSubject(subject: 'math' | 'chinese' | 'english'): void {
    onLaunchSubjectRef.current?.(subject)
  }

  function openAgreement(): void {
    onOpenAgreementRef.current?.()
  }

  function saveStageSnapshot(): void {
    try {
      const stage = stageRef.current
      if (!stage) return
      const dataUrl = stage.captureSnapshot()
      if (!dataUrl) return
      saveDioramaSnapshot({ theme, dataUrl, capturedAt: Date.now(), unlockedCount: unlockedIds.length })
    } catch {
      // Snapshot capture is best-effort and must not affect diorama interaction.
    }
  }

  function selectItem(itemId: DioramaItemId): void {
    if (!unlockedIds.includes(itemId)) return
    setSelectedItem(itemId)
    setNotice('')
  }

  function moveSelectedToSlot(slot: number): void {
    if (!isValidSlot(slot)) return
    const itemId = selectedItem
    if (!itemId) {
      setNotice(t('dioramaSelectItem'))
      return
    }
    const current = normalizePlacements(theme, unlockedIds, draft)
    const occupant = Object.entries(current).find(([id, placement]) => id !== itemId && placement.slot === slot)
    if (occupant) {
      setNotice(t('dioramaSlotOccupied'))
      return
    }
    const facing = current[itemId]?.facing ?? 0
    setDraft({ ...current, [itemId]: { slot, facing } })
    setNotice('')
  }

  function rotateSelected(): void {
    const itemId = selectedItem
    if (!itemId) return
    const current = normalizePlacements(theme, unlockedIds, draft)
    const placement = current[itemId] ?? { slot: 0, facing: 0 }
    setDraft({ ...current, [itemId]: { slot: placement.slot, facing: (placement.facing + 1) % 4 } })
    setNotice('')
  }

  const tapActionsRef = useRef({ selectItem, moveSelectedToSlot, launchSubject, openAgreement })
  tapActionsRef.current = { selectItem, moveSelectedToSlot, launchSubject, openAgreement }

  useEffect(() => {
    const player = createCompanionSpeechPlayer({
      synthesize: (request, signal) => synthesizeRef.current
        ? synthesizeRef.current(request, signal)
        : Promise.resolve<TtsReply>({ mode: 'browser' }),
      onMouth: () => {},
      onPlaying: setReading,
    })
    playerRef.current = player
    const unsubscribe = onCompanionInterrupt(() => player.stop())
    return () => {
      unsubscribe()
      player.dispose()
      playerRef.current = undefined
    }
  }, [])

  useEffect(() => {
    if (!visible || examQuiet) playerRef.current?.stop()
  }, [visible, examQuiet, theme])

  useEffect(() => {
    if (audioState !== 'free') playerRef.current?.stop()
  }, [audioState])

  useEffect(() => {
    setEditing(false)
    setDraft({})
    setNotice('')
    setSelectedItem(undefined)
    setContextLost(false)
    setSlotLost(false)
  }, [theme])

  useEffect(() => {
    if (selectedItem !== undefined && !unlockedIds.includes(selectedItem)) setSelectedItem(undefined)
  }, [unlockedKey])

  // Reserve the single companion WebGL channel before mounting the diorama stage.
  useEffect(() => {
    if (!use3d) return
    webglSlots.acquire('companion', {
      id: DIORAMA_LEASE_ID,
      channel: 'companion',
      onEvict: () => {
        const stage = stageRef.current
        const snapshot = stage?.captureSnapshot()
        stageRef.current = undefined
        stage?.dispose()
        setSlotLost(true)
        return snapshot
      },
    })
    return () => {
      const stage = stageRef.current
      if (stage) {
        stageRef.current = undefined
        stage.dispose()
      }
      webglSlots.release('companion', DIORAMA_LEASE_ID)
    }
  }, [use3d])

  // Build the Three.js diorama scene whenever the visible content set changes.
  useEffect(() => {
    if (!use3d) return
    const container = containerRef.current
    if (!container) return
    const collector = createResourceCollector()
    const scene = new Scene()
    addToyLighting(scene)
    const camera = new PerspectiveCamera(38, 1, 0.1, 30)
    const orbit = orbitRef.current ?? (orbitRef.current = createOrbitState({ polar: 0.94, azimuth: 0.28 }))

    const base = buildDioramaBase(theme, collector)
    scene.add(base)
    const landmarks = buildDioramaLandmarks(theme, collector)
    scene.add(landmarks.group)
    const banner = agreement
      ? buildAgreementBanner(theme, agreementProgress ?? 0, agreement.fulfilledAt !== null, collector)
      : undefined
    if (banner) scene.add(banner.group)
    const rings = new Map<number, Mesh>()
    base.traverse(object => {
      if (object instanceof Mesh && typeof object.userData.dioramaSlot === 'number') {
        const slot = object.userData.dioramaSlot
        rings.set(slot, object)
        object.visible = editingRef.current
      }
    })
    slotRingsRef.current = rings

    const rigs = new Map<DioramaItemId, DioramaItemRig>()
    for (const itemId of unlockedIds) {
      const rig = buildDioramaItem(itemId, collector)
      const placement = activePlacementsRef.current[itemId]
      if (placement) {
        const slotPosition = DIORAMA_SLOTS[theme][placement.slot]
        if (slotPosition) {
          rig.group.position.set(slotPosition.x, slotPosition.y, slotPosition.z)
          rig.group.rotation.y = placement.facing * Math.PI / 2
        }
      }
      scene.add(rig.group)
      rigs.set(itemId, rig)
    }
    itemRigsRef.current = rigs

    const companion = createCompanionCharacterGroup(companionCharacter, collector)
    const groundY = DIORAMA_SLOTS[theme][0]?.y ?? 0.13
    companion.group.position.set(0, groundY, 0)
    companion.group.scale.setScalar(0.42)
    scene.add(companion.group)

    const starlight = hasRemember ? buildRememberStarlight(theme, collector) : undefined
    if (starlight) scene.add(starlight.group)

    const raycaster = new Raycaster()
    const pointer = new Vector2()
    const cameraTarget = new Vector3(0, 0.28, 0)
    const cameraRadius = 5.1

    const handleTap = (ndcX: number, ndcY: number): void => {
      pointer.set(ndcX, ndcY)
      raycaster.setFromCamera(pointer, camera)
      const itemRoots = [...rigs.values()].map(rig => rig.group)
      const targets = editingRef.current
        ? [...itemRoots, ...rings.values()]
        : [...itemRoots, landmarks.group, ...(banner ? [banner.group] : [])]
      const hits = raycaster.intersectObjects(targets, true)
      for (const hit of hits) {
        const tag = findDioramaTag(hit.object, theme)
        if (!tag) continue
        if (tag.landmark) {
          tapActionsRef.current.launchSubject(tag.landmark)
          return
        }
        if (tag.agreement) {
          tapActionsRef.current.openAgreement()
          return
        }
        if (tag.item) {
          tapActionsRef.current.selectItem(tag.item)
          return
        }
        if (tag.slot !== undefined && editingRef.current) {
          tapActionsRef.current.moveSelectedToSlot(tag.slot)
          return
        }
      }
    }

    let detachPointer: (() => void) | undefined
    let stage: SceneStageHandle | undefined
    stage = mountSceneStage(container, {
      scene,
      camera,
      orbit,
      onFrame: frame => {
        const sinPolar = Math.sin(frame.orbit.polar)
        camera.position.set(
          cameraTarget.x + cameraRadius * sinPolar * Math.sin(frame.orbit.azimuth),
          cameraTarget.y + cameraRadius * Math.cos(frame.orbit.polar),
          cameraTarget.z + cameraRadius * sinPolar * Math.cos(frame.orbit.azimuth),
        )
        camera.lookAt(cameraTarget)
        for (const [itemId, rig] of rigs) rig.update(frame.time, itemId === selectedRef.current)
        landmarks.update(frame.time, frame.reducedMotion)
        banner?.update(frame.time, frame.reducedMotion)
        companion.update(frame.time, frame.dt, {
          celebrating: celebratingRef.current,
          reducedMotion: frame.reducedMotion,
        })
        starlight?.update(frame.time, frame.reducedMotion)
      },
      onContextLost: () => setContextLost(true),
      dispose: () => {
        detachPointer?.()
        collector.dispose()
        if (stageRef.current === stage) stageRef.current = undefined
        if (itemRigsRef.current === rigs) itemRigsRef.current = new Map()
        if (slotRingsRef.current === rings) slotRingsRef.current = new Map()
      },
    })
    stageRef.current = stage
    detachPointer = attachOrbitPointer(container, orbit, { onTap: handleTap })
    let snapshotFrame: number | undefined
    if (typeof requestAnimationFrame === 'function') {
      snapshotFrame = requestAnimationFrame(() => {
        snapshotFrame = undefined
        if (stageRef.current === stage) saveStageSnapshot()
      })
    }

    return () => {
      if (snapshotFrame !== undefined && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(snapshotFrame)
      detachPointer?.()
      stage?.dispose()
      if (stageRef.current === stage) stageRef.current = undefined
    }
  }, [use3d, theme, unlockedKey, hasRemember, companionCharacter, agreementKey])

  // Keep item positions and quarter-turn facings in sync while editing without rebuilding the scene.
  useEffect(() => {
    if (!use3d) return
    for (const [itemId, rig] of itemRigsRef.current) {
      const placement = activePlacements[itemId]
      if (!placement) continue
      const slotPosition = DIORAMA_SLOTS[theme][placement.slot]
      if (!slotPosition) continue
      rig.group.position.set(slotPosition.x, slotPosition.y, slotPosition.z)
      rig.group.rotation.y = placement.facing * Math.PI / 2
    }
  }, [use3d, theme, activePlacementsKey])

  useEffect(() => {
    for (const ring of slotRingsRef.current.values()) ring.visible = editing
  }, [editing, use3d])

  function startEditing(): void {
    if (busy || !available) return
    setDraft(normalizePlacements(theme, unlockedIds, normalizedPlacements))
    setDraftBaseRevision(revision)
    setEditing(true)
    setNotice('')
    if (!selectedItem || !unlockedIds.includes(selectedItem)) {
      const first = unlockedIds[0]
      if (first) setSelectedItem(first)
    }
  }

  function cancelEditing(): void {
    setEditing(false)
    setDraft({})
    setNotice('')
  }

  async function saveDraft(): Promise<void> {
    if (saving || busy || !available || conflict) return
    setSaving(true)
    try {
      await onSavePlacements(normalizePlacements(theme, unlockedIds, draft))
      setEditing(false)
      setDraft({})
      setNotice('')
      saveStageSnapshot()
    } catch {
      // The parent already reports the failure; keep the draft for another attempt.
    } finally {
      setSaving(false)
    }
  }

  function switchMode(next: '3d' | '2d'): void {
    if (next === '3d') {
      setContextLost(false)
      setSlotLost(false)
    }
    setMode(next)
  }

  function toggleRead(): void {
    if (!selectedItem || !selectedMeta) return
    if (reading) {
      playerRef.current?.stop()
      setReading(false)
      return
    }
    if (examQuiet) return
    if (companionAudioState() !== 'free') {
      setNotice(t('dioramaAudioBusy'))
      return
    }
    setNotice('')
    void playerRef.current?.play(selectedMeta.fact, 1)
  }

  return <section className={css.diorama} aria-label={t('dioramaStageLabel')} data-diorama-mode={mode} data-diorama-3d={use3d ? 'true' : 'false'}>
    <div className={css.toolbar}>
      <div className={css.modeSwitch}>
        <button type="button" className={css.modeButton} aria-pressed={mode === '3d'} onClick={() => switchMode('3d')}>{t('dioramaMode3d')}</button>
        <button type="button" className={css.modeButton} aria-pressed={mode === '2d'} onClick={() => switchMode('2d')}>{t('dioramaMode2d')}</button>
      </div>
      {!editing && <button type="button" className={css.action} disabled={busy || !available} onClick={startEditing}>{t('dioramaEdit')}</button>}
    </div>

    {examQuiet && <p className={css.notice} role="status">{t('dioramaExamQuiet')}</p>}
    {visible && !examQuiet && mode === '3d' && !use3d && <p className={css.notice} role="status">{t('dioramaFallback')}</p>}

    {use3d
      ? <div key="diorama-3d" ref={containerRef} className={css.stage} />
      : <div key="diorama-2d" className={css.stage}>
          <img className={css.art} src={'data:image/svg+xml,' + encodeURIComponent(rewardArt(theme, selectedItem ? DIORAMA_ART_CHARACTER[selectedItem] : '', true))} alt="" aria-hidden="true" />
        </div>}

    {!editing && (onLaunchSubject || agreement) && <div className={css.shortcuts}>
      {onLaunchSubject && <div className={css.landmarks} role="group" aria-label={t('dioramaLandmarksLabel')}>
        <button type="button" className={css.landmarkButton} onClick={() => onLaunchSubject('math')}>{t('dioramaLandmarkMath')}</button>
        <button type="button" className={css.landmarkButton} onClick={() => onLaunchSubject('chinese')}>{t('dioramaLandmarkChinese')}</button>
        <button type="button" className={css.landmarkButton} onClick={() => onLaunchSubject('english')}>{t('dioramaLandmarkEnglish')}</button>
      </div>}
      {agreement && <button
        type="button"
        className={css.agreementBadge}
        aria-label={t('dioramaAgreementBadge').replace('{title}', agreement.title)}
        disabled={!onOpenAgreement}
        onClick={() => onOpenAgreement?.()}
      >
        <small>{t(agreement.fulfilledAt !== null ? 'rwFamilyDone' : (agreementProgress ?? 0) >= 5 ? 'rwFamilyReady' : 'rwFamilyWaiting')}</small>
        <strong>{agreement.title}</strong>
      </button>}
    </div>}

    {(editing || showItemPicker) && <div className={css.items} role="group" aria-label={t('dioramaSelectItem')}>
      {unlockedIds.map(itemId => <button
        key={itemId}
        type="button"
        className={css.itemButton + (selectedItem === itemId ? ' ' + css.itemSelected : '')}
        aria-pressed={selectedItem === itemId}
        onClick={() => selectItem(itemId)}
      >
        {itemMeta[itemId].name}
      </button>)}
    </div>}

    {selectedMeta && <div className={css.fact}>
      <strong>{selectedMeta.name}</strong>
      <p>{selectedMeta.fact}</p>
      <button type="button" className={css.action} disabled={examQuiet} onClick={toggleRead}>
        {t(reading ? 'dioramaStopRead' : 'dioramaReadFact')}
      </button>
    </div>}

    {notice && <p className={css.alert} role="alert">{notice}</p>}

    {editing && <div className={css.editPanel}>
      <p className={css.hint}>{t('dioramaEditHelp')}</p>
      <p className={css.hint}>{t('dioramaMoveHint')}</p>
      <div className={css.slotGrid}>
        {Array.from({ length: SLOT_COUNT }, (_, slot) => {
          const occupantId = Object.entries(activePlacements).find(([, placement]) => placement.slot === slot)?.[0]
          const occupant = occupantId && unlockedIds.includes(occupantId as DioramaItemId) ? occupantId as DioramaItemId : undefined
          const slotName = t('dioramaSlotLabel').replace('{n}', String(slot + 1))
          return <button
            key={slot}
            type="button"
            className={css.slotButton + (occupant ? ' ' + css.slotOccupied : '')}
            aria-label={slotName}
            onClick={() => moveSelectedToSlot(slot)}
          >
            <span>{slotName}</span>
            {occupant && <small>{itemMeta[occupant].name}</small>}
          </button>
        })}
      </div>
      <div className={css.editActions}>
        <button type="button" className={css.action} disabled={!selectedItem} onClick={rotateSelected}>{t('dioramaRotate')}</button>
        <button type="button" className={css.action + ' ' + css.primary} disabled={busy || saving || !available || conflict} onClick={() => void saveDraft()}>{t('dioramaSave')}</button>
        <button type="button" className={css.action} disabled={saving} onClick={cancelEditing}>{t('dioramaCancel')}</button>
      </div>
      {conflict && <div className={css.alert} role="alert">
        <p>{t('dioramaConflict')}</p>
        <button type="button" className={css.action} onClick={() => setDraftBaseRevision(revision)}>{t('dioramaRebase')}</button>
      </div>}
    </div>}
  </section>
}
