/** Recompute descriptive states from evidence, never from opened materials or prose praise. */
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { Mistake } from '../mistakes/schema.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'
import type { LearningActivityKind, LearningEvidence, LearningStatus, LearningTopic, PersonalProfile } from './schema.ts'

const day = 86_400_000
/** Activities with a separate history when no explicit concept was assessed. */
export const ACTIVITY_KINDS: Readonly<Partial<Record<TutoringSelection['kind'], LearningActivityKind>>> = {
  audio: 'listening', recitation: 'recitation', roleplay: 'roleplay', writing: 'writing',
  vocabulary: 'vocabulary', 'chinese-wordbook': 'chinese-wordbook', 'math-notebook': 'math-notebook',
}
const ALLOW_SUPPLEMENTAL_KINDS = new Set<TutoringSelection['kind']>(['audio', 'vocabulary', 'chinese-wordbook', 'math-notebook'])
const PREREQ_OWNER_STATUSES = new Set<LearningStatus>(['weak', 'assisted', 'uncertain', 'review'])
const PREREQ_PRIORITY: Record<LearningStatus, number> = { weak: 0, assisted: 1, uncertain: 2, review: 3, unknown: 4, progress: 5, stable: 6 }

const isActiveBook = (book: KnowledgeBook | undefined): book is KnowledgeBook & { index: NonNullable<KnowledgeBook['index']> } =>
  !!book?.index && book.indexState === 'current' && book.book.enabled !== false
const lessonPagesConfirmed = (book: KnowledgeBook, pageIds: readonly string[]) =>
  pageIds.every(pageId => book.pages.some(page => page.id === pageId && page.status === 'confirmed' && page.hasContent))
/** Revision-specific identity shared by progress, activities and linked resources. */
export const lessonTopicKey = (book: string, revision: string, lesson: string, concept = '') => JSON.stringify([book, revision, lesson, concept])
const activityKey = (book: string, revision: string, lesson: string, kind: LearningActivityKind, extra = '') =>
  JSON.stringify([book, revision, lesson, 'activity', kind, extra])

/** Recent independent performance must span distinct questions and at least a day. */
export function learningStatus(rows: LearningEvidence[], now: number): LearningStatus {
  const recent = [...rows].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).slice(0, 3), last = recent[0]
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

/** Resolve the deterministic topic identity for one evidence row. */
export function topicIdForEvidence(row: LearningEvidence): string {
  if (row.exam) return lessonTopicKey(row.exam.bookId, row.exam.indexSha256, row.exam.lessonId, row.exam.conceptId)
  const source = row.selection
  if (source && 'bookId' in source) {
    if (row.conceptId) return lessonTopicKey(source.bookId, source.indexSha256, source.lessonId, row.conceptId)
    const activity = ACTIVITY_KINDS[source.kind]
    return activity
      ? activityKey(source.bookId, source.indexSha256, source.lessonId, activity, source.kind === 'audio' ? `${source.audioId}:${source.sha256}` : '')
      : lessonTopicKey(source.bookId, source.indexSha256, source.lessonId)
  }
  if (source?.kind === 'mistake') return JSON.stringify(['source', [source.mistakeId, source.revision]])
  if (source?.kind === 'mistakes') {
    const matched = row.targetId ? source.questions.find(item => item.mistakeId === row.targetId) : undefined
    return matched ? JSON.stringify(['source', [matched.mistakeId, matched.revision]]) : JSON.stringify(['mistakes-group', source.group.bookId, source.group.lessonId, source.group.conceptId ?? ''])
  }
  return JSON.stringify(['source', row.courseId ?? row.id])
}

const isAudioOnlyRecordedUnknown = (rows: LearningEvidence[]): boolean => {
  const last = [...rows].sort((a, b) => (b.at ?? 0) - (a.at ?? 0))[0]
  return !!last && last.assessed !== false && last.outcome === 'unknown' && last.recording && !last.answer
}

function tokens(text: string): string[] {
  const parts = text.normalize('NFKC').toLowerCase().match(/unit\s*\d+|[a-z]+|\d+|\p{Script=Han}+/gu) ?? []
  return [...new Set(parts.map(word => word.replace(/\s+/gu, '')).filter(word => word.length >= 2 || /^\d$/u.test(word)))]
}

const extractKeywords = (fields?: Pick<PersonalProfile['fields'], 'progress' | 'goal'>): string[] => {
  const raw = `${fields?.progress ?? ''} ${fields?.goal ?? ''}`.trim()
  return raw ? tokens(raw) : []
}

function matchKeywordScore(topic: LearningTopic, keywords: string[]): number {
  if (!keywords.length) return 0
  const titles = tokens(`${topic.title} ${topic.lessonTitle}`)
  let score = 0
  for (const word of keywords) for (const title of titles) {
    if (title === word) score += word.length
    else if (/^\p{Script=Han}/u.test(title) && (title.includes(word) || word.includes(title))) score += Math.min(title.length, word.length)
  }
  return score
}

