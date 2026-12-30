import { z } from 'zod'
import { workbookMaterialSchema } from '../workbooks/schema.ts'
import { knowledgePointSchema } from '../knowledge/point.ts'

const id = z.string().min(1).max(256)
const ids = z.array(id).min(1).max(100)
const revision = z.int().positive()
const text = z.string().trim().max(8000)
const review = z.enum(['pending','linked','no-match'])
const subject = knowledgePointSchema.shape.subject
const decision = z.object({
  id, revision, status: review, pointIds: z.array(knowledgePointSchema.shape.id).max(20),
  newPoints: z.array(z.string().trim().min(1).max(300)).max(20).optional(),
}).strict()
const filter = z.object({
  subject: subject.optional(), status: review.optional(), pointId: id.optional(), bookId: id.optional(),
  unitId: z.int().positive().optional(), lessonId: id.optional(), sectionId: id.optional(),
  workbookId: id.optional(), paperId: id.optional(), mistakeId: id.optional(), questionIds: ids.optional(),
  source: z.enum(['workbook','generated','school','mistakes','weak','manual','suggested','unresolved']).optional(),
  search: z.string().trim().max(200).optional(), offset: z.int().nonnegative().optional(),
}).strict()
const save = { attemptId:id, revision, responses:z.array(z.object({ answerId:id, response:z.string().max(8000) }).strict()).max(100) }
const grade = z.object({ answerId:id, judgment:z.enum(['correct','wrong','partial','blank','unreadable','pending']),
  score:z.number().min(0).max(1).optional(), feedback:text.optional() }).strict()
const form = { stem:text.min(1), reference:text, explanation:text, type:z.string().trim().min(1).max(80) }

/** Public requests never accept an owner or a learner ID. */
export const bankCommandSchema = z.discriminatedUnion('action',[
  z.object({action:z.literal('list'),filter}).strict(),
  z.object({action:z.literal('add'),subject, ...form, pointIds:z.array(knowledgePointSchema.shape.id).max(20), variantOf:id.optional()}).strict(),
  z.object({action:z.literal('edit'),id,revision,...form}).strict(),
  z.object({action:z.literal('suggest'),questionIds:ids}).strict(),
  z.object({action:z.literal('review'),decisions:z.array(decision).min(1).max(100)}).strict(),
  z.object({action:z.literal('start'),questionIds:ids, requestId:id, source:z.enum(['targeted','redo','correction','variant']), mistakeIds:ids.optional()}).strict(),
  z.object({action:z.literal('open'),attemptId:id}).strict(),
  z.object({action:z.literal('save'),...save,pause:z.boolean()}).strict(),
  z.object({action:z.literal('submit'),...save}).strict(),
  z.object({action:z.literal('grade'),attemptId:id,revision,grades:z.array(grade).min(1).max(100)}).strict(),
  z.object({action:z.literal('paper'),questionIds:ids,requestId:id,bookId:id.optional(),title:z.string().trim().min(1).max(160),mode:z.enum(['paper','online'])}).strict(),
])
/** Command accepted by the question-bank handler. */
export type BankCommand = z.infer<typeof bankCommandSchema>
export type BankFilter = z.infer<typeof filter>
export type BankDecision = z.infer<typeof decision>
export type BankGrade = z.infer<typeof grade>

const result = z.object({ id, source:id, judgment:id, score:z.number().nullable(), response:z.string().nullable(),
  at:z.int().nullable(), mistakeId:id.nullable(), confirmed:z.boolean(), correctedResponse:z.string().nullable() })
export const bankQuestionSchema = z.object({
  id,revision,manual:z.boolean(),variant:z.boolean(),subject:z.enum(['math','chinese','english','other']), type:id,stem:z.string(),reference:z.string(),explanation:z.string(),
  status:review,points:z.array(knowledgePointSchema),candidates:z.array(z.object({id:id.nullable(),name:z.string(),reason:z.string()})),
  materials:z.array(workbookMaterialSchema),answers:z.array(result), sections:z.array(z.object({id,title:z.string(),workbook:z.string(),number:z.string()})),
})
export type BankQuestion = z.infer<typeof bankQuestionSchema>
export const bankActivitySchema = z.object({ id,revision,source:id,status:id,score:z.number().nullable(),startedAt:z.int(),
  items:z.array(z.object({answerId:id,questionId:id,materials:z.array(workbookMaterialSchema),stem:z.string(),response:z.string().nullable(),judgment:id,score:z.number().nullable(),
    reference:z.string().nullable(),explanation:z.string().nullable(),feedback:z.string().nullable(),mistakeId:id.nullable()})) })
export type BankActivity = z.infer<typeof bankActivitySchema>
export const listSchema = z.object({kind:z.literal('list'),total:z.int(),offset:z.int(),pending:z.int(),questions:z.array(bankQuestionSchema),
  points:z.array(knowledgePointSchema),open:z.array(z.object({id,source:id,status:id,startedAt:z.int(),count:z.int()})),
  books:z.array(z.object({id,title:z.string(),subject:id})),units:z.array(z.object({id:z.int(),bookId:id,title:z.string()})),
  lessons:z.array(z.object({id,bookId:id,unitId:z.int().nullable(),title:z.string()})),
  workbooks:z.array(z.object({id,bookId:id,title:z.string()})),sections:z.array(z.object({id,workbookId:id,title:z.string()})),
})
export type BankList = z.infer<typeof listSchema>
export const bankReplySchema=z.discriminatedUnion('kind',[
  listSchema,z.object({kind:z.literal('activity'),activity:bankActivitySchema}),
  z.object({kind:z.literal('saved'),questionIds:z.array(id)}),z.object({kind:z.literal('paper'),paperId:id,versionId:id}),
])
/** Reply returned by the question-bank handler. */
export type BankReply=z.infer<typeof bankReplySchema>
