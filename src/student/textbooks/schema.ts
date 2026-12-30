/** Validated textbook files and commands shared by the desktop and phone. */
import { z } from 'zod'

export const textbookId = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u)
const revision = z.number().int().min(0)
const label = z.string().trim().min(1).max(200)
export const modelSchema = z.object({ provider: label, model: label }).strict()
export const assetSchema = z.object({ path: z.string().max(300), left: z.number().int().min(0), top: z.number().int().min(0), width: z.number().int().positive(), height: z.number().int().positive() }).strict()
export const contentSchema = z.object({ path: z.string().max(300), assets: z.array(assetSchema).max(40), issues: z.array(z.string().max(1000)).max(100), source: z.enum(['agent', 'manual']) }).strict()
export const organizationSchema = z.object({ key: z.string(), state: z.enum(['running', 'ready', 'needs-correction', 'failed']), attempts: z.number().int().nonnegative(), sessionId: textbookId, message: z.string().max(2000), retryAt: z.number().optional() }).strict()
const schoolYear = { grade:z.int().min(1).max(12).optional(), semester:label.optional() }
export const bookSchema = z.object({ ...schoolYear, format: z.literal(1), id: textbookId, title: label, subject: z.enum(['chinese', 'math', 'english', 'other']), expectedPages: z.number().int().min(1).max(2000).nullable(), revision, enabled: z.boolean().optional(), confirmedAt: z.number().optional(), organization: organizationSchema.optional() }).strict()
export const pageSchema = z.object({
  format: z.literal(1), id: textbookId, bookId: textbookId, position: z.number().int().min(1).max(2000), printedPage: z.string().max(40),
  sha256: z.string().regex(/^[a-f0-9]{64}$/u).or(z.literal('')), mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp', '']), width: z.number().int().nonnegative(), height: z.number().int().nonnegative(), original: z.string().max(300),
  revision, status: z.enum(['received', 'queued', 'parsing', 'review', 'confirmed', 'failed']), updatedAt: z.number(), excluded: z.boolean().optional(),
  duplicateOf: textbookId.optional(),
  selection: z.object({ source: z.enum(['automatic', 'manual']), reason: z.string().max(1000), replacementId: textbookId.optional() }).strict().optional(),
  content: contentSchema.optional(), candidate: contentSchema.optional(),
  job: z.object({ id: textbookId, model: modelSchema, sessionId: textbookId.optional(), startedAt: z.number().optional(), attempts: z.number().int().nonnegative().optional(), retryAt: z.number().optional(), correction: z.object({ attempt: z.number().int().positive(), feedback: z.string().max(12000) }).strict().optional() }).strict().optional(), error: z.string().max(1000).optional(),
}).strict().refine(page => page.original
  ? !!page.sha256 && !!page.mediaType && page.width > 0 && page.height > 0
  : !!page.content && !page.sha256 && !page.mediaType && !page.width && !page.height,
'An original image requires its complete descriptor. Only transcribed pages may omit it.')
/** Persistent book identity; importing it never confirms a school curriculum. */
export type Textbook = z.infer<typeof bookSchema>
/** Page state is committed only after its immutable files exist. */
export type TextbookPage = z.infer<typeof pageSchema>
/** One immutable Markdown revision and the pictures it references. */
export type TextbookContent = z.infer<typeof contentSchema>
/** Model route captured from an authorized desktop Session. */
export type TextbookModel = z.infer<typeof modelSchema>

const evidence = z.string().trim().min(12).max(3000)
export const adjudicationSchema = z.object({ checks: z.array(z.object({
  check: z.string().min(1).max(100), verdict: z.enum(['accepted', 'needs-correction', 'uncertain']),
  originalEvidence: evidence, transcriptionEvidence: z.string().trim().min(1).max(3000), reason: evidence,
}).strict()).min(1).max(1000) }).strict()
/** Independent findings retain the rejected scores and exact source fingerprints. */
export const adjudicationReceiptSchema = z.object({
  id: z.string().regex(/^[a-f0-9]{64}$/u), requestId: z.string().regex(/^[a-f0-9]{64}$/u),
  pageId: textbookId, photoSha256: z.string().regex(/^[a-f0-9]{64}$/u), contentSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  revision, model: modelSchema, sessionId: textbookId, at: z.string().datetime(),
  rejectedScores: z.record(z.string(), z.number().min(0).max(1)), result: adjudicationSchema,
}).strict().superRefine((receipt, ctx) => {
  const keys = receipt.result.checks.map(item => item.check)
  if (new Set(keys).size !== keys.length || keys.length !== Object.keys(receipt.rejectedScores).length || keys.some(key => !(key in receipt.rejectedScores))) ctx.addIssue({ code: 'custom', message: 'Every rejected check requires exactly one independent finding' })
})

