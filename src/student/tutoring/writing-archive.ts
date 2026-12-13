/** Read-only Chinese writing growth portfolio derived deterministically from authorized native submissions. */
import type { LearningEvidence } from '../profile/schema.ts'
import type { StudentSessionId } from '../types.ts'

/** One lesson's writing growth record showing first draft vs latest revised draft without grading. */
export interface WritingPortfolioEntry {
  id: string
  title: string
  bookId: string
  lessonId: string
  firstDraft: string
  latestDraft: string
  draftCount: number
  firstAt: number | null
  latestAt: number | null
  sessionId: StudentSessionId
}

/**
 * Group authorized `kind === 'writing'` submissions by lesson to surface draft-to-revision growth.
 * Strictly read-only, never assigns essay scores or mastery percentages.
 */
export function deriveWritingPortfolio(evidence: readonly LearningEvidence[], chineseBookIds?: ReadonlySet<string>): WritingPortfolioEntry[] {
  const groups = new Map<string, LearningEvidence[]>()
  for (const row of evidence) {
    if (row.selection?.kind !== 'writing') continue
    if (chineseBookIds && !chineseBookIds.has(row.selection.bookId)) continue
    if (!row.answer.trim()) continue
    const key = `${row.selection.bookId}:${row.selection.lessonId}`
    const list = groups.get(key) ?? []
    list.push(row)
    groups.set(key, list)
  }

  const entries: WritingPortfolioEntry[] = []
  for (const [key, rows] of groups) {
    const ordered = [...rows].sort((a, b) => (a.at ?? 0) - (b.at ?? 0) || a.id.localeCompare(b.id))
    const first = ordered[0]!
    const latest = ordered.at(-1)!
    if (first.selection?.kind !== 'writing') continue
    entries.push({
      id: key,
      title: latest.title || first.title,
      bookId: first.selection.bookId,
      lessonId: first.selection.lessonId,
      firstDraft: first.answer.trim(),
      latestDraft: latest.answer.trim(),
      draftCount: ordered.length,
      firstAt: first.at,
      latestAt: latest.at,
      sessionId: latest.sessionId,
    })
  }
  return entries.sort((a, b) => (b.latestAt ?? 0) - (a.latestAt ?? 0)).slice(0, 30)
}
