/** The host stores original photos separately from editable transcription and confirmed work. */
import { z } from 'zod'
import { textbookId as id } from '../textbooks/schema.ts'
import { sourcePageSchema, mistakeLinkSchema, responseEvidenceSchema } from '../mistakes/schema.ts'
import { organizationSchema, type WorkbookIntakeSummary, type WorkbookJob, type WorkbookPlan, type WorkbookProblem, type WorkbookRecapture, workbookRecaptureReason } from './intake-schema.ts'

const text = z.string().max(8000)
const number = z.number().int().min(1).max(9999)
const question = z.object({
  skillHint: z.string().trim().min(1).max(100).optional(),
  number: z.string().trim().min(1).max(40), prompt: text, reference: text, response: text,
  teacher: z.enum(['none', 'correct', 'wrong', 'unclear']), responseEvidence: responseEvidenceSchema.optional(),
  status: z.enum(['blank', 'unclear', 'pending', 'correct', 'wrong', 'partial']),
}).strict()
const items = z.array(question).max(100)
const attributionIndex = z.number().int().min(0).max(99)
const targetFields = { name: z.string().trim().min(1).max(300) }
const attributionTarget = z.object({ ...targetFields, knowledgePointId: z.string().uuid(), lessonId: id.optional(), conceptId: id.optional() }).strict()
const attribution = z.discriminatedUnion('status', [
  z.object({ index: attributionIndex, status: z.literal('pending') }).strict(),
  z.object({ index: attributionIndex, status: z.literal('no-match'), reviewedAt: z.number().int().nonnegative() }).strict(),
  z.object({ index: attributionIndex, status: z.literal('linked'), reviewedAt: z.number().int().nonnegative(), targets: z.array(attributionTarget).min(1).max(20) }).strict(),
])
const attributionInput = z.discriminatedUnion('status', [
  z.object({ index: attributionIndex, status: z.literal('pending') }).strict(),
  z.object({ index: attributionIndex, status: z.literal('no-match') }).strict(),
  z.object({ index: attributionIndex, status: z.literal('linked'), targets: z.array(z.object({
    knowledgePointId: z.string().uuid().optional(), ...targetFields, lessonId: id.optional(), conceptId: id.optional(),
  }).strict()).min(1).max(20) }).strict(),
])
const attributions = z.array(attribution).max(100)
const legacyBinding = z.discriminatedUnion('kind', [
  z.object({ index: attributionIndex, ...targetFields, kind: z.literal('textbook'), lessonId: id, conceptId: id }).strict(),
  z.object({ index: attributionIndex, ...targetFields, kind: z.literal('workbook'), lessonId: id.optional(), skillId: z.string().uuid().optional() }).strict(),
  z.object({ index: attributionIndex, ...targetFields, kind: z.literal('general'), lessonId: id.optional(), skillId: z.string().uuid().optional() }).strict(),
  z.object({ index: attributionIndex, ...targetFields, kind: z.literal('extension'), lessonId: id.optional(), skillId: z.string().uuid().optional() }).strict(),
])
const date = z.string().date().or(z.literal(''))
const assignment = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('lessons'), lessons: z.array(id).min(1).max(20) }).strict(),
  z.object({ kind: z.literal('unit'), unitId: z.number().int() }).strict(),
  z.object({ kind: z.literal('whole'), title: z.string().trim().min(1).max(240) }).strict(),
  z.object({ kind: z.literal('pending') }).strict(),
])
export type WorkbookAssignment = z.infer<typeof assignment>
export interface WorkbookSection {
  id: string; workbookId: string; title: string; scope: WorkbookAssignment; lessons: string[]
  total: number; done: number; wrong: number; written: number; review: number; editing: number
  pageIds: string[]
}
export const workbookMaterialSchema = z.object({ pageId:id, number, photoId:id.nullable(), primary:z.boolean() })
export type WorkbookMaterial = z.infer<typeof workbookMaterialSchema>
export interface SectionItem {
  materials: WorkbookMaterial[]
  questionId: string; pageId: string; revision: number; index: number; round: number
  question: WorkbookQuestion; phase: 'edit'|'ready'|'draft'|'review'|'complete'
}
const book = z.object({ id, title: z.string().trim().min(1).max(120), bookId: id, subject: z.enum(['math','chinese','english']) }).strict()
const result = z.object({ index: z.number().int().nonnegative(), round: z.number().int().nonnegative(), question, at: z.number().nullable(), sessionId: id, links: z.array(mistakeLinkSchema), sourceId: id, online: z.boolean() }).strict()
const pageShape = z.object({
  attributions,
  materialPageIds: z.array(z.array(id)).max(100).optional(),
  questionRounds: z.array(z.number().int().nonnegative()).max(100).optional(),
  assignments: z.array(assignment.nullable()).max(100).optional(),
  questionLessons: z.array(z.array(id)).max(100).optional(),
  id, workbookId: id, number, revision: z.number().int().positive(), photos: z.array(sourcePageSchema).max(40),
  sourceId: id, answerKey: id.optional(), lessons: z.array(id).max(20), indexHash: z.string(), title: z.string().max(240),
  state: z.enum(['photo', 'edit', 'ready', 'draft', 'review', 'complete']),
  questions: items, results: z.array(result), round: z.number().int().nonnegative(),
  date, submitted: z.number().nullable(), archived: z.boolean(),
}).strict()
export const pageSchema = pageShape.superRefine((page, ctx) => {
  if (page.attributions.length !== page.questions.length) ctx.addIssue({ code: 'custom', path: ['attributions'], message: '每道题都必须有一条知识点核对状态' })
  page.attributions.forEach((item, index) => {
    if (item.index !== index) ctx.addIssue({ code: 'custom', path: ['attributions', index, 'index'], message: '知识点核对状态必须按题目顺序连续排列' })
  })
})
/** Pre-catalog page shape accepted only by the one-time SQLite migration. */
export const legacyPageSchema = pageShape.omit({ attributions: true }).extend({ bindings: z.array(legacyBinding).max(100).optional(),
  attributions: z.array(z.union([
    z.object({ index: attributionIndex, status: z.literal('pending') }).strict(),
    z.object({ index: attributionIndex, status: z.literal('no-match'), reviewedAt: z.number() }).strict(),
    z.object({ index: attributionIndex, status: z.literal('linked'), reviewedAt: z.number(), target: z.object({
      ...targetFields, kind: z.enum(['textbook','workbook','general','extension']).optional(), lessonId: id.optional(), conceptId: id.optional(), skillId: z.string().uuid().optional(), knowledgePointId: z.string().uuid().optional(),
    }).strict() }).strict(),
  ])).optional() })
