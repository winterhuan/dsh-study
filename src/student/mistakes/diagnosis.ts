/** Concept catalog projection, batch attribution validation, and weak-concept aggregation for mistakes. */
import { z } from 'zod'
import { knowledgeLinks } from '../knowledge/links.ts'
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { LearningStatus } from '../profile/schema.ts'
import { CHINESE_ERROR_TAGS, ENGLISH_ERROR_TAGS, MATH_ERROR_TAGS, errorTagSchema, mistakeLinkKey, mistakeLinkSchema, type Capture, type ErrorTag, type Mistake, type MistakeLink, type MistakeRecord } from './schema.ts'

/** One verified textbook concept entry that vision recognition or batch attribution may select by ID. */
export interface ConceptCatalogEntry { bookId: string; bookTitle: string; conceptId: string; name: string; lessonId: string; lessonTitle: string; definition: string; link: MistakeLink }
/** Validated draft attribution returned by batch mistake diagnosis; never saved until human confirmation. */
export interface MistakeBatchDiagnosisItem { mistakeId: string; revision: number; links: MistakeLink[]; errorTags: ErrorTag[]; diagnosis: string }
const missSchema = z.object({ mistakeId: z.string(), revision: z.number().int().positive(), reason: z.enum(['noCatalog', 'noCandidate', 'extension', 'omitted', 'invalidConcept', 'insufficient']), skill: z.string().optional() }).strict()
/** Reason a specific revision could not be linked. */
export type DiagnosisMiss = z.infer<typeof missSchema>
/** Bounded progress snapshot for a workspace-scoped background diagnosis. */
export interface MistakeDiagnosisJob { id: string; status: 'running' | 'stopping' | 'completed' | 'stopped' | 'interrupted' | 'failed'; items: MistakeBatchDiagnosisItem[]; misses?: DiagnosisMiss[] | undefined; completedChunks: number; totalChunks: number; failedChunks: number; error?: string | undefined }
/** Minimal revision-bound source snapshot persisted so a batch can resume after Host restart. */
export interface MistakeDiagnosisInput { id: string; revision: number; subject: string; number: string; stem: string; actualWrongAnswer?: string | undefined }
/** One bounded subject-specific group sent as a single model request. */
export interface MistakeDiagnosisChunk { subject: string; group: MistakeDiagnosisInput[] }
/** Durable progress and exact batch inputs for one workspace's active attribution job. */
export interface StoredMistakeDiagnosisJob { snapshot: MistakeDiagnosisJob; mistakeIds: string[]; chunks: MistakeDiagnosisChunk[]; nextChunk: number }
const diagnosisInputSchema = z.object({ id: z.string().min(1).max(160), revision: z.number().int().positive(), subject: z.enum(['chinese', 'math', 'english']), number: z.string().max(120), stem: z.string().max(1200), actualWrongAnswer: z.string().max(400).optional() }).strict()
export const storedMistakeDiagnosisJobSchema = z.object({
  snapshot: z.object({ id: z.string().min(1), status: z.enum(['running', 'stopping', 'completed', 'stopped', 'interrupted', 'failed']), misses: z.array(missSchema).max(25).optional(), items: z.array(z.object({
    mistakeId: z.string(), revision: z.number().int().positive(), links: z.array(mistakeLinkSchema), errorTags: z.array(errorTagSchema), diagnosis: z.string(),
  }).strict()), completedChunks: z.number().int().nonnegative(), totalChunks: z.number().int().nonnegative(), failedChunks: z.number().int().nonnegative(), error: z.string().optional() }).strict(),
  mistakeIds: z.array(z.string().min(1).max(160)).max(25),
  chunks: z.array(z.object({ subject: z.enum(['chinese', 'math', 'english']), group: z.array(diagnosisInputSchema).min(1).max(3) }).strict()).max(25),
  nextChunk: z.number().int().nonnegative(),
}).strict().superRefine((job, ctx) => {
  if (job.nextChunk > job.chunks.length || job.snapshot.totalChunks !== job.chunks.length || job.snapshot.completedChunks > job.snapshot.totalChunks) ctx.addIssue({ code: 'custom', message: 'Invalid diagnosis progress' })
})
/** One textbook prerequisite concept derived deterministically from the reviewed concept graph. */
export interface WeakConceptPrerequisite { conceptId: string; name: string; lessonTitle: string }
/** Aggregated weakness summary for one textbook concept across confirmed mistakes. */
export interface WeakConceptSummary {
  key: string; bookId: string; bookTitle: string; lessonId: string; lessonTitle: string; conceptId: string; conceptName: string
  subject: Capture['subject']; groupKey: string; mistakeCount: number; unconsolidatedCount: number; latestRevision: number
  mistakes: Array<{ mistakeId: string; revision: number }>; topErrorTags: Array<{ tag: ErrorTag; count: number }>
  sampleDiagnosis: string; prerequisites: WeakConceptPrerequisite[]
}
/** Aggregate view of diagnosed weak concepts and unattributed confirmed mistakes in the active scope. */
export interface WeakConceptReport { concepts: WeakConceptSummary[]; attributedMistakeCount: number; unattributedMistakeIds: string[] }

