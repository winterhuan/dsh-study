/** Pure client-safe metadata schema for the `study_practice_pack` tool. */
import { z } from 'zod'
import { answerRulesSchema, mathDiagramSchema } from './student/exams/schema.ts'
import { practiceCheckKindSchema } from './student/practice/schema.ts'

export const PRACTICE_PACK_TOOL_NAME = 'study_practice_pack'

/** One structured question inside a multi-step practice pack. */
export const practicePackItemSchema = z.object({
  id: z.string().trim().min(1).max(80),
  prompt: z.string().trim().min(1).max(2000),
  kind: z.enum(['choice', 'fill', 'calc']).default('fill'),
  checkKind: practiceCheckKindSchema.default('exact'),
  options: z.array(z.string().trim().min(1).max(400)).max(6).optional(),
  acceptedAnswers: z.array(z.string().trim().min(1).max(400)).max(10).optional(),
  answerRules: answerRulesSchema.optional(),
  displayAnswer: z.string().trim().max(1000).optional(),
  hints: z.array(z.string().trim().min(1).max(400)).max(3).default([]),
  explanation: z.string().trim().max(1200).optional(),
  speakText: z.string().trim().max(600).optional(),
  speakLanguage: z.enum(['en', 'zh']).optional(),
  targetId: z.string().trim().min(1).max(160).optional(),
  conceptId: z.string().trim().min(1).max(160).optional(),
  mathDiagram: mathDiagramSchema.optional(),
}).strict()

/** Persisted meta payload for a rendered practice pack card. */
export const practicePackMetaSchema = z.object({
  kind: z.literal('study-practice-pack'),
  title: z.string().trim().min(1).max(160),
  subject: z.enum(['chinese', 'math', 'english', 'other']).default('other'),
  items: z.array(practicePackItemSchema).min(1).max(5),
}).strict().superRefine((meta, ctx) => {
  const ids = new Set<string>()
  meta.items.forEach((item, index) => {
    if (ids.has(item.id)) {
      ctx.addIssue({ code: 'custom', path: ['items', index, 'id'], message: 'Duplicate practice item id' })
    }
    ids.add(item.id)
  })
})

export type PracticePackItem = z.infer<typeof practicePackItemSchema>
export type PracticePackMeta = z.infer<typeof practicePackMetaSchema>

/** Extract a validated practice-pack meta block from persisted tool result meta.
 * @param meta - Unknown persisted meta object.
 * @returns Parsed PracticePackMeta or undefined when absent/invalid.
 */
export function practicePackMetaFrom(meta: unknown): PracticePackMeta | undefined {
  const parsed = practicePackMetaSchema.safeParse(meta)
  return parsed.success ? parsed.data : undefined
}
