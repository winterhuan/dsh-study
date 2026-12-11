/** Cross-panel navigation intents for opening a specific library section or textbook lesson. */
export type KnowledgeSection = 'shelf' | 'mistakes' | 'manage'
export interface KnowledgeIntent { sessionId: string; bookId: string; lessonId: string; sequence: number }
export interface KnowledgeSectionIntent { section: KnowledgeSection; sequence: number }

let current: KnowledgeIntent | undefined
let currentSection: KnowledgeSectionIntent | undefined
let sequence = 0
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

export function requestKnowledgeLesson(sessionId: string, bookId: string, lessonId: string): void {
  const next = ++sequence
  current = { sessionId, bookId, lessonId, sequence: next }
  currentSection = { section: 'shelf', sequence: next }
  emit()
}

export function requestKnowledgeSection(section: KnowledgeSection): void {
  currentSection = { section, sequence: ++sequence }
  emit()
}

export function readKnowledgeIntent(): KnowledgeIntent | undefined { return current }
export function clearKnowledgeIntent(value: KnowledgeIntent): void { if (current?.sequence === value.sequence) current = undefined }
export function readKnowledgeSectionIntent(): KnowledgeSectionIntent | undefined { return currentSection }
export function clearKnowledgeSectionIntent(value: KnowledgeSectionIntent): void { if (currentSection?.sequence === value.sequence) currentSection = undefined }

export function subscribeKnowledgeIntent(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
