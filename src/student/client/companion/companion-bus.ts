/** Lightweight reactive bridge feeding session replies, recording state, dock preferences and live context to the companion. */
import type { TtsReply, TtsRequest } from '../../tts/config.ts'
import type { RewardTheme } from '../../rewards/schema.ts'
import type { CompanionCharacter, CompanionMood } from './avatar-renderer.ts'
import type { CompanionActionKind } from './companion-guide.ts'

const PREFS_STORAGE_KEY = 'study-companion-prefs:v1'

/** Where the learning companion docks in the viewport. */
export type CompanionPlacement = 'bottom-right' | 'bottom-left' | 'sidebar'

/** Persisted user preferences shared between the floating overlay and sidebar stage. */
export interface CompanionPrefs {
  character?: CompanionCharacter
  collapsed: boolean
  autoSpeak: boolean
  rate: number
  renderMode: '3d' | '2d'
  placement: CompanionPlacement
  offsetX: number
  offsetY: number
}

export interface CompanionReply {
  turn: number
  text: string
  at: number
}

export interface CompanionSignal {
  mood: Extract<CompanionMood, 'encouraging' | 'celebrating'>
  sequence: number
}

export interface CompanionBusState {
  reply?: CompanionReply
  listening: boolean
  signal?: CompanionSignal
}

/** Live learning session context published by the active Student workbench for the global floating companion. */
export interface CompanionLiveContext {
  sessionId: string
  visible: boolean
  working: boolean
  rewardTheme?: RewardTheme | null | undefined
  pendingRewards: number
  showOnboarding: boolean
  inProgressExamTitle?: string | undefined
  resumeListeningSentence?: number | undefined
  resumeRecitationSentence?: number | undefined
  recommendedTopicTitle?: string | undefined
  readyCourseTitle?: string | undefined
  synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  onAction(kind: CompanionActionKind): void
}

const DEFAULT_PREFS: CompanionPrefs = {
  collapsed: false,
  autoSpeak: false,
  rate: 1,
  renderMode: '3d',
  placement: 'bottom-right',
  offsetX: 0,
  offsetY: 0,
}

const stateBySession = new Map<string, CompanionBusState>()
const listeners = new Set<() => void>()
let sequence = 0
let cachedPrefs: CompanionPrefs | undefined
let liveContext: CompanionLiveContext | undefined
let examQuiet = false

function emit(): void {
  for (const listener of listeners) listener()
}

function loadPrefsFromStorage(): CompanionPrefs {
  if (typeof window === 'undefined') return { ...DEFAULT_PREFS }
  try {
    const raw = window.localStorage.getItem(PREFS_STORAGE_KEY)
    if (!raw) return { ...DEFAULT_PREFS }
    const parsed: unknown = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PREFS }
    const entries = Object.fromEntries(Object.entries(parsed))
    const character = entries.character === 'teacher' || entries.character === 'otter' || entries.character === 'fox' || entries.character === 'astronaut' ? entries.character : undefined
    const collapsed = typeof entries.collapsed === 'boolean' ? entries.collapsed : DEFAULT_PREFS.collapsed
    const autoSpeak = typeof entries.autoSpeak === 'boolean' ? entries.autoSpeak : DEFAULT_PREFS.autoSpeak
    const rate = typeof entries.rate === 'number' && entries.rate >= 0.5 && entries.rate <= 2 ? entries.rate : DEFAULT_PREFS.rate
    const renderMode = entries.renderMode === '2d' || entries.renderMode === '3d' ? entries.renderMode : DEFAULT_PREFS.renderMode
    const placement = entries.placement === 'bottom-right' || entries.placement === 'bottom-left' || entries.placement === 'sidebar' ? entries.placement : DEFAULT_PREFS.placement
    const offsetX = typeof entries.offsetX === 'number' && Number.isFinite(entries.offsetX) ? entries.offsetX : 0
    const offsetY = typeof entries.offsetY === 'number' && Number.isFinite(entries.offsetY) ? entries.offsetY : 0
    return { ...(character ? { character } : {}), collapsed, autoSpeak, rate, renderMode, placement, offsetX, offsetY }
  } catch {
    return { ...DEFAULT_PREFS }
  }
}

