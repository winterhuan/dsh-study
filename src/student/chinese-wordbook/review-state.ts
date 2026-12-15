/** Deterministic review states derived only from actual authorized Chinese wordbook answers. */
import { learningStatus } from '../profile/derive.ts'
import type { LearningEvidence, LearningStatus } from '../profile/schema.ts'
import type { ChineseWordEntry, ChineseWordSource } from './schema.ts'

/** Compute descriptive review status for each Chinese wordbook entry from all authorized answers. */
export function chineseWordReviewStates(entries: ChineseWordEntry[], evidence: LearningEvidence[], now: number): Record<string, LearningStatus> {
  return Object.fromEntries(entries.map(entry => {
    const term = entry.term.trim()
    const rows = evidence.filter(row => {
      if (row.exam?.wordbookEntryId === entry.id) return true
      if (row.selection?.kind !== 'chinese-wordbook' || !row.selection.entryIds.includes(entry.id)) return false
      if (row.targetId && row.selection.entryIds.includes(row.targetId)) return row.targetId === entry.id
      if (row.selection.entryIds.length === 1) return true
      return row.question.includes(term) || row.answer.includes(term)
    })
    return [entry.id, learningStatus(rows, now)]
  }))
}

/** Pick up to eight entries from one current Chinese lesson, ordered by greatest review need. */
export function selectChineseDailyReviewBatch(
  entries: ChineseWordEntry[],
  states: Record<string, LearningStatus>,
  isCurrentSource: (source: ChineseWordSource) => boolean | string,
  max = 8,
): { bookId: string; lessonId: string; indexSha256: string; entryIds: string[] } | undefined {
  const priority: LearningStatus[] = ['weak', 'assisted', 'review', 'uncertain', 'unknown', 'progress']
  const ranked = entries
    .filter(entry => priority.includes(states[entry.id] ?? 'unknown'))
    .sort((a, b) => priority.indexOf(states[a.id] ?? 'unknown') - priority.indexOf(states[b.id] ?? 'unknown'))
  const resolve = (source: ChineseWordSource) => {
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
