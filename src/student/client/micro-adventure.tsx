/** Five-minute micro adventure banner with a lazy 3D vehicle stage and an accessible 2D fallback. */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { PerspectiveCamera, Scene } from 'three'
import type { RewardTheme } from '../rewards/schema.ts'
import type { Translate } from './locales.ts'
import { buildAdventureVehicle, type AdventureVehicleRig } from './scene3d/diorama-models.ts'
import { addToyLighting, createResourceCollector } from './scene3d/materials.ts'
import { webglSlots } from './scene3d/slot-manager.ts'
import { mountSceneStage, probeWebGLSupport, type SceneStageHandle } from './scene3d/stage.ts'
import { isCompanionExamQuiet, subscribeCompanionBus } from './companion/companion-bus.ts'
import css from './micro-adventure.module.css'

const ADVENTURE_MODE_KEY = 'study-practice-adventure-mode:v1'
const MICRO_ADVENTURE_LEASE_ID = 'micro-adventure'

/** Props for the five-minute micro adventure banner embedded at the top of local practice. */
export interface MicroAdventureProps {
  /** Reward theme selecting the ocean submarine, forest bridge or space rocket story. */
  theme: RewardTheme
  /** Number of local practice questions in this round, from 1 to 10. */
  totalSteps: number
  /** Number of questions already answered or revealed in this round. */
  completedSteps: number
  /** True when the whole practice round has finished. */
  finished: boolean
  /** Current practice presentation mode. */
  mode: 'standard' | 'adventure'
  /** Notify the host when the learner switches between standard practice and micro adventure. */
  onModeChange(mode: 'standard' | 'adventure'): void
  /** Open the growth diorama album from the gentle wrap-up bar. */
  onOpenRewards?: (() => void) | undefined
  /** End the round and rest from the gentle wrap-up bar. */
  onRest?: (() => void) | undefined
  /** Locale translator for all visible copy. */
  t: Translate
}

function clampStep(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min
  return Math.min(max, Math.max(min, Math.round(value)))
}

function AdventureFallbackSvg({
  theme,
  total,
  done,
  label,
}: {
  theme: RewardTheme
  total: number
  done: number
  label: string
}) {
  const slots = Array.from({ length: total }, (_, index) => index)
  if (theme === 'ocean') {
    return <svg viewBox="0 0 240 120" role="img" aria-label={label}>
      <ellipse cx="112" cy="70" rx="58" ry="24" className={css.svgHull} />
      <rect x="104" y="42" width="26" height="18" rx="6" className={css.svgHull} />
      <rect x="116" y="28" width="3" height="14" rx="1.5" className={css.svgHull} />
      <rect x="172" y="54" width="6" height="32" rx="3" className={css.svgHull} />
      <circle cx="84" cy="70" r="6" className={css.svgWindow} />
      <circle cx="106" cy="70" r="6" className={css.svgWindow} />
      <circle cx="128" cy="70" r="6" className={css.svgWindow} />
      {slots.map(index => {
        const x = total === 1 ? 107 : 62 + (index / (total - 1)) * 90
        return <rect key={index} x={x} y="16" width="11" height="9" rx="2.5" className={index < done ? css.svgSolid : css.svgGhost} />
      })}
    </svg>
  }
  if (theme === 'forest') {
    const allDone = done >= total
    return <svg viewBox="0 0 240 120" role="img" aria-label={label}>
      <rect x="18" y="42" width="30" height="42" rx="6" className={css.svgBank} />
      <rect x="192" y="42" width="30" height="42" rx="6" className={css.svgBank} />
      <rect x="48" y="48" width="144" height="30" rx="12" className={css.svgWater} />
      <circle cx="42" cy="34" r="5" className={allDone ? css.svgLit : css.svgGhost} />
      <circle cx="198" cy="34" r="5" className={allDone ? css.svgLit : css.svgGhost} />
      {slots.map(index => {
        const spacing = 140 / total
        const x = 50 + index * spacing
        const width = Math.max(6, spacing * 0.72)
        const lift = Math.sin(((index + 0.5) / total) * Math.PI) * 8
        return <rect key={index} x={x} y={62 - lift} width={width} height="10" rx="2" className={index < done ? css.svgSolid : css.svgGhost} />
      })}
    </svg>
  }
  const allDone = done >= total
  return <svg viewBox="0 0 240 120" role="img" aria-label={label}>
    <rect x="104" y="30" width="32" height="60" rx="15" className={css.svgHull} />
    <path d="M104 32 L120 10 L136 32 Z" className={css.svgAccent} />
    <circle cx="120" cy="54" r="7" className={css.svgWindow} />
    <path d="M104 84 L120 112 L136 84 Z" className={allDone ? css.svgFlame : css.svgGhost} />
    {slots.map(index => {
      const isLeft = index % 2 === 0
      const row = Math.floor(index / 2)
      const x = isLeft ? 68 : 148
      const y = 42 + row * 16
      return <rect key={index} x={x} y={y} width="24" height="9" rx="3" className={index < done ? css.svgSolid : css.svgGhost} />
    })}
  </svg>
}

