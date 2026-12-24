/** Deterministic review states derived only from actual authorized Chinese wordbook answers. */
import type { LearningEvidence, LearningStatus } from '../profile/schema.ts'
import { computeNotebookReviewStates, selectNotebookDailyReviewBatch } from '../notebook-review-state.ts'
import type { ChineseWordEntry, ChineseWordSource } from './schema.ts'

/** Compute descriptive review status for each Chinese wordbook entry from all authorized answers. */
export function chineseWordReviewStates(entries: ChineseWordEntry[], evidence: LearningEvidence[], now: number): Record<string, LearningStatus> {
  return computeNotebookReviewStates(entries, evidence, now, {
    selectionKind: 'chinese-wordbook',
    matchExamWordbookId: true,
    matchesRow: (entry, row) => {
      const term = entry.term.trim()
      return row.question.includes(term) || row.answer.includes(term)
    },
  })
}

/** Pick up to eight entries from one current Chinese lesson, ordered by greatest review need. */
export function selectChineseDailyReviewBatch(entries: ChineseWordEntry[], states: Record<string, LearningStatus>, isCurrentSource: (source: ChineseWordSource) => boolean | string, max = 8): { bookId: string; lessonId: string; indexSha256: string; entryIds: string[] } | undefined {
  return selectNotebookDailyReviewBatch(entries, states, isCurrentSource, max)
}
