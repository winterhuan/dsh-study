/** Cross-panel navigation from a listening message back to its textbook lesson. */
export interface KnowledgeIntent { sessionId: string; bookId: string; lessonId: string; sequence: number }
let current: KnowledgeIntent | undefined
let sequence = 0
export function requestKnowledgeLesson(sessionId: string, bookId: string, lessonId: string): void {
  current = { sessionId, bookId, lessonId, sequence: ++sequence }
}
export function readKnowledgeIntent(): KnowledgeIntent | undefined { return current }
export function clearKnowledgeIntent(value: KnowledgeIntent): void { if (current?.sequence === value.sequence) current = undefined }
