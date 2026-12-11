/** Lightweight reactive bridge feeding session replies, recording state and encouragement pulses to the companion. */
import type { CompanionMood } from './avatar-renderer.ts'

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

const stateBySession = new Map<string, CompanionBusState>()
const listeners = new Set<() => void>()
let sequence = 0

function emit(): void {
  for (const listener of listeners) listener()
}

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

/** Subscribe to companion bus updates across the conversation and workbench slots. */
export function subscribeCompanionBus(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** Clear all stored companion signals (used by tests). */
export function clearCompanionBus(): void {
  stateBySession.clear()
}