export const processingSchema = z.object({
  format: z.literal(1), id: textbookId, bookId: textbookId, model: modelSchema,
  state: z.enum(['queued', 'reviewing', 'generating', 'checking', 'ready', 'needs-correction', 'budget', 'uncertain', 'failed', 'stale']),
  updatedAt: z.number(), completedPages: z.number().int().min(0), totalPages: z.number().int().min(0),
  sessionId: textbookId.optional(), pagePosition: z.number().int().positive().optional(),
  sourceKey: z.string().optional(), message: z.string().max(1000).optional(), retryUncertain: z.boolean(),
  automatic: z.boolean().optional(), attempts: z.number().int().nonnegative().optional(), retryAt: z.number().optional(),
}).strict()
/** Durable progress and bounded automatic recovery; reservations survive retries. */
export type TextbookProcessing = z.infer<typeof processingSchema>

export const textbookCommand = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }).strict(),
  z.object({ action: z.literal('create'), ...schoolYear, id: textbookId, title: label, subject: bookSchema.shape.subject, expectedPages: bookSchema.shape.expectedPages }).strict(),
  z.object({ action: z.literal('book'), bookId: textbookId }).strict(),
  z.object({ action: z.literal('set-enabled'), bookId: textbookId, revision, enabled: z.boolean() }).strict(),
  z.object({ action: z.literal('configure'), grade:schoolYear.grade.nullable(), semester:schoolYear.semester.nullable(), bookId: textbookId, revision, title: label, expectedPages: bookSchema.shape.expectedPages, subject: bookSchema.shape.subject.optional() }).strict(),
  z.object({ action: z.literal('page'), bookId: textbookId, pageId: textbookId }).strict(),
  z.object({ action: z.literal('queue'), bookId: textbookId, pageId: textbookId, revision, requestId: textbookId.optional() }).strict(),
  z.object({ action: z.literal('exclude'), bookId: textbookId, pageId: textbookId, revision, excluded: z.boolean() }).strict(),
  z.object({ action: z.literal('duplicate'), bookId: textbookId, pageId: textbookId, revision, duplicateOf: textbookId.nullable() }).strict(),
  z.object({ action: z.literal('process'), bookId: textbookId, requestId: textbookId, retryUncertain: z.boolean().default(false) }).strict(),
  z.object({ action: z.literal('edit'), bookId: textbookId, pageId: textbookId, revision, markdown: z.string().min(1).max(262144), printedPage: z.string().max(40), position: z.number().int().min(1).max(2000), confirm: z.boolean(), useCandidate: z.boolean() }).strict(),
  z.object({ action: z.literal('complete'), bookId: textbookId, revision }).strict(),
])
/** Bounded wire command; upload carries a binary body on a separate route. */
export type TextbookCommand = z.infer<typeof textbookCommand>
export const uploadSchema = z.object({ bookId: textbookId, pageId: textbookId, requestId: textbookId.optional(), position: z.coerce.number().int().min(1).max(2000), printedPage: z.string().max(40) }).strict()
/** Upload identity is stable across retries and independent of printed page numbering. */
export type TextbookUpload = z.infer<typeof uploadSchema>
/** Same response format for the authenticated desktop and scoped mobile transport. */
export interface TextbookReply {
  workspaceId?: string
  books?: Textbook[]
  book?: Textbook
  pages?: TextbookPage[]
  page?: TextbookPage
  markdown?: string
  candidateMarkdown?: string
  processing?: TextbookProcessing
}
/** Expected failures safe to show without leaking filesystem or provider credentials. */
export class TextbookError extends Error {
  constructor(readonly code: 'invalid' | 'missing' | 'conflict' | 'unauthorized' | 'unavailable', message: string) { super(message) }
}
