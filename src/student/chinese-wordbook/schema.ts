/** Chinese wordbook entries bound to reviewed textbook sources and isolated from English vocabulary. */
import { z } from 'zod'
import type { ExtractedChineseWordCandidate } from './extract.ts'
import { buildNotebookCommandSchema, notebookEntryBaseShape, notebookSourceBaseShape } from '../notebook-schema-core.ts'

/** Five primary-Chinese accumulation categories. */
export const chineseWordCategorySchema = z.enum(['char-read', 'char-write', 'word', 'polyphone', 'sentence'])
/** One supported Chinese wordbook entry category. */
export type ChineseWordCategory = z.infer<typeof chineseWordCategorySchema>

/** Three conversational review modes tailored to Chinese wordbook entries. */
export const chineseWordReviewModeSchema = z.enum(['recognize', 'dictate', 'sentence'])
/** Conversational review mode for a Chinese wordbook batch. */
export type ChineseWordReviewMode = z.infer<typeof chineseWordReviewModeSchema>

/** A confirmed Chinese textbook page and source sentence where an entry originated. */
export const chineseWordSourceSchema = z.object({
  ...notebookSourceBaseShape,
  sentence: z.string().trim().max(500).optional(),
}).strict()
/** Saved source metadata; does not guarantee the textbook page stayed unchanged. */
export type ChineseWordSource = z.infer<typeof chineseWordSourceSchema>

/** One current Chinese wordbook entry; repeated capture merges sources without duplicating. */
export const chineseWordEntrySchema = z.object({
  ...notebookEntryBaseShape,
  term: z.string().trim().min(1).max(60),
  normalized: z.string().min(1).max(60),
  category: chineseWordCategorySchema,
  pinyin: z.string().trim().max(200).default(''),
  meaning: z.string().trim().max(1000).default(''),
  note: z.string().trim().max(1000).default(''),
  sources: z.array(chineseWordSourceSchema).min(1).max(20),
}).strict()
/** A captured Chinese character, word, polyphone or memorable sentence with traceable sources. */
export type ChineseWordEntry = z.infer<typeof chineseWordEntrySchema>

const optionalFields = {
  pinyin: z.string().trim().max(200).optional(),
  meaning: z.string().trim().max(1000).optional(),
  note: z.string().trim().max(1000).optional(),
}

/** Validated Chinese wordbook read or idempotent mutation command. */
export const chineseWordCommandSchema = buildNotebookCommandSchema({
  addShape: { term: z.string().trim().min(1).max(60), category: chineseWordCategorySchema, ...optionalFields, source: chineseWordSourceSchema },
  updateShape: { category: chineseWordCategorySchema.optional(), ...optionalFields },
  listExtra: { category: chineseWordCategorySchema.optional() },
})
/** Chinese wordbook command accepted by the Student Host. */
export type ChineseWordCommand = z.infer<typeof chineseWordCommandSchema>

/** Bounded Chinese wordbook reply. */
export interface ChineseWordReply {
  entries?: ChineseWordEntry[]
  entry?: ChineseWordEntry
  removed?: string
  candidates?: ExtractedChineseWordCandidate[]
  addedCount?: number
}

/** Normalize Unicode composition and repeated spaces while preserving Chinese punctuation. */
export function normalizeChineseTerm(term: string): string {
  return term.normalize('NFC').replace(/　/gu, ' ').trim().replace(/\s+/gu, ' ')
}

/** Accept 1–60 non-control characters containing at least one CJK ideograph. */
export function validChineseTerm(term: string): boolean {
  const normalized = normalizeChineseTerm(term)
  if (!normalized || normalized.length > 60 || /[\p{Cc}\p{Cf}]/u.test(normalized)) return false
  return /[㐀-鿿豈-﫿]/u.test(normalized)
}

/** Infer a sensible default category when capturing a highlighted span from a Chinese passage. */
export function inferChineseWordCategory(term: string): ChineseWordCategory {
  const chars = [...normalizeChineseTerm(term).replace(/[^\p{Script=Han}]/gu, '')]
  if (chars.length <= 1) return 'char-write'
  if (chars.length <= 6 && !/[，。！？；：]/u.test(term)) return 'word'
  return 'sentence'
}
