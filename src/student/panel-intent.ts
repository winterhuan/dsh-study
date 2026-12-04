/** Course selections retained in the original native message source. */
import { z } from 'zod'
import { knowledgeGenerationSchema } from './knowledge/schema.ts'

/** Selected textbook scope and the native Session that requested generation. */
export const panelIntentSchema = z.object({
  version: z.literal(2), nativeSessionId: z.string().min(1),
  generation: knowledgeGenerationSchema, request: z.string().min(1).max(8000),
}).strict()
export type PanelIntent = z.infer<typeof panelIntentSchema>
/** Short visible admission text; selected materials remain in the course record. */
export function panelDisplay(_intent: PanelIntent): string { return '生成互动课程' }