const DIAGNOSIS_PREFIX = '知识点诊断：'
const SUBJECT_ERROR_TAGS: Record<string, readonly ErrorTag[]> = { math: MATH_ERROR_TAGS, chinese: CHINESE_ERROR_TAGS, english: ENGLISH_ERROR_TAGS }

/** Build a compact, verified list of current textbook concepts for one subject. */
export function buildSubjectConceptCatalog(books: readonly KnowledgeBook[], subject: string): ConceptCatalogEntry[] {
  const eligible = books.filter(book => book.book.enabled !== false && book.indexState === 'current' && book.index && book.book.subject === subject)
  if (!eligible.length) return []
  const linkByConceptKey = new Map<string, MistakeLink>()
  for (const link of knowledgeLinks(eligible)) {
    if (link.conceptId && link.lessonId) {
      const key = `${link.bookId}\0${link.conceptId}`
      if (!linkByConceptKey.has(key)) linkByConceptKey.set(key, link)
    }
  }
  const entries: ConceptCatalogEntry[] = []
  for (const book of eligible) {
    const lessonById = new Map(book.index!.lessons.map(lesson => [lesson.id, lesson] as const))
    for (const concept of book.index!.concepts) {
      const link = linkByConceptKey.get(`${book.book.id}\0${concept.id}`)
      if (!link?.lessonId) continue
      entries.push({
        bookId: book.book.id, bookTitle: book.book.title, conceptId: concept.id, name: concept.name,
        lessonId: link.lessonId, lessonTitle: lessonById.get(link.lessonId)?.title ?? '', definition: concept.definition.slice(0, 80), link,
      })
    }
  }
  return entries
}

/** Resolve untrusted model-proposed concept IDs strictly against the verified subject concept catalog. */
export function resolveConceptLinks(catalog: readonly ConceptCatalogEntry[], proposedIds: readonly string[], existingLinks: readonly MistakeLink[] = []): MistakeLink[] {
  if (!proposedIds.length && !existingLinks.length) return []
  const byExact = new Map<string, ConceptCatalogEntry>(), byConceptId = new Map<string, ConceptCatalogEntry>()
  for (const entry of catalog) {
    byExact.set(`${entry.bookId}:${entry.conceptId}`, entry)
    if (!byConceptId.has(entry.conceptId)) byConceptId.set(entry.conceptId, entry)
  }
  const merged: MistakeLink[] = [], seen = new Set<string>()
  const push = (link: MistakeLink) => { const k = mistakeLinkKey(link); if (!seen.has(k) && merged.length < 20) { seen.add(k); merged.push(link); return true } return false }
  for (const link of existingLinks) push(link)
  let added = 0
  for (const rawId of proposedIds) {
    if (added >= 3) break
    const id = rawId.trim(), entry = id ? (byExact.get(id) ?? (catalog.filter(c => c.conceptId === id).length === 1 ? byConceptId.get(id) : undefined)) : undefined
    if (entry && push(entry.link)) added += 1
  }
  return merged
}

/** Merge a concise model diagnosis into a mistake's note field without duplicating or truncating user notes. */
export function mergeDiagnosisNote(existingNote: string, diagnosis: string): string {
  const clean = diagnosis.trim().replace(/\s+/gu, ' ').slice(0, 360)
  if (!clean) return existingNote
  const base = existingNote.trim()
  if (base.includes(clean)) return existingNote
  const line = clean.startsWith(DIAGNOSIS_PREFIX) ? clean : `${DIAGNOSIS_PREFIX}${clean}`
  return (base ? `${base}\n${line}` : line).slice(0, 8000)
}

/** Allowed error tags for one subject. */
export function subjectErrorTags(subject: string): readonly ErrorTag[] { return SUBJECT_ERROR_TAGS[subject] ?? [] }

