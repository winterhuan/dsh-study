/** States describe actual vocabulary answers, never opened materials. */
import type { LearningEvidence, LearningStatus } from '../profile/schema.ts'
import { computeNotebookReviewStates, selectNotebookDailyReviewBatch } from '../notebook-review-state.ts'
import type { VocabularyEntry, VocabularySource } from './schema.ts'

/** Compute descriptive review status for each English vocabulary entry from authorized answers. */
export function vocabularyReviewStates(entries: VocabularyEntry[], evidence: LearningEvidence[], now: number): Record<string, LearningStatus> {
  const matchers = new Map(entries.map(entry => {
    const escaped = entry.term.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
    return [entry.id, new RegExp('(^|[^\\p{L}\\p{N}_])' + escaped + '(?=$|[^\\p{L}\\p{N}_])', 'iu')] as const
  }))
  return computeNotebookReviewStates(entries, evidence, now, {
    selectionKind: 'vocabulary',
    matchExamWordbookId: true,
    matchesRow: (entry, row) => {
      const mention = matchers.get(entry.id)!
      return mention.test(row.question) || mention.test(row.answer)
    },
  })
}

/** Pick up to eight words from one current lesson, led by greatest need. */
export function selectDailyReviewBatch(entries: VocabularyEntry[], states: Record<string, LearningStatus>, isCurrentSource: (source: VocabularySource) => boolean | string, max = 8): { bookId: string; lessonId: string; indexSha256: string; entryIds: string[] } | undefined {
  return selectNotebookDailyReviewBatch(entries, states, isCurrentSource, max)
}
