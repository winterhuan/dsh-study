/** Pure browser-safe review-state derivation and daily batch selection for subject notebooks. */
import { learningStatus } from './profile/derive.ts'
import type { LearningEvidence, LearningStatus } from './profile/schema.ts'

/** Minimal source reference shared by all three subject notebooks. */
export interface NotebookSourceRef {
  bookId: string
  lessonId: string
  indexSha256?: string | undefined
}

const REVIEW_PRIORITY: readonly LearningStatus[] = ['weak', 'assisted', 'review', 'uncertain', 'unknown', 'progress']

/** Compute descriptive review statuses for notebook entries from authorized learning evidence. */
export function computeNotebookReviewStates<Entry extends { id: string }>(
  entries: readonly Entry[],
  evidence: readonly LearningEvidence[],
  now: number,
  options: {
    selectionKind: 'vocabulary' | 'chinese-wordbook' | 'math-notebook'
    matchExamWordbookId?: boolean | undefined
    matchesRow(entry: Entry, row: LearningEvidence): boolean
  },
): Record<string, LearningStatus> {
  return Object.fromEntries(entries.map(entry => {
    const rows = evidence.filter(row => {
      if (options.matchExamWordbookId && row.exam?.wordbookEntryId === entry.id) return true
      if (row.selection?.kind !== options.selectionKind || !row.selection.entryIds.includes(entry.id)) return false
      if (row.targetId && row.selection.entryIds.includes(row.targetId)) return row.targetId === entry.id
      return row.selection.entryIds.length === 1 || options.matchesRow(entry, row)
    })
    return [entry.id, learningStatus(rows, now)]
  }))
}

/** Pick up to eight notebook entries from one current lesson, ordered by greatest review need. */
export function selectNotebookDailyReviewBatch<Source extends NotebookSourceRef, Entry extends { id: string; sources: Source[] }>(
  entries: readonly Entry[],
  states: Record<string, LearningStatus>,
  isCurrentSource: (source: Source) => boolean | string,
  max = 8,
): { bookId: string; lessonId: string; indexSha256: string; entryIds: string[] } | undefined {
  const ranked = entries
    .filter(entry => REVIEW_PRIORITY.includes(states[entry.id] ?? 'unknown'))
    .sort((a, b) => REVIEW_PRIORITY.indexOf(states[a.id] ?? 'unknown') - REVIEW_PRIORITY.indexOf(states[b.id] ?? 'unknown'))
  const resolve = (source: Source) => {
    const current = isCurrentSource(source)
    return typeof current === 'string' ? current : current ? source.indexSha256 : undefined
  }
  const source = ranked.flatMap(entry => entry.sources).find(item => resolve(item))
  if (!source || max < 1) return
  const indexSha256 = resolve(source)!
  const entryIds = ranked
    .filter(entry => entry.sources.some(item => item.bookId === source.bookId && item.lessonId === source.lessonId && resolve(item) === indexSha256))
    .slice(0, Math.min(8, Math.floor(max)))
    .map(entry => entry.id)
  return { bookId: source.bookId, lessonId: source.lessonId, indexSha256, entryIds }
}
