/** Existing optional learner profile retained with imported textbooks. */
import { z } from 'zod'
import type { Branded } from '@deepseek-ai/dsh-brand'
const text = z.string().trim().min(1).max(2000)
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u)
const time = z.number().int().nonnegative().max(8_640_000_000_000_000)
/** Stable learner identity, independent of the OpenMAIC account. */
export type LearnerId = Branded<'StudentLearnerId'>
/** Stable term identity for retained courses. */
export type TermId = Branded<'StudentTermId'>
const scope = z.object({ region: text, grade: z.number().int().min(1).max(6), term: z.enum(['first', 'second']), schoolYear: text, schoolSystem: z.enum(['five-four', 'six-three']) }).strict()
const profile = scope.extend({ nickname: text, schoolAlias: z.string().trim().max(2000), parentConfirmation: text.default('家长已确认学习档案') }).strict()
/** Validate active profile fields without interpreting retired settings. */
export const termSettingsSchema = z.object({
  format: z.literal(2), kind: z.literal('term-settings'),
  learnerId: id.transform(value => value as LearnerId).optional(), termId: id.transform(value => value as TermId),
  revision: time, updatedAt: time, profile,
}).catchall(z.json())
export type TermSettings = z.infer<typeof termSettingsSchema>
