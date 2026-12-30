/** Source-bound navigation metadata; it never grants learner mastery. */
import { z } from 'zod'
import { textbookId, type Textbook, type TextbookPage } from '../textbooks/schema.ts'
import type { LessonAudio } from './audio-schema.ts'

const text = z.string().trim().min(1).max(2000)
const digest = z.string().regex(/^[a-f0-9]{64}$/u)
/** Explicit lesson choice; the Host checks this index revision before admitting teaching. */
export const knowledgeLessonSelectionSchema = z.object({ bookId: textbookId, lessonId: textbookId, indexSha256: digest }).strict()
/** A source selection carries no school confirmation or learner evidence. */
export type KnowledgeLessonSelection = z.infer<typeof knowledgeLessonSelectionSchema>
/** A directory lookup is pinned to the reviewed revision the learner saw. */
export const knowledgeGenerationSchema = knowledgeLessonSelectionSchema.omit({ lessonId: true }).extend({
  target: z.union([z.object({ unit: text }).strict(), z.object({ lessonId: textbookId }).strict()]),
  mode: z.literal('course'),
  requirement: text.optional(),
  pageIds: z.array(textbookId).min(1).max(2000).optional(),
  audioIds: z.array(textbookId).max(3).optional(),
}).strict()
export type KnowledgeGeneration = z.infer<typeof knowledgeGenerationSchema>
const fingerprint = z.object({ id: textbookId, sha256: digest, contentSha256: digest, contentPath: z.string().max(300), position: z.number().int().positive() }).strict()
const lesson = z.object({ id: textbookId, unit: text, title: text, pageIds: z.array(textbookId).min(1).max(2000), supplemental: z.boolean() }).strict()
const source = z.object({ lessonId: textbookId, pageId: textbookId }).strict()
const concept = z.object({ id: textbookId, name: text, definition: text, example: text, foundation: text, sources: z.array(source).min(1).max(100), related: z.array(textbookId).max(100) }).strict()
export const knowledgeIndexSchema = z.object({
  format: z.literal(1), bookId: textbookId,
  pages: z.array(fingerprint).min(1).max(2000), lessons: z.array(lesson).min(1).max(1000), concepts: z.array(concept).max(1000),
  review: z.object({ model: z.string().regex(/^jev-/u), candidateSha256: digest, at: z.string().datetime(), requests: z.array(digest).min(1).max(5000), minimumScore: z.number().min(0).max(1), threshold: z.number().min(0.7).max(1), uncontestedMinimumScore: z.number().min(0).max(1).optional(), adjudications: z.array(digest).min(1).max(5000).optional() }).strict(),
}).strict().superRefine((index, ctx) => {
  const fail = (message: string) => ctx.addIssue({ code: 'custom', message })
  if (!!index.review.adjudications !== (index.review.uncontestedMinimumScore !== undefined) || (index.review.uncontestedMinimumScore ?? 1) < index.review.minimumScore) fail('Independent review requires evidence and the unchanged original minimum score')
  for (const items of [index.pages, index.lessons, index.concepts]) if (new Set(items.map(item => item.id)).size !== items.length) fail('Duplicate knowledge identity')
  const pages = new Set(index.pages.map(page => page.id)), assigned = new Set<string>()
  if (index.pages.some((page, i) => i > 0 && page.position <= index.pages[i - 1]!.position)) fail('Source positions must be unique and increasing')
  for (const item of index.lessons) for (const page of item.pageIds) {
    if (!pages.has(page) || assigned.has(page)) fail('Each source page must belong to exactly one lesson')
    assigned.add(page)
  }
  if (assigned.size !== pages.size) fail('The lesson directory must cover every source page')
  if (index.lessons.flatMap(lesson => lesson.pageIds).some((id, i) => id !== index.pages[i]?.id)) fail('Lessons must retain the source reading order')
  const concepts = new Set(index.concepts.map(item => item.id))
  for (const item of index.concepts) {
    if (new Set(item.related).size !== item.related.length) fail('Duplicate concept relation')
    for (const id of item.related) if (id === item.id || !concepts.has(id)) fail('Unresolved concept relation')
    for (const ref of item.sources) if (!index.lessons.find(lesson => lesson.id === ref.lessonId)?.pageIds.includes(ref.pageId)) fail('Concept evidence must belong to its source lesson')
  }
})

/** Reviewed directory and concepts stored beside one imported textbook. */
export type KnowledgeIndex = z.infer<typeof knowledgeIndexSchema>
/** Ordered whole-lesson page grouping, with front matter and appendices marked separately. */
export type KnowledgeLesson = KnowledgeIndex['lessons'][number]
/** Source-backed explanation and relationships; reading it records no learner assessment. */
export type KnowledgeConcept = KnowledgeIndex['concepts'][number]
/** Lightweight page metadata for navigation before fetching its revision's content. */
export type KnowledgePage = Pick<TextbookPage, 'id' | 'position' | 'printedPage' | 'revision' | 'status'> & { hasContent: boolean; contentSha256?: string }
/** Source pages remain available when the index cannot be used; indexState explains why. */
export interface TranscriptSummary { state: 'none' | 'draft' | 'reviewed' | 'stale'; revision: number; segments: number }
/** One catalog row with its readable pages, reviewed index state and available learning material. */
export interface KnowledgeBook {
  /** Explicit directed prerequisites, translated to textbook source IDs for the concept browser. */
  prerequisites?: Record<string, { bookId: string; conceptId: string }[]>
  book: Textbook; pages: KnowledgePage[]; index: KnowledgeIndex | null; indexState: 'current' | 'unreviewed' | 'stale' | 'missing' | 'invalid'; error?: string; audio?: LessonAudio[]; transcripts?: Record<string, TranscriptSummary>; courses?: { id: string; chapterId: string; title: string; state: string }[] }
/** Catalog and individual page/image requests keep large books off the wire until opened. */
export type KnowledgeRequest = { kind: 'catalog' } | { kind: 'audio'; bookId: string; audioId: string; sha256: string } | { kind: 'page'; bookId: string; pageId: string; revision: number } | { kind: 'image'; bookId: string; pageId: string; revision: number; image: 'original' | 'asset'; index: number }
/** Authorized catalog, revision-bound Markdown, or base64 image content for one request. */
export type KnowledgeReply = { kind: 'catalog'; books: KnowledgeBook[] } | { kind: 'audio'; data: string; mediaType: string } | { kind: 'page'; page: TextbookPage; markdown: string } | { kind: 'image'; data: string; mediaType: string }
