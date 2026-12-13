/** English vocabulary entries bound to reviewed textbook sources. */
import { z } from 'zod'
import type { ExtractedVocabularyCandidate } from './extract.ts'
import { textbookId } from '../textbooks/schema.ts'

const digest = z.string().regex(/^[a-f0-9]{64}$/u)
/** A textbook page and the sentence a captured term came from. */
export const vocabularySourceSchema = z.object({
  bookId: textbookId,
  pageId: textbookId,
  lessonId: textbookId,
  indexSha256: digest.optional(),
  contentSha256: digest,
  sentence: z.string().trim().max(500).optional(),
}).strict()
/** Saved source metadata; it does not prove the term is still part of the page. */
export type VocabularySource = z.infer<typeof vocabularySourceSchema>
/** One current term; repeated capture appends a source rather than creating another entry. */
export const vocabularyEntrySchema = z.object({
  id: textbookId,
  revision: z.number().int().positive(),
  term: z.string().trim().min(1).max(80),
  normalized: z.string().min(1).max(80),
  reading: z.string().trim().max(120).default(''),
  meaning: z.string().trim().max(1000).default(''),
  note: z.string().trim().max(1000).default(''),
  sources: z.array(vocabularySourceSchema).min(1).max(20),
  createdAt: z.number().int().nonnegative(),
  updatedAt: z.number().int().nonnegative(),
}).strict()
/** A captured term, its optional reading and meaning, and every retained source. */
export type VocabularyEntry = z.infer<typeof vocabularyEntrySchema>
/** Validated notebook read or mutation; mutations carry a retry identity. */
export const vocabularyCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('extract'), bookId: textbookId, lessonId: textbookId.optional() }).strict(),
  z.object({ action: z.literal('add-batch'), requestId: textbookId, items: z.array(z.object({ term: z.string().trim().min(1).max(80), reading: z.string().trim().max(120).optional(), meaning: z.string().trim().max(1000).optional(), note: z.string().trim().max(1000).optional(), source: vocabularySourceSchema }).strict()).min(1).max(50) }).strict(),
  z.object({ action: z.literal('list'), bookId: textbookId.optional(), lessonId: textbookId.optional() }).strict(),
  z.object({ action: z.literal('add'), requestId: textbookId, term: z.string().trim().min(1).max(80), reading: z.string().trim().max(120).optional(), meaning: z.string().trim().max(1000).optional(), note: z.string().trim().max(1000).optional(), source: vocabularySourceSchema }).strict(),
  z.object({ action: z.literal('update'), requestId: textbookId, id: textbookId, revision: z.number().int().positive(), reading: z.string().trim().max(120).optional(), meaning: z.string().trim().max(1000).optional(), note: z.string().trim().max(1000).optional() }).strict(),
  z.object({ action: z.literal('remove'), requestId: textbookId, id: textbookId, revision: z.number().int().positive() }).strict(),
])
/** Notebook command; every mutation is idempotent by request identity. */
export type VocabularyCommand = z.infer<typeof vocabularyCommandSchema>
/** Bounded notebook reply; list returns entries and mutations return one entry or a deletion. */
export interface VocabularyReply { entries?: VocabularyEntry[]; entry?: VocabularyEntry; removed?: string; candidates?: ExtractedVocabularyCandidate[]; addedCount?: number }
/** Review mode selected when starting conversational English vocabulary practice. */
export const englishWordReviewModeSchema = z.enum(['listen-phonics', 'spell', 'context'])
/** One English vocabulary review mode. */
export type EnglishWordReviewMode = z.infer<typeof englishWordReviewModeSchema>

/** Normalize case, apostrophes, hyphens and repeated spaces for one stable entry. */
export function normalizeVocabularyTerm(term: string): string {
  return term.normalize('NFKC').trim().replace(/’/gu, "'").replace(/[‐‑‒–—]/gu, '-').replace(/\s+/gu, ' ').toLowerCase()
}
/** Accept one to four plain English words, allowing apostrophes and hyphens. */
export function validVocabularyTerm(term: string): boolean {
  return /^[A-Za-z][A-Za-z'\-]*(?:\s[A-Za-z][A-Za-z'\-]*){0,3}$/u.test(term.trim())
}
