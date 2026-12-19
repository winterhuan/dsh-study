/** Cross-panel navigation intents for opening a specific library section, lesson or pending audio transcript. */
export type KnowledgeSection = 'shelf' | 'mistakes' | 'manage' | 'reading'
/** One-shot request to open a specific textbook lesson and optionally expand a demonstration recording transcript editor. */
export interface KnowledgeIntent { sessionId: string; bookId: string; lessonId: string; audioId?: string | undefined; sequence: number }
/** One-shot request to switch top-level knowledge library tabs. */
export interface KnowledgeSectionIntent { section: KnowledgeSection; sequence: number }

let current: KnowledgeIntent | undefined
let currentSection: KnowledgeSectionIntent | undefined
let sequence = 0
const listeners = new Set<() => void>()

function emit(): void {
  for (const listener of listeners) listener()
}

/** Request opening a specific textbook lesson (and optionally focusing one audio transcript editor). */
export function requestKnowledgeLesson(sessionId: string, bookId: string, lessonId: string, audioId?: string): void {
  const next = ++sequence
  current = { sessionId, bookId, lessonId, ...(audioId ? { audioId } : {}), sequence: next }
  currentSection = { section: 'shelf', sequence: next }
  emit()
}

/** Request switching to one of the top-level knowledge library tabs. */
export function requestKnowledgeSection(section: KnowledgeSection): void {
  currentSection = { section, sequence: ++sequence }
  emit()
}

/** Read the pending lesson navigation intent, if any. */
export function readKnowledgeIntent(): KnowledgeIntent | undefined { return current }
/** Clear a consumed lesson navigation intent. */
export function clearKnowledgeIntent(value: KnowledgeIntent): void { if (current?.sequence === value.sequence) current = undefined }
/** Read the pending top-level section navigation intent, if any. */
export function readKnowledgeSectionIntent(): KnowledgeSectionIntent | undefined { return currentSection }
/** Clear a consumed section navigation intent. */
export function clearKnowledgeSectionIntent(value: KnowledgeSectionIntent): void { if (currentSection?.sequence === value.sequence) currentSection = undefined }

/** Subscribe to cross-panel knowledge navigation intents. */
export function subscribeKnowledgeIntent(listener: () => void): () => void {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
