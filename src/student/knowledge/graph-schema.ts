import { z } from 'zod'
import { knowledgePointSchema } from './point.ts'

const pointId = knowledgePointSchema.shape.id
const text = z.string().trim().max(20000)
const details = z.object({ name: knowledgePointSchema.shape.name, definition: text, example: text, explanation: text }).strict()
const relation = z.enum(['is_a', 'requires', 'related'])
const id = z.string().min(1)

export const graphCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('browse'), pointId: pointId.optional(), offset: z.int().nonnegative().optional() }).strict(),
  z.object({ action: z.literal('mistake'), mistakeId: id }).strict(),
  z.object({ action: z.literal('edit'), pointId, details }).strict(),
  z.object({ action: z.literal('merge'), pointId, aliasId: pointId }).strict(),
  z.object({ action: z.literal('relation'), pointId, otherId: pointId, type: relation, incoming: z.boolean(), add: z.boolean() }).strict(),
])

const count = z.int().nonnegative()
const node = knowledgePointSchema.extend({
  aliases: z.array(z.string()), questions: count, correct: count, wrong: count, partial: count, retry: count,
})
const edge = z.object({ from: pointId, to: pointId, type: relation })
const lesson = z.object({
  bookId: id, book: z.string(), unitId: z.int().nullable(), unit: z.string().nullable(), lessonId: id, lesson: z.string(),
})
const question = z.object({
  id, stem: z.string(), type: z.string(), reference: z.string().nullable(), explanation: z.string().nullable(),
  answers: z.array(z.object({
    id, source: id, judgment: z.enum(['correct', 'wrong', 'partial']), response: z.string().nullable(),
    answeredAt: z.int().nullable(), mistakeId: id.nullable(),
  })),
})

export const graphReplySchema = z.object({
  nodes: z.array(node), edges: z.array(edge), mistakePointIds: z.array(pointId),
  focus: z.object({
    id: pointId, definition: z.string(), example: z.string(), explanation: z.string(),
    lessons: z.array(lesson), questions: z.array(question), offset: count,
  }).nullable(),
})

/** Command accepted by the knowledge-graph handler. */
export type GraphCommand = z.infer<typeof graphCommandSchema>
/** Reply returned by the knowledge-graph handler. */
export type GraphReply = z.infer<typeof graphReplySchema>
export type GraphNode = z.infer<typeof node>
export type GraphEdge = z.infer<typeof edge>
export type GraphFocus = NonNullable<GraphReply['focus']>
