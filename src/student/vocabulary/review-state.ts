/** States describe actual vocabulary answers, never opened materials. */
import { learningStatus } from '../profile/derive.ts'
import type { LearningEvidence, LearningStatus } from '../profile/schema.ts'
import type { VocabularyEntry, VocabularySource } from './schema.ts'

export function vocabularyReviewStates(entries: VocabularyEntry[], evidence: LearningEvidence[], now: number): Record<string, LearningStatus> {
  return Object.fromEntries(entries.map(entry => {
    const escaped = entry.term.replace(/[.*+?^$\{\}()|[\]\\]/gu, '\\$&')
    const mention = new RegExp('(^|[^\\p{L}\\p{N}_])' + escaped + '(?=$|[^\\p{L}\\p{N}_])', 'iu')
    const rows = evidence.filter(row => {
      if (row.exam?.wordbookEntryId === entry.id) return true
      if (row.selection?.kind !== 'vocabulary' || !row.selection.entryIds.includes(entry.id)) return false
      if (row.targetId && row.selection.entryIds.includes(row.targetId)) return row.targetId === entry.id
      return row.selection.entryIds.length === 1 || mention.test(row.question) || mention.test(row.answer)
    })
    return [entry.id, learningStatus(rows, now)]
  }))
}

/** Pick up to eight words from one current lesson, led by greatest need. */
export function selectDailyReviewBatch(entries: VocabularyEntry[], states: Record<string, LearningStatus>, isCurrentSource: (source: VocabularySource) => boolean | string, max = 8): { bookId: string; lessonId: string; indexSha256: string; entryIds: string[] } | undefined {
  const priority: LearningStatus[] = ['weak', 'assisted', 'review', 'uncertain', 'unknown', 'progress']
  const ranked = entries.filter(entry => priority.includes(states[entry.id] ?? 'unknown')).sort((a, b) => priority.indexOf(states[a.id] ?? 'unknown') - priority.indexOf(states[b.id] ?? 'unknown'))
  const resolve = (source: VocabularySource) => {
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