const write = { pageId: id, revision: z.number().int().positive() }
const image = z.string().min(1).max(28_000_000)
export const commandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('section'), workbookId: id, sectionId: id }).strict(),
  z.object({ action: z.literal('section-work'), workbookId: id, sectionId: id,
    operation: z.enum(['draft','submit','retake','grade']),
    items: z.array(z.object({ questionId: id, revision: z.number().int().positive(), response: text,
      judgment: z.enum(['correct','wrong','partial']).optional() }).strict()).min(1).max(200000),
  }).strict(),
  z.object({ action: z.literal('materials'), ...write, index: attributionIndex, pageIds: z.array(id).max(100) }).strict(),
  z.object({ action: z.literal('assign'), ...write, assignments: z.array(assignment.nullable()).min(1).max(100), indexHash: z.string().length(64) }).strict(),
  z.object({ action: z.literal('list') }).strict(),
  z.object({ action: z.literal('review-skills'), ...write, indexHash: z.string().length(64), lessons: z.array(id).min(1).max(20), attributions: z.array(attributionInput).max(100) }).strict(),
  z.object({ action: z.literal('reconcile'), workbookId: id, indexHash: z.string().length(64) }).strict(),
  z.object({ action: z.literal('create'), bookId: id, title: book.shape.title, id }).strict(),
  z.object({ action: z.literal('upload'), workbookId: id, number, data: image, batchId: id.optional(), requestId: id.optional(), captureSeq: number.optional(), recaptureId: id.optional() }).strict(),
  z.object({ action: z.literal('append'), ...write, role: z.enum(['work','key']), data: image, batchId: id.optional(), requestId: id.optional(), captureSeq: number.optional(), recaptureId: id.optional() }).strict(),
  z.object({ action: z.literal('image'), pageId: id, photoId: id }).strict(),
  z.object({ action: z.literal('page'), pageId: id }).strict(),
  z.object({ action: z.literal('recognize'), ...write }).strict(),
  z.object({ action: z.literal('save'), ...write, lessons: z.array(id).max(20), number, indexHash: z.string().length(64), questions: items.min(1), date, title: z.string().max(240), confirm: z.boolean() }).strict(),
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
/** One question's explicit review state and optional confirmed destination. */
export type WorkbookAttribution = z.infer<typeof attribution>
/** Review command input; the host stamps decisions and adds persistent skill IDs. */
export type WorkbookAttributionInput = z.infer<typeof attributionInput>
/** An authorized single-workspace read or revision-checked mutation. */
export type WorkbookCommand = z.infer<typeof commandSchema>
type Counts = { total: number; done: number; wrong: number; written: number; marked: boolean }
/** Metadata for navigation, without image bytes, keys or learner responses. */
export type WorkbookSummary = Pick<WorkbookPage, 'id'|'number'|'title'|'workbookId'|'state'|'revision'|'lessons'|'indexHash'> & Counts & { byLesson?: Record<string, Counts> }

/** Mixed pages share progress, but a narrower reviewed assignment takes precedence. */
export function inWorkbookLesson(page: WorkbookPage, index: number, lessonId: string) {
  if (page.questionLessons) return !!page.questionLessons[index]?.includes(lessonId)
  return page.lessons.includes(lessonId)
}
/** Images are loaded only for the selected page. */
export interface WorkbookReply {
  sections?: WorkbookSection[]
  sectionItems?: SectionItem[]
  units?: {bookId:string; unitId:number; title:string}[]
  reconciled?: { sources: number; pages: number; unresolved: number }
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
  return new Set(page.results.filter(item => item.round === questionRound(page,item.index)).map(item => item.index))
}

export function questionRound(page: WorkbookPage, index: number) {
  return page.questionRounds?.[index] ?? page.round
}
