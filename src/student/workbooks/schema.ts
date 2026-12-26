/** The host stores original photos separately from editable transcription and confirmed work. */
import { z } from 'zod'
import { textbookId as id } from '../textbooks/schema.ts'
import { sourcePageSchema, mistakeLinkSchema, responseEvidenceSchema } from '../mistakes/schema.ts'
import { organizationSchema, type WorkbookIntakeSummary, type WorkbookJob, type WorkbookPlan, type WorkbookProblem, type WorkbookRecapture, workbookRecaptureReason } from './intake-schema.ts'

const text = z.string().max(8000)
const number = z.number().int().min(1).max(9999)
const question = z.object({
  number: z.string().trim().min(1).max(40), prompt: text, reference: text, response: text,
  teacher: z.enum(['none', 'correct', 'wrong', 'unclear']), responseEvidence: responseEvidenceSchema.optional(),
  status: z.enum(['blank', 'unclear', 'pending', 'correct', 'wrong']),
}).strict()
const items = z.array(question).max(100)
const date = z.string().date().or(z.literal(''))
const book = z.object({ id, title: z.string().trim().min(1).max(120), bookId: id, subject: z.enum(['math','chinese','english']) }).strict()
const result = z.object({ index: z.number().int().nonnegative(), round: z.number().int().nonnegative(), question, at: z.number().nullable(), sessionId: id, links: z.array(mistakeLinkSchema), sourceId: id, online: z.boolean() }).strict()
export const pageSchema = z.object({
  id, workbookId: id, number, revision: z.number().int().positive(), photos: z.array(sourcePageSchema).min(1).max(40),
  sourceId: id, answerKey: id.optional(), lessons: z.array(id).max(20), indexHash: z.string(), title: z.string().max(240),
  state: z.enum(['photo', 'edit', 'ready', 'draft', 'review', 'complete']),
  questions: items, results: z.array(result), round: z.number().int().nonnegative(),
  date, submitted: z.number().nullable(), archived: z.boolean(),
}).strict()
const write = { pageId: id, revision: z.number().int().positive() }
const image = z.string().min(1).max(28_000_000)
export const commandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }).strict(),
  z.object({ action: z.literal('create'), bookId: id, title: book.shape.title, id }).strict(),
  z.object({ action: z.literal('upload'), workbookId: id, number, data: image, batchId: id.optional(), requestId: id.optional(), captureSeq: number.optional(), recaptureId: id.optional() }).strict(),
  z.object({ action: z.literal('append'), ...write, role: z.enum(['work','key']), data: image, batchId: id.optional(), requestId: id.optional(), captureSeq: number.optional(), recaptureId: id.optional() }).strict(),
  z.object({ action: z.literal('image'), pageId: id, photoId: id }).strict(),
  z.object({ action: z.literal('page'), pageId: id }).strict(),
  z.object({ action: z.literal('recognize'), ...write }).strict(),
  z.object({ action: z.literal('save'), ...write, lessons: z.array(id).min(1).max(20), number, indexHash: z.string().length(64), questions: items.min(1), date, title: z.string().max(240), confirm: z.boolean() }).strict(),
  z.object({ action: z.literal('answer'), ...write, answers: z.array(text).max(100), submit: z.boolean() }).strict(),
  z.object({ action: z.literal('retake'), ...write }).strict(),
  z.object({ action: z.literal('archive'), workbookId: id, archived: z.boolean() }).strict(),
  z.object({ action: z.literal('preflight'), workbookId: id }).strict(),
  z.object({ action: z.literal('plan'), workbookId: id, kind: z.enum(['organize', 'transcribe']), pageIds: z.array(id).min(1).max(2000) }).strict(),
  z.object({ action: z.literal('queue'), workbookId: id, kind: z.enum(['organize', 'transcribe']), pageIds: z.array(id).min(1).max(2000), requestId: id, indexHash: z.string().length(64), retryUncertain: z.boolean() }).strict(),
  z.object({ action: z.literal('pause'), workbookId: id, jobId: id }).strict(),
  z.object({ action: z.literal('resume'), workbookId: id, jobId: id, retryUncertain: z.boolean() }).strict(),
  z.object({ action: z.literal('intake-save'), ...write, intakeRevision: z.number().int().positive(), organization: organizationSchema, acceptIssues: z.array(z.enum(['duplicate','number','gap','order','spread','quality','lesson','review','handwriting'])).max(12) }).strict(),
  z.object({ action: z.literal('recapture-create'), workbookId: id, kind: workbookRecaptureReason, pageIds: z.array(id).min(1).max(20), detail: z.string().trim().min(1).max(1000) }).strict(),
  z.object({ action: z.literal('split-spread'), ...write, intakeRevision: z.number().int().positive(), axis: z.enum(['vertical', 'horizontal']) }).strict(),
])
export const workbookSchema = book.extend({ archived: z.boolean() })
/** A textbook-bound collection for one learner and term. */
export type Workbook = z.infer<typeof workbookSchema>
/** A versioned page with past attempts and the current editable round. */
export type WorkbookPage = z.infer<typeof pageSchema>
/** A printed prompt, an optional key, and independent handwriting and teacher annotations. */
export type WorkbookQuestion = z.infer<typeof question>
/** An authorized single-workspace read or revision-checked mutation. */
export type WorkbookCommand = z.infer<typeof commandSchema>
/** Metadata for navigation, without image bytes, keys or learner responses. */
export type WorkbookSummary = Pick<WorkbookPage, 'id'|'number'|'title'|'workbookId'|'state'|'revision'|'lessons'|'indexHash'> & { total: number; done: number; wrong: number; written: number; marked: boolean }
/** Images are loaded only for the selected page. */
export interface WorkbookReply {
  books?: Workbook[]
  pages?: WorkbookSummary[]
  page?: WorkbookPage
  splitPages?: WorkbookSummary[]
  image?: { data: string; mediaType: string }
  intake?: WorkbookIntakeSummary[]
  jobs?: WorkbookJob[]
  problems?: Record<string, WorkbookProblem[]>
  recaptures?: WorkbookRecapture[]
  plan?: WorkbookPlan
}
/** Confirmed questions cannot be overwritten by a later continuation. */
export function settled(page: WorkbookPage) {
  return new Set(page.results.filter(item => item.round === page.round).map(item => item.index))
}
