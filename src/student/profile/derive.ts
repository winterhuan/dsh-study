/** Recompute descriptive states from evidence, never from opened materials or prose praise. */
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { LearningEvidence, LearningStatus, LearningTopic } from './schema.ts'

const day = 86_400_000
/** Recent independent performance must span distinct questions and at least a day. */
export function learningStatus(rows: LearningEvidence[], now: number): LearningStatus {
  const recent = [...rows].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, 3)
  const last = recent[0]
  if (!last) return 'unknown'
  if (last.outcome === 'incorrect') return 'weak'
  if (last.outcome !== 'correct') return 'uncertain'
  if (last.hint === 'assisted') return 'assisted'
  if (last.hint !== 'independent' || last.at === null) return 'uncertain'
  const stable = recent.length === 3 && recent.every(row => row.outcome === 'correct' && row.hint === 'independent' && row.at !== null) &&
    new Set(recent.map(row => row.question.trim())).size === 3 && last.at - (recent[2]!.at ?? last.at) >= day
  if (now - last.at >= (stable ? 7 : 1) * day) return 'review'
  return stable ? 'stable' : 'progress'
}
/** Group only explicit concept assignments; lesson-level evidence stays at lesson level. */
export function learningTopics(books: KnowledgeBook[], evidence: LearningEvidence[], now: number): LearningTopic[] {
  const topics = new Map<string, LearningTopic>()
  const key = (book: string, revision: string, lesson: string, concept?: string) => JSON.stringify([book, revision, lesson, concept ?? ''])
  for (const book of books) {
    if (!book.index || book.indexState !== 'current' || book.book.enabled === false) continue
    const index = book.index
    for (const lesson of index.lessons.filter(item => !item.supplemental)) {
      const selection = { kind: 'passage' as const, bookId: book.book.id, lessonId: lesson.id, indexSha256: index.review.candidateSha256 }
      const add = (title: string, conceptId?: string) => {
        const id = key(book.book.id, selection.indexSha256, lesson.id, conceptId)
        topics.set(id, { id, title, lessonTitle: lesson.title, subject: book.book.subject, status: 'unknown', evidenceCount: 0, latestAt: null, selection: lesson.pageIds.every(id => book.pages.some(page => page.id === id && page.status === 'confirmed' && page.hasContent)) ? selection : null, ...(conceptId ? { conceptId } : {}) })
      }
      add(lesson.title)
      for (const concept of index.concepts.filter(item => item.sources.some(source => source.lessonId === lesson.id))) add(concept.name, concept.id)
    }
  }
  const groups = new Map<string, LearningEvidence[]>()
  for (const row of evidence) {
    const source = row.selection
    const id = row.exam ? key(row.exam.bookId, row.exam.indexSha256, row.exam.lessonId, row.exam.conceptId) : source && 'bookId' in source ? key(source.bookId, source.indexSha256, source.lessonId, row.conceptId)
      : JSON.stringify(['source', source?.kind === 'mistake' ? [source.mistakeId, source.revision] : row.courseId ?? row.id])
    let topic = topics.get(id)
    if (!topic) {
      topic = { id, title: row.title, lessonTitle: row.title, subject: '', status: 'unknown', evidenceCount: 0, latestAt: null,
        selection: source?.kind === 'mistake' ? source : null }
      topics.set(id, topic)
    }
    const rows = groups.get(id) ?? []
    rows.push(row); groups.set(id, rows)
    topic.evidenceCount = rows.length
    if (row.at !== null) topic.latestAt = Math.max(topic.latestAt ?? 0, row.at)
  }
  for (const [id, rows] of groups) topics.get(id)!.status = learningStatus(rows, now)
  return [...topics.values()].sort((a, b) => (b.latestAt ?? 0) - (a.latestAt ?? 0) || a.title.localeCompare(b.title))
}
/** Recommend one actionable topic; progress alone does not require immediate repetition. */
export function recommendedTopic(topics: LearningTopic[]): LearningTopic | undefined {
  for (const status of ['weak', 'assisted', 'uncertain', 'review'] as const) {
    const topic = topics.find(item => item.status === status && item.selection)
    if (topic) return topic
  }
  return undefined
}
/** Match evidence to the same exact revision represented by a topic. */
export function evidenceForTopic(topic: LearningTopic, evidence: LearningEvidence[]): LearningEvidence[] {
  return evidence.filter(row => {
    const source = row.selection
    const id = row.exam ? JSON.stringify([row.exam.bookId, row.exam.indexSha256, row.exam.lessonId, row.exam.conceptId]) : source && 'bookId' in source ? JSON.stringify([source.bookId, source.indexSha256, source.lessonId, row.conceptId ?? ''])
      : JSON.stringify(['source', source?.kind === 'mistake' ? [source.mistakeId, source.revision] : row.courseId ?? row.id])
    return id === topic.id
  })
}
