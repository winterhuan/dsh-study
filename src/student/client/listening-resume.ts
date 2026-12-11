/** Browser-local listening position; native submission remains the only learning evidence. */
import type { StudentSessionId } from '../types.ts'

export interface ListeningResume {
  sessionId: StudentSessionId
  bookId: string
  lessonId: string
  indexSha256?: string | undefined
  audioId: string
  sha256: string
  title?: string | undefined
  revision: number
  index: number
  updatedAt: number
}
const key = 'study:listening-resume'
function readAll(): Record<string, ListeningResume> {
  try {
    const value = localStorage.getItem(key)
    const parsed: unknown = value ? JSON.parse(value) : {}
    return parsed && typeof parsed === 'object' ? parsed as Record<string, ListeningResume> : {}
  } catch { return {} }
}
/** Read the saved position for one learning session. */
export function readListeningResume(sessionId: StudentSessionId): ListeningResume | undefined { return readAll()[sessionId] }
/** Save only the current interface position; never write a submission or attempt. */
export function saveListeningResume(value: ListeningResume): void {
  try { localStorage.setItem(key, JSON.stringify({ ...readAll(), [value.sessionId]: value })) } catch { /* Practice continues without a saved position. */ }
}
