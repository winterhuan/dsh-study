/** Current paper mistakes and temporary intake data, without revision archives. */
import { z } from 'zod'
import { textbookId, modelSchema, TextbookError } from '../textbooks/schema.ts'
import { knowledgePointSchema } from '../knowledge/point.ts'
const text = z.string().max(8000)
export const regionSchema = z.object({ pageId: textbookId, x: z.number().min(0).max(1), y: z.number().min(0).max(1), width: z.number().positive().max(1), height: z.number().positive().max(1) }).strict().refine(r => r.x + r.width <= 1.001 && r.y + r.height <= 1.001, 'Region outside image')
export const mistakeLinkSchema = z.object({ bookId: textbookId, pageId: textbookId, lessonId: textbookId.optional(), conceptId: textbookId.optional(), indexSha256: z.string().regex(/^[a-f0-9]{64}$/u).optional(), contentSha256: z.string().regex(/^[a-f0-9]{64}$/u), label: z.string().max(300) }).strict()
/** Parent-confirmed English mistake error categories. */
export const ENGLISH_ERROR_TAGS = ['spelling', 'grammar', 'vocabulary', 'comprehension', 'listening'] as const
/** Parent-confirmed Chinese mistake error categories. */
export const CHINESE_ERROR_TAGS = ['pinyin', 'typo', 'polyphone', 'word-usage', 'recitation', 'sentence', 'reading'] as const
/** Parent-confirmed Math mistake error categories. */
export const MATH_ERROR_TAGS = ['calculation', 'concept', 'reading-condition', 'modeling', 'unit-format', 'geometry-visual', 'verification'] as const
/** Optional parent-confirmed English, Chinese or Math error categories; never inferred as a grade. */
export const errorTagSchema = z.enum([...ENGLISH_ERROR_TAGS, ...CHINESE_ERROR_TAGS, ...MATH_ERROR_TAGS])
/** Evidence separating the first visible response from a later correction. */
export const responseEvidenceSchema = z.object({
  firstResponseStatus: z.enum(['visible', 'not-recorded', 'unclear']),
  firstResponse: text.nullable(),
  correctedResponse: text.nullable(),
  marking: z.enum(['none', 'correct', 'wrong', 'unclear']).optional(),
}).strict().superRefine((evidence, ctx) => {
  if (evidence.firstResponseStatus === 'visible' ? !evidence.firstResponse?.trim() : evidence.firstResponse !== null) ctx.addIssue({ code: 'custom', message: '首次作答可见状态必须与保存的首次答案一致' })
})
/** Independently reviewed printed blanks and subquestions in reading order. */
export const responsePartsSchema = z.array(z.object({
  prompt: text, answer: text, reference: text,
  judgment: z.enum(['unknown', 'correct', 'wrong', 'partial', 'blank']),
  responseEvidence: responseEvidenceSchema.optional(),
}).strict()).min(1).max(40)
/** One parent-confirmed error category tag. */
export type ErrorTag = z.infer<typeof errorTagSchema>
/** One parent-confirmed English error category tag. */
export type EnglishErrorTag = (typeof ENGLISH_ERROR_TAGS)[number]
/** One parent-confirmed Chinese error category tag. */
export type ChineseErrorTag = (typeof CHINESE_ERROR_TAGS)[number]
/** One parent-confirmed Math error category tag. */
export type MathErrorTag = (typeof MATH_ERROR_TAGS)[number]
export const mistakeSchema = z.object({ id: textbookId, batchId: textbookId, number: z.string().max(40), stem: text, answer: text,
  schoolSource: z.object({ paperId: textbookId, questionId: textbookId, pageId: textbookId }).strict().optional(),
  workbookSource: z.object({ workbookId: textbookId, pageId: textbookId, sourceId: textbookId, round: z.number().int().nonnegative(), index: z.number().int().nonnegative(),
    points: z.array(knowledgePointSchema).min(1).max(20).optional(),
    noMatch: z.literal(true).optional(),
  }).strict().optional(),
  parts: responsePartsSchema.optional(), responseEvidence: responseEvidenceSchema.optional(), reference: text, note: text, errorReason: z.string().max(2000).optional(), judgment: z.enum(['unknown', 'wrong', 'partial']), grading: z.enum(['teacher', 'parent', 'self']), confirmed: z.boolean(), errorTags: z.array(errorTagSchema).max(5).default([]), regions: z.array(regionSchema).max(20).default([]), examSource: z.object({ paperId: textbookId, versionId: textbookId, attemptId: textbookId, questionId: textbookId, photos: z.array(textbookId).max(20).default([]) }).strict().optional(), links: z.array(mistakeLinkSchema).max(20) }).strict().superRefine((q, ctx) => {
  if ([q.examSource, q.schoolSource, q.workbookSource].filter(Boolean).length > 1 || q.schoolSource && (q.schoolSource.paperId !== q.batchId || q.schoolSource.pageId !== q.regions[0]?.pageId)) ctx.addIssue({ code: 'custom', message: '请保留原题出处' })
  if (q.examSource && q.examSource.attemptId !== q.batchId) ctx.addIssue({ code: 'custom', message: '试卷错题必须属于其来源作答' })
  if (q.confirmed && (!q.stem.trim() || q.judgment === 'unknown')) ctx.addIssue({ code: 'custom', message: '请核对题干并确认错题或半对' })
})
/** Latest question content; only human-confirmed entries enter the notebook. */
export type Mistake = z.infer<typeof mistakeSchema>
/** Confirmed textbook destination and source digests used to detect changes. */
export type MistakeLink = z.infer<typeof mistakeLinkSchema>
export const sourcePageSchema = z.object({ id: textbookId, sha256: z.string().regex(/^[a-f0-9]{64}$/u), mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']), width: z.number().int().positive(), height: z.number().int().positive(), state: z.enum(['received', 'running', 'ready', 'failed']), error: z.string(), requestId: z.string(), sessionId: textbookId.optional(), startedAt: z.number().optional(), model: modelSchema.optional() }).strict()
export const captureSchema = z.object({ id: textbookId, title: z.string().min(1).max(200), subject: z.enum(['math', 'chinese', 'english', 'other']), date: z.string().max(40), closed: z.boolean(), schoolPaper: z.literal(true).optional(), pages: z.array(sourcePageSchema).max(40) }).strict()
/** Intake metadata retaining only sources referenced after the intake closes. */
export type Capture = z.infer<typeof captureSchema>
/** Retained original image and current recognition status. */
export type SourcePage = z.infer<typeof sourcePageSchema>
/** Current synchronized value; null records a deletion without retaining content. */
export interface MistakeRecord {
  questionId: string
  answerId: string
  source: string
  status: string
  reviewStatus: string
  points: Array<z.infer<typeof knowledgePointSchema>>
}
/** Current synchronized mistake row, including a deletion marker when its value is null. */
export interface MistakeRow { record?: MistakeRecord; key: string; revision: number; operationId: string; value: Capture | Mistake | null }
const write = { operationId: textbookId, revision: z.number().int().nonnegative() }
export const mistakeCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('links'), after: z.number().int().nonnegative().default(0) }).strict(),
  z.object({ action: z.literal('changes'), after: z.number().int().nonnegative() }).strict(),
  z.object({ action: z.literal('create'), ...write, id: textbookId, title: z.string().trim().min(1).max(200), subject: z.enum(['math', 'chinese', 'english', 'other']), date: z.string().max(40) }).strict(),
  z.object({ action: z.literal('record'), operationId: textbookId, subject: captureSchema.shape.subject,
    date: z.iso.date().or(z.literal('')), stem: z.string().trim().min(1).max(8000), reference: text,
    answer: text.nullable(), correction: text.optional(), judgment: z.enum(['wrong','partial']), note: text,
    errorReason: z.string().max(2000).optional() }).strict(),
  z.object({ action: z.literal('save'), ...write, question: mistakeSchema }).strict(),
  z.object({ action: z.literal('delete'), ...write, id: textbookId }).strict(),
  z.object({ action: z.literal('finish'), ...write, id: textbookId }).strict(),
  z.object({ action: z.literal('clean-empty'), ...write, id: textbookId }).strict(),
  z.object({ action: z.literal('recognize'), ...write, id: textbookId, pageId: textbookId }).strict(),
  z.object({ action: z.literal('recognize-paper'), ...write, id: textbookId, pageIds: z.array(textbookId).min(1).max(40) }).strict(),
])
/** Validated read or mutation; writes carry revision and retry identities. */
export type MistakeCommand = z.infer<typeof mistakeCommandSchema>
/** Workspace-scoped current values and pagination cursors, never revision history. */
export interface MistakeReply { workspaceId: string; rows: MistakeRow[]; cursor: number; more: boolean; saved?: MistakeRow; links?: MistakeLink[]; linksCursor?: number; linksMore?: boolean }
/** Runtime shape check for the JSON reply from a mistake command. */
export const mistakeReplySchema = z.custom<MistakeReply>(value => !!value && typeof value === 'object' && 'rows' in value && 'cursor' in value)
/** Reject unknown entity identities with the same transport error contract as textbooks. */
export function missing(): never { throw new TextbookError('missing', '资料已移除，请同步后重试') }

export const mistakeLinkKey = (link: MistakeLink) => JSON.stringify([link.bookId, link.pageId, link.lessonId ?? null, link.conceptId ?? null, link.indexSha256 ?? null, link.contentSha256, link.label])
