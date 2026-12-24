/** Deterministic review states derived only from actual authorized math notebook answers. */
import type { LearningEvidence, LearningStatus } from '../profile/schema.ts'
import { computeNotebookReviewStates, selectNotebookDailyReviewBatch } from '../notebook-review-state.ts'
import type { MathNotebookEntry, MathNotebookSource } from './schema.ts'

/** Compute descriptive review status for each math notebook entry from all authorized answers. */
export function mathNotebookReviewStates(entries: MathNotebookEntry[], evidence: LearningEvidence[], now: number): Record<string, LearningStatus> {
  return computeNotebookReviewStates(entries, evidence, now, {
    selectionKind: 'math-notebook',
    matchesRow: (entry, row) => {
      const title = entry.title.trim().toLocaleLowerCase()
      return row.question.toLocaleLowerCase().includes(title) || row.answer.toLocaleLowerCase().includes(title)
    },
  })
}

/** Pick up to eight entries from one current math lesson, ordered by greatest review need. */
export function selectMathDailyReviewBatch(entries: MathNotebookEntry[], states: Record<string, LearningStatus>, isCurrentSource: (source: MathNotebookSource) => boolean | string, max = 8): { bookId: string; lessonId: string; indexSha256: string; entryIds: string[] } | undefined {
  return selectNotebookDailyReviewBatch(entries, states, isCurrentSource, max)
}