/**
 * Render the mode switch and, in adventure mode, the gentle vehicle assembly stage.
 * The stage uses a lazily owned WebGL `aid` slot with a fixed-height container and falls back to SVG.
 * @param props - Theme, progress counts, mode preference callbacks, wrap-up actions and translator.
 * @returns The micro adventure banner, or null while a formal exam keeps the companion quiet.
 */
export function MicroAdventureBanner({
  theme,
  totalSteps,
  completedSteps,
  finished,
  mode,
  onModeChange,
  onOpenRewards,
  onRest,
  t,
}: MicroAdventureProps) {
  const examQuiet = useSyncExternalStore(subscribeCompanionBus, isCompanionExamQuiet)
  const [webglSupported] = useState(() => probeWebGLSupport())
  const [contextLost, setContextLost] = useState(false)
  const [slotLost, setSlotLost] = useState(false)
  const containerRef = useRef<HTMLDivElement>(null)
  const stageRef = useRef<SceneStageHandle | undefined>(undefined)
  const vehicleRef = useRef<AdventureVehicleRig | undefined>(undefined)
  const total = clampStep(totalSteps, 1, 10)
  const done = clampStep(completedSteps, 0, total)
  const active = !examQuiet && mode === 'adventure'
  const use3d = active && webglSupported && !contextLost && !slotLost
  const doneRef = useRef(done)
  doneRef.current = done

  useEffect(() => {
    if (!use3d) return
    webglSlots.acquire('aid', {
      id: MICRO_ADVENTURE_LEASE_ID,
      channel: 'aid',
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
      webglSlots.release('aid', MICRO_ADVENTURE_LEASE_ID)
    }
  }, [use3d])

  useEffect(() => {
    if (!use3d) return
    const container = containerRef.current
    if (!container) return
    const collector = createResourceCollector()
    const scene = new Scene()
    addToyLighting(scene)
    const camera = new PerspectiveCamera(38, 1, 0.1, 30)
    const vehicle = buildAdventureVehicle(theme, total, collector)
    vehicle.setCompleted(doneRef.current)
    scene.add(vehicle.group)
    vehicleRef.current = vehicle
    let stage: SceneStageHandle | undefined
    stage = mountSceneStage(container, {
      scene,
      camera,
      onFrame: frame => {
        const azimuth = 0.35 + (frame.reducedMotion ? 0 : Math.sin(frame.time * 0.22) * 0.2)
        const radius = 2.9
        camera.position.set(Math.sin(azimuth) * radius, 1.35, Math.cos(azimuth) * radius)
        camera.lookAt(0, 0.35, 0)
        vehicle.update(frame.time, frame.reducedMotion)
      },
      onContextLost: () => setContextLost(true),
      dispose: () => {
        collector.dispose()
        if (vehicleRef.current === vehicle) vehicleRef.current = undefined
        if (stageRef.current === stage) stageRef.current = undefined
      },
    })
    stageRef.current = stage
    return () => {
      stage?.dispose()
      if (stageRef.current === stage) stageRef.current = undefined
    }
  }, [use3d, theme, total])

  useEffect(() => {
    if (use3d) vehicleRef.current?.setCompleted(done)
  }, [use3d, theme, total, done])

  function changeMode(next: 'standard' | 'adventure'): void {
    try {
      if (typeof window !== 'undefined') window.localStorage.setItem(ADVENTURE_MODE_KEY, next)
    } catch {
      // Local preference storage is best-effort.
    }
    onModeChange(next)
  }

  if (examQuiet) return null

  const headingKey = theme === 'ocean'
    ? 'adventureOceanTitle'
    : theme === 'forest'
      ? 'adventureForestTitle'
      : 'adventureSpaceTitle'
  const heading = t(headingKey).replace('{n}', String(total))

  return <section className={css.banner} aria-label={t('adventureModeGroup')} data-adventure-mode={mode} data-adventure-3d={use3d ? 'true' : 'false'}>
    <div className={css.modeBar} role="group" aria-label={t('adventureModeGroup')}>
      <button type="button" className={css.modeButton} aria-pressed={mode === 'standard'} onClick={() => changeMode('standard')}>{t('adventureModeStandard')}</button>
      <button type="button" className={css.modeButton} aria-pressed={mode === 'adventure'} onClick={() => changeMode('adventure')}>{t('adventureModeAdventure')}</button>
    </div>
    {active && <>
      <div className={css.heading}>
        <strong>{heading}</strong>
        <small className={css.progress} role="status">{t('adventureProgress').replace('{done}', String(done)).replace('{total}', String(total))}</small>
      </div>
      {use3d
        ? <div key="adventure-3d" ref={containerRef} className={css.stage} role="img" aria-label={t('adventureStageLabel')} />
        : <div key="adventure-2d" className={css.stage}>
            <AdventureFallbackSvg theme={theme} total={total} done={done} label={t('adventureFallback2d')} />
          </div>}
      {finished && <div className={css.done} role="status">
        <p>{t('adventureDoneTitle')}</p>
        <div className={css.actions}>
          {onOpenRewards && <button type="button" className={css.primaryAction} onClick={onOpenRewards}>{t('adventureOpenRewards')}</button>}
          {onRest && <button type="button" className={css.action} onClick={onRest}>{t('adventureRest')}</button>}
        </div>
      </div>}
    </>}
  </section>
}
