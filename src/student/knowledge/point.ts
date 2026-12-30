import { z } from 'zod'

/** Shared identity for a knowledge point in a learner’s subject. */
export const knowledgePointSchema = z.object({
  id: z.string().uuid(), subject: z.enum(['math', 'chinese', 'english']), name: z.string().trim().min(1).max(2000),
}).strict()
export type KnowledgePoint = z.infer<typeof knowledgePointSchema>