/** Read current companion preferences (defaulting to bottom-right floating 3D placement). */
export function readCompanionPrefs(): CompanionPrefs {
  cachedPrefs ??= loadPrefsFromStorage()
  return cachedPrefs
}

/** Update and persist companion preferences, notifying both sidebar and floating overlay surfaces. */
export function updateCompanionPrefs(patch: Partial<CompanionPrefs>): CompanionPrefs {
  const next: CompanionPrefs = { ...readCompanionPrefs(), ...patch }
  cachedPrefs = next
  try {
    if (typeof window !== 'undefined') window.localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(next))
  } catch {}
  emit()
  return next
}

/** Publish the active Student workbench context so the floating overlay stays synchronized. */
export function publishCompanionContext(next: CompanionLiveContext): void {
  liveContext = next
  emit()
}

/** Clear published context when a Student session unmounts. */
export function clearCompanionContext(sessionId: string): void {
  if (liveContext?.sessionId !== sessionId) return
  liveContext = undefined
  emit()
}

/** Read the currently published Student learning context, if any. */
export function readCompanionContext(): CompanionLiveContext | undefined { return liveContext }

/** Suppress the floating companion during formal exam attempts so prompts never distract the learner. */
export function setCompanionExamQuiet(quiet: boolean): void {
  if (examQuiet === quiet) return
  examQuiet = quiet
  emit()
}

/** Whether a formal exam attempt is currently suppressing the floating companion. */
export function isCompanionExamQuiet(): boolean { return examQuiet }

/** Read current companion signals for one session. */
export function readCompanionBus(sessionId: string): CompanionBusState {
  return stateBySession.get(sessionId) ?? { listening: false }
}

/** Record the latest settled assistant reply text for a session so the companion can summarize or speak it. */
export function reportAssistantReply(sessionId: string, turn: number, text: string): void {
  const trimmed = text.trim()
  if (!trimmed) return
  const current = readCompanionBus(sessionId)
  if (current.reply && current.reply.turn > turn) return
  if (current.reply && current.reply.turn === turn && current.reply.text === trimmed) return
  stateBySession.set(sessionId, { ...current, reply: { turn, text: trimmed, at: Date.now() } })
  emit()
}

/** Update whether the learner is actively recording audio in this session. */
export function reportCompanionListening(sessionId: string, listening: boolean): void {
  const current = readCompanionBus(sessionId)
  if (current.listening === listening) return
  stateBySession.set(sessionId, { ...current, listening })
  emit()
}

/** Trigger a brief encouragement or celebration pulse after a real submission or reward claim. */
export function reportCompanionSignal(sessionId: string, mood: CompanionSignal['mood']): void {
  const current = readCompanionBus(sessionId)
  stateBySession.set(sessionId, { ...current, signal: { mood, sequence: ++sequence } })
  emit()
}

/** Subscribe to companion bus updates across the conversation, workbench and floating overlay slots. */
export function subscribeCompanionBus(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Read the last assistant turn automatically spoken for this session across dock switches. */
export function getCompanionLastSpokenTurn(sessionId: string): number {
  return spokenTurns.get(sessionId) ?? -1
}

/** Record the last assistant turn automatically spoken for this session. */
export function setCompanionLastSpokenTurn(sessionId: string, turn: number): void {
  spokenTurns.set(sessionId, turn)
}

const spokenTurns = new Map<string, number>()

/** Clear all stored companion signals, context and cached preferences (used by tests). */
export function clearCompanionBus(): void {
  stateBySession.clear()
  spokenTurns.clear()
  cachedPrefs = undefined
  liveContext = undefined
  examQuiet = false
}