function bestByKeywords(candidates: readonly LearningTopic[], keywords: string[], requirePositive: boolean): LearningTopic | undefined {
  if (!candidates.length) return undefined
  if (!keywords.length) return requirePositive ? undefined : candidates[0]
  let best = requirePositive ? undefined : candidates[0]
  let bestScore = best ? matchKeywordScore(best, keywords) : 0
  for (const candidate of requirePositive ? candidates : candidates.slice(1)) {
    const score = matchKeywordScore(candidate, keywords)
    if (score > bestScore) { best = candidate; bestScore = score }
  }
  return best
}

/** Group only explicit concept assignments; specialized activities stay separate from generic lesson Q&A. */
export function learningTopics(books: KnowledgeBook[], evidence: LearningEvidence[], now: number): LearningTopic[] {
  const topics = new Map<string, LearningTopic>(), bookById = new Map(books.map(item => [item.book.id, item]))
  const activeBooks = books.filter(isActiveBook)
  for (const book of activeBooks) {
    const rev = book.index.review.candidateSha256
    for (const [order, lesson] of book.index.lessons.entries()) {
      if (lesson.supplemental) continue
      const selection = lessonPagesConfirmed(book, lesson.pageIds) ? { kind: 'passage' as const, bookId: book.book.id, lessonId: lesson.id, indexSha256: rev } : null
      const add = (title: string, conceptId?: string) => {
        const id = lessonTopicKey(book.book.id, rev, lesson.id, conceptId)
        topics.set(id, { id, title, lessonTitle: lesson.title, subject: book.book.subject, ...(!conceptId && selection ? { textbook: { title: book.book.title, order, remaining: 0, courses: [] } } : {}), status: 'unknown', evidenceCount: 0, latestAt: null, selection, ...(conceptId ? { conceptId } : {}) })
      }
      add(lesson.title)
      for (const concept of book.index.concepts.filter(item => item.sources.some(source => source.lessonId === lesson.id))) add(concept.name, concept.id)
    }
  }
  const groups = new Map<string, LearningEvidence[]>()
  for (const row of evidence) {
    const source = row.selection, id = topicIdForEvidence(row)
    let topic = topics.get(id)
    if (!topic) {
      let subject = '', lessonTitle = row.title, selection: TutoringSelection | null = null, activityKind: LearningActivityKind | undefined
      if (source && 'bookId' in source) {
        const book = bookById.get(source.bookId)
        const activeBook = isActiveBook(book) && book.index.review.candidateSha256 === source.indexSha256 ? book : undefined
        const lesson = activeBook?.index.lessons.find(item => item.id === source.lessonId)
        subject = book?.book.subject ?? ''
        lessonTitle = lesson?.title ?? row.title
        activityKind = !row.conceptId ? ACTIVITY_KINDS[source.kind] : undefined
        if (activeBook && lesson && activityKind && (ALLOW_SUPPLEMENTAL_KINDS.has(source.kind) || !lesson.supplemental) && lessonPagesConfirmed(activeBook, lesson.pageIds)) {
          selection = source
        }
      } else if (source?.kind === 'mistake') {
        selection = source
      } else if (source?.kind === 'mistakes') {
        subject = bookById.get(source.group.bookId)?.book.subject ?? ''
        const matched = row.targetId ? source.questions.find(item => item.mistakeId === row.targetId) : undefined
        selection = matched ? { kind: 'mistake', mistakeId: matched.mistakeId, revision: matched.revision } : source
      }
      topic = { id, title: row.title, lessonTitle, subject, status: 'unknown', evidenceCount: 0, latestAt: null, selection, ...(row.conceptId ? { conceptId: row.conceptId } : {}), ...(activityKind ? { activityKind } : {}) }
      topics.set(id, topic)
    }
    const rows = groups.get(id) ?? []
    rows.push(row); groups.set(id, rows)
    topic.evidenceCount = rows.length
    if (row.at !== null) topic.latestAt = Math.max(topic.latestAt ?? 0, row.at)
  }
  for (const [id, rows] of groups) {
    const topic = topics.get(id)!
    topic.status = learningStatus(rows, now)
    if (topic.status === 'uncertain' && isAudioOnlyRecordedUnknown(rows)) topic.audioOnlyUnknown = true
  }

  // Attach deterministic prerequisite links from reviewed textbook concept relations (never claims mastery).
  const conceptTopicIds = new Map<string, string>(), bookLessonOrder = new Map<string, number>(), conceptRelations = new Map<string, string[]>()
  for (const book of activeBooks) {
    const rev = book.index.review.candidateSha256
    book.index.lessons.forEach((lesson, idx) => bookLessonOrder.set(`${book.book.id}:${lesson.id}`, idx))
    for (const concept of book.index.concepts) {
      const primarySource = concept.sources[0]
      if (!primarySource) continue
      const topicId = lessonTopicKey(book.book.id, rev, primarySource.lessonId, concept.id)
      if (!topics.has(topicId)) continue
      conceptTopicIds.set(`${book.book.id}:${concept.id}`, topicId)
      if (concept.related?.length) conceptRelations.set(topicId, concept.related.map(relId => `${book.book.id}:${relId}`))
    }
  }
  for (const [topicId, relKeys] of conceptRelations) {
    const owner = topics.get(topicId)
    if (!owner || !PREREQ_OWNER_STATUSES.has(owner.status)) continue
    const ownerBookId = owner.selection && 'bookId' in owner.selection ? owner.selection.bookId : ''
    const ownerLessonId = owner.selection && 'lessonId' in owner.selection ? owner.selection.lessonId : ''
    const ownerOrder = bookLessonOrder.get(`${ownerBookId}:${ownerLessonId}`) ?? Number.MAX_SAFE_INTEGER
    const list = relKeys
      .map(relKey => conceptTopicIds.get(relKey))
      .filter((id): id is string => !!id && id !== topicId)
      .map(id => topics.get(id)!)
      .filter(cand => cand.status !== 'stable' && (bookLessonOrder.get(`${ownerBookId}:${cand.selection && 'lessonId' in cand.selection ? cand.selection.lessonId : ''}`) ?? 0) <= ownerOrder)
      .sort((a, b) => PREREQ_PRIORITY[a.status] - PREREQ_PRIORITY[b.status] || a.title.localeCompare(b.title))
      .slice(0, 3)
      .map(({ id, title, lessonTitle, status, selection }) => ({ topicId: id, title, lessonTitle, status, selectable: !!selection }))
    if (list.length) owner.prerequisites = list
  }

  return [...topics.values()].sort((a, b) => (b.latestAt ?? 0) - (a.latestAt ?? 0) || a.title.localeCompare(b.title))
}

