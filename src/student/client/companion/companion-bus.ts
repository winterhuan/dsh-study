/** Lightweight reactive bridge feeding session replies, recording state, dock preferences and live context to the companion. */
import type { TtsReply, TtsRequest } from '../../tts/config.ts'
import type { RewardTheme } from '../../rewards/schema.ts'
import type { CompanionCharacter, CompanionMood } from './avatar-renderer.ts'
import type { CompanionActionKind } from './companion-guide.ts'

const PREFS_STORAGE_KEY = 'study-companion-prefs:v1'

/** Where the learning companion docks in the viewport. */
export type CompanionPlacement = 'auto' | 'bottom-right' | 'bottom-left' | 'sidebar'

/** Persisted user preferences shared between the floating overlay and sidebar stage. */
export interface CompanionPrefs {
  character?: CompanionCharacter | undefined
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
  at: number
  mood: Extract<CompanionMood, 'encouraging' | 'celebrating'>
  sequence: number
}

export interface CompanionBusState {
  exercise?: { owner: object; hint?: string; ask?: () => void } | undefined
  reply?: CompanionReply
  listening: boolean
  signal?: CompanionSignal
}

/** Live learning session context published by the active Student workbench for the global floating companion. */
export interface CompanionLiveContext {
  embedded?: boolean | undefined
  busy?: boolean | undefined
  resumeTitle?: string | undefined
  targetKey?: string | undefined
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
  onAction(kind: CompanionActionKind, targetKey?: string): void
}

const DEFAULT_PREFS: CompanionPrefs = {
  collapsed: false,
  autoSpeak: false,
  rate: 1,
  renderMode: '3d',
  placement: 'auto',
  offsetX: 0,
  offsetY: 0,
}

const stateBySession = new Map<string, CompanionBusState>()
const listeners = new Set<() => void>()
let sequence = 0
let cachedPrefs: CompanionPrefs | undefined
let liveContext: CompanionLiveContext | undefined
let examQuiet = false
const audioOwners = new Set<object>()
const recordingOwners = new Set<object>()
const interruptions = new Set<() => void>()

/** Stop pending synthesis synchronously before a recorder or another voice takes over. */
export function onCompanionInterrupt(stop: () => void): () => void {
  interruptions.add(stop)
  return () => { interruptions.delete(stop) }
}

/** A release affects only its owner, even when playback overlaps a recording. */
export function setStudyAudio(owner: object, active: boolean, recording = false): void {
  if (active === audioOwners.has(owner)) return
  if (active) {
    audioOwners.add(owner)
    if (recording) recordingOwners.add(owner)
    for (const stop of interruptions) stop()
  } else {
    audioOwners.delete(owner)
    recordingOwners.delete(owner)
  }
  emit()
}

/** Which higher-priority activity currently owns the audio output. */
export function companionAudioState(): 'recording' | 'playback' | 'free' {
  return recordingOwners.size ? 'recording' : audioOwners.size ? 'playback' : 'free'
}

/** Keep only the most recently activated exercise, never a previous card's answer. */
export function setCompanionExercise(sessionId: string, owner: object, exercise?: { hint?: string; ask?: () => void }): void {
  const current = readCompanionBus(sessionId)
  if (!exercise && current.exercise?.owner !== owner) return
  stateBySession.set(sessionId, { ...current, exercise: exercise ? { owner, ...exercise } : undefined })
  emit()
}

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

/** Read current companion preferences, preserving existing manual placement. */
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
  if (quiet) for (const stop of interruptions) stop()
  emit()
}

/** Whether a formal exam attempt is currently suppressing the floating companion. */
export function isCompanionExamQuiet(): boolean { return examQuiet }

/** Read current companion signals for one session. */
export function readCompanionBus(sessionId: string): CompanionBusState {
  return stateBySession.get(sessionId) ?? idle
}
const idle: CompanionBusState = { listening: false }

/** Record the latest settled assistant reply text for a session so the companion can summarize or speak it. */
export function reportAssistantReply(sessionId: string, turn: number, text: string, completedAt = Date.now()): void {
  const trimmed = text.trim()
  if (!trimmed) return
  const current = readCompanionBus(sessionId)
  if (current.reply && current.reply.turn > turn) return
  if (current.reply && current.reply.turn === turn && current.reply.text === trimmed) return
  stateBySession.set(sessionId, { ...current, reply: { turn, text: trimmed, at: completedAt } })
  emit()
}

/** Update whether the learner is actively recording audio in this session. */
export function reportCompanionListening(sessionId: string, listening: boolean): void {
  const current = readCompanionBus(sessionId)
  if (current.listening === listening) return
  if (listening) for (const stop of interruptions) stop()
  stateBySession.set(sessionId, { ...current, listening })
  emit()
}

/** Trigger a brief encouragement or celebration pulse after a real submission or reward claim. */
export function reportCompanionSignal(sessionId: string, mood: CompanionSignal['mood']): void {
  const current = readCompanionBus(sessionId)
  stateBySession.set(sessionId, { ...current, signal: { mood, at: Date.now(), sequence: ++sequence } })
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
  audioOwners.clear()
  recordingOwners.clear()
  cachedPrefs = undefined
  liveContext = undefined
  examQuiet = false
}
