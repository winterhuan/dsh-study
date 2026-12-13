/** Interactive learning companion stage supporting bottom-right/bottom-left floating dock, drag repositioning, and sidebar embedding. */
import { Component, Suspense, lazy, useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { TtsReply, TtsRequest } from '../../tts/config.ts'
import type { RewardTheme } from '../../rewards/schema.ts'
import type { Translate } from '../locales.ts'
import type { AvatarRenderer, CompanionCharacter, CompanionMood } from './avatar-renderer.ts'
import { SvgCompanionAvatar } from './avatar-svg.tsx'
import {
  getCompanionLastSpokenTurn,
  readCompanionBus,
  readCompanionPrefs,
  setCompanionLastSpokenTurn,
  subscribeCompanionBus,
  updateCompanionPrefs,
  type CompanionBusState,
  type CompanionPlacement,
  type CompanionPrefs,
} from './companion-bus.ts'
import { deriveCompanionGuide, type CompanionActionKind } from './companion-guide.ts'
import { createCompanionSpeechPlayer, type CompanionSpeechPlayer, type SpeechEngineKind } from './speech-player.ts'
import css from './companion.module.css'

const LazyThreeCompanionAvatar = lazy(() => import('./avatar-3d.tsx').then(mod => ({ default: mod.ThreeCompanionAvatar })))

class AvatarChunkBoundary extends Component<{ fallback: ReactNode; onError: () => void; children: ReactNode }, { failed: boolean }> {
  override state = { failed: false }
  static getDerivedStateFromError(): { failed: boolean } { return { failed: true } }
  override componentDidCatch(): void { this.props.onError() }
  override render(): ReactNode { return this.state.failed ? this.props.fallback : this.props.children }
}

const CHARACTERS: readonly CompanionCharacter[] = ['teacher', 'otter', 'fox', 'astronaut']
const PLACEMENTS: readonly CompanionPlacement[] = ['bottom-right', 'bottom-left', 'sidebar']
const CHARACTER_LABELS = {
  teacher: 'compCharTeacher',
  otter: 'compCharOtter',
  fox: 'compCharFox',
  astronaut: 'compCharAstronaut',
} as const
const PLACEMENT_LABELS = {
  'bottom-right': 'compPlaceRight',
  'bottom-left': 'compPlaceLeft',
  sidebar: 'compPlaceSidebar',
} as const

function defaultCharacterForTheme(theme: RewardTheme | null | undefined): CompanionCharacter {
  if (theme === 'ocean') return 'otter'
  if (theme === 'forest') return 'fox'
  if (theme === 'space') return 'astronaut'
  return 'teacher'
}

export interface CompanionStageProps {
  sessionId: string
  visible: boolean
  working: boolean
  floating?: boolean | undefined
  rewardTheme?: RewardTheme | null | undefined
  pendingRewards: number
  showOnboarding: boolean
  inProgressExamTitle?: string | undefined
  resumeListeningSentence?: number | undefined
  resumeRecitationSentence?: number | undefined
  recommendedTopicTitle?: string | undefined
  readyCourseTitle?: string | undefined
  synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  renderer?: AvatarRenderer | undefined
  onAction(kind: CompanionActionKind): void
  t: Translate
}

/** Persistent, collapsible companion stage driving 3D/2D avatars, lip-sync, drag positioning and next-step actions.
 * @param props - Session signals, workbench context, optional host TTS callback and localized copy.
 * @returns Companion stage or compact collapsed bar.
 */
export function CompanionStage({
  sessionId,
  visible,
  working,
  floating = false,
  rewardTheme,
  pendingRewards,
  showOnboarding,
  inProgressExamTitle,
  resumeListeningSentence,
  resumeRecitationSentence,
  recommendedTopicTitle,
  readyCourseTitle,
  synthesize,
  renderer,
  onAction,
  t,
}: CompanionStageProps) {
  const [prefs, setPrefs] = useState<CompanionPrefs>(() => readCompanionPrefs())
  const [mouthOpen, setMouthOpen] = useState(0)
  const [speaking, setSpeaking] = useState(false)
  const [engine, setEngine] = useState<SpeechEngineKind | undefined>(undefined)
  const [speechError, setSpeechError] = useState('')
  const [bus, setBus] = useState<CompanionBusState>(() => readCompanionBus(sessionId))
  const [pulseMood, setPulseMood] = useState<Extract<CompanionMood, 'encouraging' | 'celebrating'> | undefined>(undefined)
  const [dragOffset, setDragOffset] = useState<{ x: number; y: number } | undefined>(undefined)
  const [avatar3dReady, setAvatar3dReady] = useState(false)
  const [avatar3dFallback, setAvatar3dFallback] = useState(false)

  const stageRef = useRef<HTMLElement>(null)
  const dragAnchor = useRef<{ pointerId: number; startX: number; startY: number; baseX: number; baseY: number } | undefined>(undefined)
  const playerRef = useRef<CompanionSpeechPlayer | undefined>(undefined)
  const mouthOpenRef = useRef<number>(0)
  const lastMouthSync = useRef<number>(0)
  const lastSignalSeq = useRef<number>(0)
  const synthesizeRef = useRef(synthesize)
  synthesizeRef.current = synthesize

  const character = prefs.character ?? defaultCharacterForTheme(rewardTheme)
  const { collapsed, autoSpeak, rate, renderMode, placement } = prefs
  const direct3dMouthRef = useRef(false)
  direct3dMouthRef.current = !renderer && !collapsed && renderMode === '3d' && avatar3dReady && !avatar3dFallback

  useEffect(() => {
    if (renderMode !== '3d') { setAvatar3dReady(false); setAvatar3dFallback(false) }
  }, [renderMode])

  useEffect(() => {
    const sync = () => {
      setBus(readCompanionBus(sessionId))
      setPrefs(readCompanionPrefs())
    }
    sync()
    return subscribeCompanionBus(sync)
  }, [sessionId])

  useEffect(() => {
    const signal = bus.signal
    if (!signal || signal.sequence === lastSignalSeq.current) return
    lastSignalSeq.current = signal.sequence
    setPulseMood(signal.mood)
    const timer = window.setTimeout(() => setPulseMood(undefined), 3500)
    return () => window.clearTimeout(timer)
  }, [bus.signal])

  useEffect(() => {
    const player = createCompanionSpeechPlayer({
      synthesize: (request, signal) => synthesizeRef.current ? synthesizeRef.current(request, signal) : Promise.resolve({ mode: 'browser' }),
      onMouth: value => {
        mouthOpenRef.current = value
        if (direct3dMouthRef.current) return
        const now = performance.now()
        if (value === 0 || now - lastMouthSync.current >= 50) {
          lastMouthSync.current = now
          setMouthOpen(value)
        }
      },
      onPlaying: setSpeaking,
      onEngine: setEngine,
      onError: message => setSpeechError(message),
    })
    playerRef.current = player
    return () => { player.dispose(); playerRef.current = undefined }
  }, [sessionId])

  useEffect(() => {
    if (!visible) playerRef.current?.stop()
  }, [visible])

  const guide = deriveCompanionGuide({
    working,
    listening: bus.listening,
    speaking,
    signalMood: pulseMood,
    latestReplyText: bus.reply?.text,
    pendingRewards,
    showOnboarding,
    inProgressExamTitle,
    resumeListeningSentence,
    resumeRecitationSentence,
    recommendedTopicTitle,
    readyCourseTitle,
  }, t)

  useEffect(() => {
    if (!visible || collapsed || !autoSpeak || working || !bus.reply) return
    if (bus.reply.turn <= getCompanionLastSpokenTurn(sessionId)) return
    setCompanionLastSpokenTurn(sessionId, bus.reply.turn)
    setSpeechError('')
    void playerRef.current?.play(bus.reply.text, rate)
  }, [sessionId, visible, collapsed, autoSpeak, working, bus.reply?.turn, bus.reply?.text, rate])

  useEffect(() => {
    if (!floating || typeof window === 'undefined') return
    const clampCurrent = () => {
      const current = readCompanionPrefs()
      if (current.offsetX === 0 && current.offsetY === 0) return
      const clamped = clampOffset(current.offsetX, current.offsetY)
      if (clamped.x !== current.offsetX || clamped.y !== current.offsetY) {
        updateCompanionPrefs({ offsetX: clamped.x, offsetY: clamped.y })
      }
    }
    clampCurrent()
    window.addEventListener('resize', clampCurrent)
    return () => window.removeEventListener('resize', clampCurrent)
  }, [floating, placement, collapsed])

  function chooseCharacter(next: CompanionCharacter): void {
    updateCompanionPrefs({ character: next })
  }

  function cycleCharacter(): void {
    const next = CHARACTERS[(CHARACTERS.indexOf(character) + 1) % CHARACTERS.length]!
    chooseCharacter(next)
  }

  function cyclePlacement(): void {
    const next = PLACEMENTS[(PLACEMENTS.indexOf(placement) + 1) % PLACEMENTS.length]!
    setDragOffset(undefined)
    updateCompanionPrefs({ placement: next, offsetX: 0, offsetY: 0 })
  }

  function toggleSpeak(): void {
    setSpeechError('')
    if (speaking) { playerRef.current?.stop(); return }
    void playerRef.current?.play(guide.spokenText, rate)
  }

  function clampOffset(x: number, y: number): { x: number; y: number } {
    if (typeof window === 'undefined') return { x, y }
    const rect = stageRef.current?.getBoundingClientRect()
    const w = rect?.width ?? 320
    const h = rect?.height ?? 220
    const maxShiftX = Math.max(0, window.innerWidth - w - 32)
    const maxShiftY = Math.max(0, window.innerHeight - h - 48)
    const clampedX = placement === 'bottom-right'
      ? Math.max(-maxShiftX, Math.min(0, x))
      : Math.max(0, Math.min(maxShiftX, x))
    const clampedY = Math.max(-maxShiftY, Math.min(0, y))
    return { x: Math.round(clampedX), y: Math.round(clampedY) }
  }

  function onDragStart(event: PointerEvent<HTMLDivElement>): void {
    if (!floating) return
    if ((event.target as HTMLElement | null)?.closest('button, select, input, label')) return
    dragAnchor.current = { pointerId: event.pointerId, startX: event.clientX, startY: event.clientY, baseX: prefs.offsetX, baseY: prefs.offsetY }
    event.currentTarget.setPointerCapture?.(event.pointerId)
  }

  function onDragMove(event: PointerEvent<HTMLDivElement>): void {
    const anchor = dragAnchor.current
    if (!anchor || anchor.pointerId !== event.pointerId) return
    const next = clampOffset(anchor.baseX + (event.clientX - anchor.startX), anchor.baseY + (event.clientY - anchor.startY))
    setDragOffset(next)
  }

  function onDragEnd(event: PointerEvent<HTMLDivElement>): void {
    const anchor = dragAnchor.current
    if (!anchor || anchor.pointerId !== event.pointerId) return
    dragAnchor.current = undefined
    if (dragOffset) {
      updateCompanionPrefs({ offsetX: dragOffset.x, offsetY: dragOffset.y })
      setDragOffset(undefined)
    }
  }

  const personaLabel = t(CHARACTER_LABELS[character])
  const placementLabel = t(PLACEMENT_LABELS[placement])
  const avatarProps = {
    character, mood: guide.mood, mouthOpen, mouthOpenRef, speaking, label: personaLabel,
    onReady: () => { setAvatar3dReady(true); setAvatar3dFallback(false) },
    onFallback: () => { setAvatar3dReady(false); setAvatar3dFallback(true) },
  }
  const svgFallback = <SvgCompanionAvatar character={character} mood={guide.mood} mouthOpen={mouthOpen} speaking={speaking} label={personaLabel} />
  const avatarNode = renderer
    ? renderer(avatarProps)
    : renderMode === '3d' && !avatar3dFallback
      ? <AvatarChunkBoundary fallback={svgFallback} onError={() => { setAvatar3dReady(false); setAvatar3dFallback(true) }}>
          <Suspense fallback={svgFallback}><LazyThreeCompanionAvatar {...avatarProps} /></Suspense>
        </AvatarChunkBoundary>
      : svgFallback
  const effectiveOffset = dragOffset ?? { x: prefs.offsetX, y: prefs.offsetY }
  const floatingStyle = floating && (effectiveOffset.x !== 0 || effectiveOffset.y !== 0)
    ? { transform: `translate3d(${effectiveOffset.x}px, ${effectiveOffset.y}px, 0)` }
    : undefined

  if (collapsed) {
    return <section
      ref={stageRef}
      className={css.collapsed + (floating ? ' ' + css.floatingCard : '')}
      style={floatingStyle}
      aria-label={t('compTitle')}
      data-companion-placement={placement}
    >
      <div
        className={css.collapsedInfo + (floating ? ' ' + css.dragHandle : '')}
        title={floating ? t('compDragHint') : undefined}
        onPointerDown={onDragStart}
        onPointerMove={onDragMove}
        onPointerUp={onDragEnd}
        onPointerCancel={onDragEnd}
      >
        <div className={css.avatarWrap}><SvgCompanionAvatar character={character} mood={guide.mood} mouthOpen={mouthOpen} speaking={speaking} label={personaLabel} /></div>
        <span>{personaLabel}</span>
      </div>
      <div className={css.controls}>
        <Button size="sm" variant="ghost" onClick={toggleSpeak}>{t(speaking ? 'compStop' : 'compSpeak')}</Button>
        <Button size="sm" variant="ghost" aria-label={t('compSwitchPlacement')} onClick={cyclePlacement}>{placementLabel}</Button>
        <Button size="sm" variant="outline" onClick={() => updateCompanionPrefs({ collapsed: false })}>{t('compExpand')}</Button>
      </div>
    </section>
  }

  return <section
    ref={stageRef}
    className={css.stage + (floating ? ' ' + css.floatingCard : '')}
    style={floatingStyle}
    aria-label={t('compTitle')}
    data-companion-placement={placement}
  >
    <div
      className={css.topRow + (floating ? ' ' + css.dragHandle : '')}
      title={floating ? t('compDragHint') : undefined}
      onPointerDown={onDragStart}
      onPointerMove={onDragMove}
      onPointerUp={onDragEnd}
      onPointerCancel={onDragEnd}
    >
      <div className={css.titleGroup}>
        <strong>{personaLabel}</strong>
        {engine && <span className={css.engineBadge}>{t(engine === 'host' ? 'compEngineHost' : 'compEngineBrowser')}</span>}
      </div>
      <div className={css.controls}>
        <Button size="sm" variant="ghost" aria-label={t('compSwitchPlacement')} onClick={cyclePlacement}>{placementLabel}</Button>
        {!renderer && <Button size="sm" variant="outline" aria-label={t('compToggle3d')} onClick={() => updateCompanionPrefs({ renderMode: renderMode === '3d' ? '2d' : '3d' })}>{t(renderMode === '3d' ? 'compRender3d' : 'compRender2d')}</Button>}
        <Button size="sm" variant="ghost" onClick={() => { playerRef.current?.stop(); updateCompanionPrefs({ collapsed: true }) }}>{t('compCollapse')}</Button>
      </div>
    </div>

    <div className={css.body}>
      <button type="button" className={css.avatarButton} aria-label={t('compSwitchPersona')} onClick={cycleCharacter}>
        <div className={css.avatarWrap}>{avatarNode}</div>
      </button>
      <div className={css.bubble}>
        <p>{guide.message}</p>
        {guide.action && <Button className={css.bubbleAction} size="sm" variant="primary" onClick={() => onAction(guide.action!.kind)}>{guide.action.label}</Button>}
      </div>
    </div>

    <div className={css.controls}>
      <Button size="sm" variant={speaking ? 'primary' : 'outline'} onClick={toggleSpeak}>{t(speaking ? 'compStop' : 'compSpeak')}</Button>
      <label className={css.autoToggle}>
        <input type="checkbox" checked={autoSpeak} onChange={event => updateCompanionPrefs({ autoSpeak: event.target.checked })} />
        {t('compAutoSpeak')}
      </label>
      <select className={css.rateSelect} aria-label={t('compSpeed')} value={String(rate)} onChange={event => updateCompanionPrefs({ rate: Number(event.target.value) })}>
        {[0.8, 1, 1.2].map(value => <option key={value} value={value}>{value}×</option>)}
      </select>
    </div>

    <div className={css.personaRow} role="group" aria-label={t('compPersonaGroup')}>
      {CHARACTERS.map(item => <Button key={item} size="sm" variant={character === item ? 'primary' : 'ghost'} aria-pressed={character === item} onClick={() => chooseCharacter(item)}>{t(CHARACTER_LABELS[item])}</Button>)}
    </div>

    {speechError && <p className={css.errorNote} role="status">{t('compSpeechUnavailable')}</p>}
  </section>
}
