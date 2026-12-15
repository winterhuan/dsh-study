import type { ListeningDraft, ListeningScope } from './listening-draft.ts'
import type { ListeningResume } from './listening-resume.ts'

/** Older text submissions identify the sentence in the original request. */
export function recoverScope(draft: ListeningDraft, segments: { id: string }[]): ListeningScope | undefined {
  if (draft.scope) return draft.scope
  if (!segments.length) return { kind: 'whole' }
  if (!draft.request) return undefined
  try {
    const id = JSON.parse(draft.request.payload)?.source?.segmentId
    if (id === '') return { kind: 'whole' }
    if (typeof id === 'string' && id) return { kind: 'sentence', segmentId: id }
  } catch { /* Leave ambiguous text for explicit reassignment. */ }
  return undefined
}

/** A position is meaningful only for the same reviewed recording and lesson. */
export function matchesListeningResume(saved: ListeningResume, target: {
  bookId: string; lessonId?: string | undefined; indexSha256?: string | undefined
  audioId: string; sha256: string; revision: number; total: number
}) {
  return saved.bookId === target.bookId && saved.lessonId === target.lessonId &&
    (!saved.indexSha256 || saved.indexSha256 === target.indexSha256) &&
    saved.audioId === target.audioId && saved.sha256 === target.sha256 &&
    saved.revision === target.revision && Number.isInteger(saved.index) && saved.index >= 0 && saved.index < target.total
}