/** Read a complete trailing JSON object from a structured model reply, ignoring any short prose prefix. */
export function trailingJsonObject(text: string): unknown | undefined {
  const source = text.trim().replace(/\n?```\s*$/u, '').trimEnd()
  for (let start = source.indexOf('{'); start >= 0; start = source.indexOf('{', start + 1)) {
    let depth = 0, quoted = false, escaped = false
    for (let index = start; index < source.length; index++) {
      const char = source[index]!
      if (quoted) {
        if (escaped) escaped = false
        else if (char === '\\') escaped = true
        else if (char === '"') quoted = false
        continue
      }
      if (char === '"') quoted = true
      else if (char === '{') depth++
      else if (char === '}' && --depth === 0) {
        if (source.slice(index + 1).trim()) break
        try { return JSON.parse(source.slice(start, index + 1)) } catch { break }
      }
    }
  }
  return undefined
}

const batchDiagnosisResponseSchema = z.object({
  items: z.array(z.object({
    mistakeId: z.string().min(1).max(160), conceptIds: z.array(z.string().max(160)).max(3).default([]),
    errorTags: z.array(z.string().max(40)).max(5).default([]), diagnosis: z.string().max(400).default(''),
  }).strict()).max(40),
}).strict()

/** Validate batch attribution output from a model against the exact requested mistakes and live concept catalog. */
export function parseBatchDiagnosis(value: unknown, requested: ReadonlyArray<{ id: string; revision: number; subject: string; hasWrongAnswer?: boolean; candidates?: ConceptCatalogEntry[] }>, catalog: readonly ConceptCatalogEntry[], misses?: DiagnosisMiss[]): MistakeBatchDiagnosisItem[] {
  const parsed = batchDiagnosisResponseSchema.parse(value), reqById = new Map(requested.map(item => [item.id, item] as const))
  const seen = new Set<string>(), result: MistakeBatchDiagnosisItem[] = []
  for (const item of parsed.items) {
    const target = reqById.get(item.mistakeId)
    if (!target || seen.has(item.mistakeId)) continue
    seen.add(item.mistakeId)
    const allowedTags = new Set<string>(subjectErrorTags(target.subject))
    const tags = target.hasWrongAnswer === false ? [] : [...new Set(item.errorTags.filter(tag => allowedTags.has(tag)))] as ErrorTag[]
    const links = resolveConceptLinks(target.candidates ?? catalog, item.conceptIds)
    if (!links.length) misses?.push({ mistakeId: target.id, revision: target.revision, reason: item.conceptIds.length ? 'invalidConcept' : 'insufficient' })
    const diagnosis = target.hasWrongAnswer === false ? '' : item.diagnosis.trim().replace(/\s+/gu, ' ').slice(0, 360)
    if (links.length || tags.length || diagnosis) result.push({ mistakeId: target.id, revision: target.revision, links, errorTags: tags, diagnosis })
  }
  for (const target of requested) if (!seen.has(target.id)) misses?.push({ mistakeId: target.id, revision: target.revision, reason: 'omitted' })
  return result
}

/** Deterministically aggregate confirmed mistakes by textbook concept and attach prerequisite chains. */
export function deriveWeakConcepts(params: {
  questions: ReadonlyArray<{ value: Mistake; revision: number; record?: MistakeRecord }>; batchById: ReadonlyMap<string, Capture>
  books: readonly KnowledgeBook[]; subject?: Capture['subject'] | undefined; mistakeStates?: Record<string, LearningStatus> | undefined
}): WeakConceptReport {
  const { questions, batchById, books, subject, mistakeStates } = params
  const currentConcepts = new Set<string>()
  const lessonByBook = new Map<string, Map<string, { order: number; title: string }>>()
  const conceptMetaByKey = new Map<string, { bookId: string; bookTitle: string; subject: Capture['subject']; conceptId: string; name: string; lessonId: string; lessonTitle: string; requires: { bookId: string; conceptId: string }[] }>()

  for (const book of books) {
    if (book.book.enabled === false || book.indexState !== 'current' || !book.index) continue
    for (const link of knowledgeLinks([book])) if (link.conceptId) currentConcepts.add(mistakeLinkKey(link))
    const lessons = new Map(book.index.lessons.map((lesson, order) => [lesson.id, { order, title: lesson.title }] as const))
    lessonByBook.set(book.book.id, lessons)
    for (const concept of book.index.concepts) {
      const primary = concept.sources[0]
      if (!primary) continue
      conceptMetaByKey.set(`${book.book.id}:${concept.id}`, {
        bookId: book.book.id, bookTitle: book.book.title, subject: book.book.subject, conceptId: concept.id,
        name: concept.name, lessonId: primary.lessonId, lessonTitle: lessons.get(primary.lessonId)?.title ?? '', requires: book.prerequisites?.[concept.id] ?? [],
      })
    }
  }

  interface Bucket {
    key: string; bookId: string; bookTitle: string; lessonId: string; lessonTitle: string; conceptId: string; conceptName: string; subject: Capture['subject']
    mistakes: Array<{ mistakeId: string; revision: number }>; unconsolidatedCount: number; latestRevision: number
    tagCounts: Map<ErrorTag, number>; sampleDiagnosis: string; sampleRevision: number
  }
  const buckets = new Map<string, Bucket>(), unattributed: Array<{ id: string; revision: number }> = []
  let attributedMistakeCount = 0

  for (const row of questions) {
    const q = row.value
    if (!q.confirmed) continue
    const qSubject = batchById.get(q.batchId)?.subject ?? 'other'
    if (subject && qSubject !== subject) continue
    const conceptLinks = q.links.filter(link => link.conceptId && link.lessonId &&
      conceptMetaByKey.get(`${link.bookId}:${link.conceptId}`)?.subject === qSubject && currentConcepts.has(mistakeLinkKey(link)))
    if (row.record?.reviewStatus === 'no-match' || q.workbookSource?.noMatch) continue
    if (row.record ? row.record.reviewStatus !== 'linked' : !conceptLinks.length && !q.workbookSource?.points?.length) {
      if (qSubject !== 'other') unattributed.push({ id: q.id, revision: row.revision })
      continue
    }
    attributedMistakeCount += 1
    const isConsolidated = mistakeStates?.[q.id] === 'stable', diagnosisLine = extractDiagnosisLine(q.note), seenKeys = new Set<string>()
    for (const link of conceptLinks) {
      const key = `${link.bookId}:${link.conceptId!}`
      if (seenKeys.has(key)) continue
      seenKeys.add(key)
      const meta = conceptMetaByKey.get(key)!
      let bucket = buckets.get(key)
      if (!bucket) {
        bucket = {
          key, bookId: link.bookId, bookTitle: meta.bookTitle, lessonId: link.lessonId!,
          lessonTitle: lessonByBook.get(link.bookId)!.get(link.lessonId!)!.title,
          conceptId: meta.conceptId, conceptName: meta.name,
          subject: meta.subject, mistakes: [], unconsolidatedCount: 0, latestRevision: 0, tagCounts: new Map(), sampleDiagnosis: '', sampleRevision: -1,
        }
        buckets.set(key, bucket)
      }
      bucket.mistakes.push({ mistakeId: q.id, revision: row.revision })
      if (!isConsolidated) bucket.unconsolidatedCount += 1
      if (row.revision > bucket.latestRevision) bucket.latestRevision = row.revision
      for (const tag of q.errorTags) bucket.tagCounts.set(tag, (bucket.tagCounts.get(tag) ?? 0) + 1)
      if (diagnosisLine && row.revision > bucket.sampleRevision) { bucket.sampleDiagnosis = diagnosisLine; bucket.sampleRevision = row.revision }
    }
  }

  const concepts: WeakConceptSummary[] = [...buckets.values()].map(bucket => {
    const meta = conceptMetaByKey.get(bucket.key)
    const prerequisites: WeakConceptPrerequisite[] = []
    for (const ref of meta?.requires ?? []) {
      const target = conceptMetaByKey.get(`${ref.bookId}:${ref.conceptId}`)
      if (!target) continue
      prerequisites.push({ conceptId: target.conceptId, name: target.name, lessonTitle: target.lessonTitle })
      if (prerequisites.length >= 3) break
    }
    const sortedMistakes = [...bucket.mistakes].sort((a, b) => b.revision - a.revision)
    const topErrorTags = [...bucket.tagCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([tag, count]) => ({ tag, count }))
    return {
      key: bucket.key, bookId: bucket.bookId, bookTitle: bucket.bookTitle, lessonId: bucket.lessonId, lessonTitle: bucket.lessonTitle,
      conceptId: bucket.conceptId, conceptName: bucket.conceptName, subject: bucket.subject,
      groupKey: JSON.stringify([bucket.bookId, bucket.lessonId, bucket.conceptId]),
      mistakeCount: sortedMistakes.length, unconsolidatedCount: bucket.unconsolidatedCount, latestRevision: bucket.latestRevision,
      mistakes: sortedMistakes, topErrorTags, sampleDiagnosis: bucket.sampleDiagnosis, prerequisites,
    }
  }).sort((a, b) => b.unconsolidatedCount - a.unconsolidatedCount || b.mistakeCount - a.mistakeCount || b.latestRevision - a.latestRevision)

  return { concepts, attributedMistakeCount, unattributedMistakeIds: unattributed.sort((a, b) => b.revision - a.revision).map(item => item.id) }
}

function extractDiagnosisLine(note: string): string {
  const prefixed = note.split('\n').map(line => line.trim()).find(line => line.startsWith(DIAGNOSIS_PREFIX))
  return prefixed ? prefixed.slice(DIAGNOSIS_PREFIX.length).trim() : ''
}