/** Recommend one actionable topic; ties within a priority tier prefer school-progress/goal matches. */
export function recommendedTopic(topics: LearningTopic[], profileFields?: Pick<PersonalProfile['fields'], 'progress' | 'goal'>): LearningTopic | undefined {
  const keywords = extractKeywords(profileFields)
  const tiers: Array<(item: LearningTopic) => boolean> = [
    item => item.status === 'weak',
    item => item.status === 'assisted',
    item => item.status === 'uncertain' && !item.audioOnlyUnknown,
    item => item.status === 'review',
    item => item.status === 'uncertain' && !!item.audioOnlyUnknown,
  ]
  for (const match of tiers) {
    const chosen = bestByKeywords(topics.filter(item => !!item.selection && match(item)), keywords, false)
    if (chosen) return chosen
  }
  return undefined
}

/** Suggest one unpracticed current lesson matching the learner's stated school progress or goal. */
export function progressSuggestedTopic(topics: LearningTopic[], profileFields?: Pick<PersonalProfile['fields'], 'progress' | 'goal'>): LearningTopic | undefined {
  const keywords = extractKeywords(profileFields)
  return bestByKeywords(topics.filter(item => item.status === 'unknown' && !item.conceptId && !item.activityKind && item.selection?.kind === 'passage'), keywords, true)
}

/** Match evidence to the same exact revision and activity stream represented by a topic. */
export function evidenceForTopic(topic: LearningTopic, evidence: LearningEvidence[]): LearningEvidence[] {
  return evidence.filter(row => topicIdForEvidence(row) === topic.id)
}

/** Derive deterministic consolidation states for confirmed mistakes from authorized single and attributed grouped attempts. */
export function mistakeConsolidationStates(mistakes: Array<{ question: Mistake; revision: number; equivalentRevisions?: number[] }>, evidence: LearningEvidence[], now: number): Record<string, LearningStatus> {
  return Object.fromEntries(mistakes.map(({ question, revision, equivalentRevisions }) => {
    const accepted = new Set([revision, ...equivalentRevisions ?? []])
    const rows = evidence.filter(row => {
      if (row.mistakeRef) return row.mistakeRef.mistakeId === question.id && accepted.has(row.mistakeRef.revision)
      const source = row.selection
      if (source?.kind === 'mistake') return source.mistakeId === question.id && accepted.has(source.revision)
      if (source?.kind === 'mistakes') return row.targetId === question.id && source.questions.some(item => item.mistakeId === question.id && accepted.has(item.revision))
      return false
    })
    return [question.id, learningStatus(rows, now)]
  }))
}
