/** Browser-local recitation position; native submission remains the only learning evidence. */
import type { RecitationMaskMode } from '../tutoring/recitation.ts'
import type { StudentSessionId } from '../types.ts'
import { resumeStorage } from './resume-storage.ts'

/** Persisted interface position for resuming text-backed recitation across reloads and new sessions. */
export interface RecitationResume {
  sessionId: StudentSessionId
  workspace?: string | undefined
  completed?: string[] | undefined
  bookId: string
  lessonId: string
  indexSha256: string
  contentSha256: string
  title?: string | undefined
  index: number
  maskMode: RecitationMaskMode
  total: number
  completedCount: number
  updatedAt: number
}

const positions = resumeStorage<RecitationResume>('study:recitation-resume', (a, b) => a.bookId === b.bookId && a.lessonId === b.lessonId && a.contentSha256 === b.contentSha256)
/** Prefer this session's recitation, then another in the same workspace. */
export const readRecitationResume = positions.read
/** Save unfinished recitation progress or clear the completed text. */
export const saveRecitationResume = positions.save
