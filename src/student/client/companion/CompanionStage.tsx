/** Interactive learning companion stage with persona switcher, real-time lip-sync and contextual guidance. */
import { useEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { TtsReply, TtsRequest } from '../../tts/config.ts'
import type { RewardTheme } from '../../rewards/schema.ts'
import type { Translate } from '../locales.ts'
import type { AvatarRenderer, CompanionCharacter, CompanionMood } from './avatar-renderer.ts'
import { ThreeCompanionAvatar } from './avatar-3d.tsx'
import { SvgCompanionAvatar } from './avatar-svg.tsx'
import { readCompanionBus, subscribeCompanionBus, type CompanionBusState } from './companion-bus.ts'
import { deriveCompanionGuide, type CompanionActionKind } from './companion-guide.ts'
import { createCompanionSpeechPlayer, type CompanionSpeechPlayer, type SpeechEngineKind } from './speech-player.ts'
import css from './companion.module.css'

const STORAGE_KEY = 'study-companion-prefs:v1'
const CHARACTERS: readonly CompanionCharacter[] = ['teacher', 'otter', 'fox', 'astronaut']
const CHARACTER_LABELS = {
  teacher: 'compCharTeacher',
  otter: 'compCharOtter',
  fox: 'compCharFox',
  astronaut: 'compCharAstronaut',
} as const

interface CompanionPrefs {
  character?: CompanionCharacter
  collapsed?: boolean
  autoSpeak?: boolean
  rate?: number
  renderMode?: '3d' | '2d'
}

function readPrefs(): CompanionPrefs {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    const entries = Object.fromEntries(Object.entries(parsed))
    const character = entries.character === 'teacher' || entries.character === 'otter' || entries.character === 'fox' || entries.character === 'astronaut' ? entries.character : undefined
    const collapsed = typeof entries.collapsed === 'boolean' ? entries.collapsed : undefined
    const autoSpeak = typeof entries.autoSpeak === 'boolean' ? entries.autoSpeak : undefined
    const rate = typeof entries.rate === 'number' && entries.rate >= 0.5 && entries.rate <= 2 ? entries.rate : undefined
    const renderMode = entries.renderMode === '2d' || entries.renderMode === '3d' ? entries.renderMode : undefined
    return { ...(character ? { character } : {}), ...(collapsed !== undefined ? { collapsed } : {}), ...(autoSpeak !== undefined ? { autoSpeak } : {}), ...(rate !== undefined ? { rate } : {}), ...(renderMode ? { renderMode } : {}) }
  } catch { return {} }
}

function savePrefs(next: CompanionPrefs): void {
  try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch {}
}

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
  rewardTheme?: RewardTheme | null | undefined
  pendingRewards: number
  showOnboarding: boolean
  resumeListeningSentence?: number | undefined
  recommendedTopicTitle?: string | undefined
  readyCourseTitle?: string | undefined
  synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  renderer?: AvatarRenderer | undefined
  onAction(kind: CompanionActionKind): void
  t: Translate
}

/** Persistent, collapsible companion stage driving animated feedback, speech synthesis and next-step actions.
 * @param props - Session signals, workbench context, optional host TTS callback and localized copy.
 * @returns Companion stage or compact collapsed bar.
 */
