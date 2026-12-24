/** English vocabulary entries bound to reviewed textbook sources. */
import { z } from 'zod'
import type { ExtractedVocabularyCandidate } from './extract.ts'
import { buildNotebookCommandSchema, notebookEntryBaseShape, notebookSourceBaseShape } from '../notebook-schema-core.ts'

/** A textbook page and the sentence a captured term came from. */
export const vocabularySourceSchema = z.object({
  ...notebookSourceBaseShape,
  sentence: z.string().trim().max(500).optional(),
}).strict()
/** Saved source metadata; it does not prove the term is still part of the page. */
export type VocabularySource = z.infer<typeof vocabularySourceSchema>

/** One current term; repeated capture appends a source rather than creating another entry. */
export const vocabularyEntrySchema = z.object({
  ...notebookEntryBaseShape,
  term: z.string().trim().min(1).max(80),
  normalized: z.string().min(1).max(80),
  reading: z.string().trim().max(120).default(''),
  meaning: z.string().trim().max(1000).default(''),
  note: z.string().trim().max(1000).default(''),
  sources: z.array(vocabularySourceSchema).min(1).max(20),
}).strict()
/** A captured term, its optional reading and meaning, and every retained source. */
export type VocabularyEntry = z.infer<typeof vocabularyEntrySchema>

const optionalFields = {
  reading: z.string().trim().max(120).optional(),
  meaning: z.string().trim().max(1000).optional(),
  note: z.string().trim().max(1000).optional(),
}

/** Validated notebook read or mutation; mutations carry a retry identity. */
export const vocabularyCommandSchema = buildNotebookCommandSchema({
  addShape: { term: z.string().trim().min(1).max(80), ...optionalFields, source: vocabularySourceSchema },
  updateShape: optionalFields,
  listExtra: {},
})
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
