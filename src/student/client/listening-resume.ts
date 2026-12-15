/** Browser-local listening position; native submission remains the only learning evidence. */
import type { StudentSessionId } from '../types.ts'
import { resumeStorage } from './resume-storage.ts'

/** Persisted interface position for resuming sentence listening across reloads and new sessions. */
export interface ListeningResume {
  sessionId: StudentSessionId
  workspace?: string | undefined
  completed?: string[] | undefined
  bookId: string
  lessonId: string
  indexSha256?: string | undefined
  audioId: string
  sha256: string
  title?: string | undefined
  revision: number
  index: number
  total?: number | undefined
  completedCount?: number | undefined
  updatedAt: number
}
const positions = resumeStorage<ListeningResume>('study:listening-resume', (a, b) => a.bookId === b.bookId && a.lessonId === b.lessonId && a.audioId === b.audioId && a.sha256 === b.sha256 && a.revision === b.revision)
/** Prefer this session's recording, then another in the same workspace. */
export const readListeningResume = positions.read
/** Save unfinished listening progress or clear the completed recording. */
export const saveListeningResume = positions.save
export const removeListeningResume = positions.remove
