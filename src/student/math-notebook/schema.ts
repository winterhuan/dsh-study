/** Math formula and method notebook entries bound to reviewed textbook sources. */
import { z } from 'zod'
import type { ExtractedMathNotebookCandidate } from './extract.ts'
import { buildNotebookCommandSchema, notebookEntryBaseShape, notebookSourceBaseShape } from '../notebook-schema-core.ts'

/** Four primary-math notebook entry categories. */
export const mathNotebookCategorySchema = z.enum(['formula', 'unit', 'method', 'pitfall'])
/** One supported math notebook entry category. */
export type MathNotebookCategory = z.infer<typeof mathNotebookCategorySchema>

/** Three conversational review modes tailored to math notebook entries. */
export const mathNotebookReviewModeSchema = z.enum(['recall', 'flaw', 'apply'])
/** Conversational review mode for a math notebook batch. */
export type MathNotebookReviewMode = z.infer<typeof mathNotebookReviewModeSchema>

/** A confirmed math textbook page and optional source excerpt where an entry originated. */
export const mathNotebookSourceSchema = z.object({
  ...notebookSourceBaseShape,
  excerpt: z.string().trim().max(500).optional(),
}).strict()
/** Saved source metadata; does not guarantee the textbook page stayed unchanged. */
export type MathNotebookSource = z.infer<typeof mathNotebookSourceSchema>

/** One current math notebook entry; repeated capture merges sources without duplicating. */
export const mathNotebookEntrySchema = z.object({
  ...notebookEntryBaseShape,
  title: z.string().trim().min(1).max(80),
  normalized: z.string().min(1).max(80),
  category: mathNotebookCategorySchema,
  expression: z.string().trim().max(1000).default(''),
  example: z.string().trim().max(1000).default(''),
  note: z.string().trim().max(1000).default(''),
  sources: z.array(mathNotebookSourceSchema).min(1).max(20),
}).strict()
/** A captured math formula, unit conversion, solving method or pitfall reminder with traceable sources. */
export type MathNotebookEntry = z.infer<typeof mathNotebookEntrySchema>

const optionalFields = {
  expression: z.string().trim().max(1000).optional(),
  example: z.string().trim().max(1000).optional(),
  note: z.string().trim().max(1000).optional(),
}

/** Validated math notebook read or idempotent mutation command. */
export const mathNotebookCommandSchema = buildNotebookCommandSchema({
  addShape: { title: z.string().trim().min(1).max(80), category: mathNotebookCategorySchema, ...optionalFields, source: mathNotebookSourceSchema },
  updateShape: { category: mathNotebookCategorySchema.optional(), ...optionalFields },
  listExtra: { category: mathNotebookCategorySchema.optional() },
})
/** Math notebook command accepted by the Student Host. */
export type MathNotebookCommand = z.infer<typeof mathNotebookCommandSchema>

/** Bounded math notebook reply. */
export interface MathNotebookReply {
  entries?: MathNotebookEntry[]
  entry?: MathNotebookEntry
  removed?: string
  candidates?: ExtractedMathNotebookCandidate[]
  addedCount?: number
}

/** Normalize Unicode composition, case and repeated spaces for deduplication. */
export function normalizeMathNotebookTitle(title: string): string {
  return title.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLocaleLowerCase()
}

/** Accept 1–80 non-control characters containing at least one letter, digit or CJK ideograph. */
export function validMathNotebookTitle(title: string): boolean {
  const trimmed = title.normalize('NFC').trim()
  if (!trimmed || trimmed.length > 80 || /[\p{Cc}\p{Cf}]/u.test(trimmed)) return false
  return /[\p{L}\p{N}]/u.test(trimmed)
}

/** Infer a default math notebook category from selected textbook text. */
export function inferMathNotebookCategory(text: string): MathNotebookCategory {
  const clean = text.trim()
  if (/(?:进率|换算|厘米|毫米|分米|千米|平方米|公顷|立方|毫升|千克|吨|小时|分钟|cm|mm|dm|km|kg|ml)\s*[=＝]/iu.test(clean) || /1\s*(?:千米|米|分米|厘米|吨|千克|克|时|分|元|角|平方|立方|升)\s*[=＝]/u.test(clean)) return 'unit'
  if (/(?:注意|易错|不要|不能|切忌|容易错|别忘了)/u.test(clean)) return 'pitfall'
  if (/[=＝×÷+\-]|\\frac|\$|周长|面积|体积|公式|交换律|结合律|分配律/u.test(clean)) return 'formula'
  return 'method'
}