export function CompanionStage({
  sessionId,
  visible,
  working,
  rewardTheme,
  pendingRewards,
  showOnboarding,
  resumeListeningSentence,
  recommendedTopicTitle,
  readyCourseTitle,
  synthesize,
  renderer,
  onAction,
  t,
}: CompanionStageProps) {
  const initial = useMemo(() => readPrefs(), [])
  const [character, setCharacter] = useState<CompanionCharacter>(() => initial.character ?? defaultCharacterForTheme(rewardTheme))
  const [collapsed, setCollapsed] = useState<boolean>(() => initial.collapsed ?? false)
  const [autoSpeak, setAutoSpeak] = useState<boolean>(() => initial.autoSpeak ?? false)
  const [rate, setRate] = useState<number>(() => initial.rate ?? 1)
  const [renderMode, setRenderMode] = useState<'3d' | '2d'>(() => initial.renderMode ?? '3d')
  const [mouthOpen, setMouthOpen] = useState(0)
  const [speaking, setSpeaking] = useState(false)
  const [engine, setEngine] = useState<SpeechEngineKind | undefined>(undefined)
  const [speechError, setSpeechError] = useState('')
  const [bus, setBus] = useState<CompanionBusState>(() => readCompanionBus(sessionId))
  const [pulseMood, setPulseMood] = useState<Extract<CompanionMood, 'encouraging' | 'celebrating'> | undefined>(undefined)

  const playerRef = useRef<CompanionSpeechPlayer | undefined>(undefined)
  const lastSpokenTurn = useRef<number>(-1)
  const lastSignalSeq = useRef<number>(0)
  const synthesizeRef = useRef(synthesize)
  synthesizeRef.current = synthesize

  useEffect(() => {
    const sync = () => setBus(readCompanionBus(sessionId))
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
      onMouth: setMouthOpen,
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
    resumeListeningSentence,
    recommendedTopicTitle,
    readyCourseTitle,
  }, t)

  useEffect(() => {
    if (!visible || collapsed || !autoSpeak || working || !bus.reply) return
    if (bus.reply.turn <= lastSpokenTurn.current) return
    lastSpokenTurn.current = bus.reply.turn
    setSpeechError('')
    void playerRef.current?.play(bus.reply.text, rate)
  }, [visible, collapsed, autoSpeak, working, bus.reply?.turn, bus.reply?.text, rate])

  function updatePrefs(patch: CompanionPrefs): void {
    const next: CompanionPrefs = {
      character: patch.character ?? character,
      collapsed: patch.collapsed ?? collapsed,
      autoSpeak: patch.autoSpeak ?? autoSpeak,
      rate: patch.rate ?? rate,
      renderMode: patch.renderMode ?? renderMode,
    }
    savePrefs(next)
  }

  function chooseCharacter(next: CompanionCharacter): void {
    setCharacter(next)
    updatePrefs({ character: next })
  }

  function cycleCharacter(): void {
    const next = CHARACTERS[(CHARACTERS.indexOf(character) + 1) % CHARACTERS.length]!
    chooseCharacter(next)
  }

  function toggleSpeak(): void {
    setSpeechError('')
    if (speaking) { playerRef.current?.stop(); return }
    void playerRef.current?.play(guide.spokenText, rate)
  }

  const personaLabel = t(CHARACTER_LABELS[character])
  const ActiveAvatar = renderer ?? (renderMode === '3d' ? ThreeCompanionAvatar : SvgCompanionAvatar)

  if (collapsed) {
    return <section className={css.collapsed} aria-label={t('compTitle')}>
      <div className={css.collapsedInfo}>
        <div className={css.avatarWrap}><SvgCompanionAvatar character={character} mood={guide.mood} mouthOpen={mouthOpen} speaking={speaking} label={personaLabel} /></div>
        <span>{personaLabel} · {t('compTitle')}</span>
      </div>
      <div className={css.controls}>
        <Button size="sm" variant="ghost" onClick={toggleSpeak}>{t(speaking ? 'compStop' : 'compSpeak')}</Button>
        <Button size="sm" variant="outline" onClick={() => { setCollapsed(false); updatePrefs({ collapsed: false }) }}>{t('compExpand')}</Button>
      </div>
    </section>
  }

  return <section className={css.stage} aria-label={t('compTitle')}>
    <div className={css.topRow}>
      <div className={css.titleGroup}>
        <strong>{personaLabel}</strong>
        {engine && <span className={css.engineBadge}>{t(engine === 'host' ? 'compEngineHost' : 'compEngineBrowser')}</span>}
      </div>
      <div className={css.controls}>
        {!renderer && <Button size="sm" variant="outline" aria-label={t('compToggle3d')} onClick={() => { const next = renderMode === '3d' ? '2d' : '3d'; setRenderMode(next); updatePrefs({ renderMode: next }) }}>{t(renderMode === '3d' ? 'compRender3d' : 'compRender2d')}</Button>}
        <Button size="sm" variant="ghost" onClick={() => { playerRef.current?.stop(); setCollapsed(true); updatePrefs({ collapsed: true }) }}>{t('compCollapse')}</Button>
      </div>
    </div>

    <div className={css.body}>
      <button type="button" className={css.avatarButton} aria-label={t('compSwitchPersona')} onClick={cycleCharacter}>
        <div className={css.avatarWrap}><ActiveAvatar character={character} mood={guide.mood} mouthOpen={mouthOpen} speaking={speaking} label={personaLabel} /></div>
      </button>
      <div className={css.bubble}>
        <p>{guide.message}</p>
        {guide.action && <Button className={css.bubbleAction} size="sm" variant="primary" onClick={() => onAction(guide.action!.kind)}>{guide.action.label}</Button>}
      </div>
    </div>

    <div className={css.controls}>
      <Button size="sm" variant={speaking ? 'primary' : 'outline'} onClick={toggleSpeak}>{t(speaking ? 'compStop' : 'compSpeak')}</Button>
      <label className={css.autoToggle}>
        <input type="checkbox" checked={autoSpeak} onChange={event => { const next = event.target.checked; setAutoSpeak(next); updatePrefs({ autoSpeak: next }) }} />
        {t('compAutoSpeak')}
      </label>
      <select className={css.rateSelect} aria-label={t('compSpeed')} value={String(rate)} onChange={event => { const next = Number(event.target.value); setRate(next); updatePrefs({ rate: next }) }}>
        {[0.8, 1, 1.2].map(value => <option key={value} value={value}>{value}×</option>)}
      </select>
    </div>

    <div className={css.personaRow} role="group" aria-label={t('compPersonaGroup')}>
      {CHARACTERS.map(item => <Button key={item} size="sm" variant={character === item ? 'primary' : 'ghost'} aria-pressed={character === item} onClick={() => chooseCharacter(item)}>{t(CHARACTER_LABELS[item])}</Button>)}
    </div>

    {speechError && <p className={css.errorNote} role="status">{t('compSpeechUnavailable')}</p>}
  </section>
}
