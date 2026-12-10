/** Learning capabilities scoped to the owning Agent preset and native children. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-skill'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { createStudySkillProvider } from './skill-provider.ts'
import { registerLearningFeedback } from './profile/tool.ts'
import { registerCourseTool } from './records/tool.ts'
import * as OpenmaicAgent from '../index.ts'

export const name = 'student-agent'
export const inject = ['skills', 'tools', 'systemPrompt']

/** Register domain Skills and tools for the preset lifetime.
 * @param context - preset-scoped host services.
 */
export function apply(context: Context): void {
  context.effect(() => context.skills.registerProvider(() => createStudySkillProvider()), 'student: skills')
  context.systemPrompt.section({ name: 'student-panel', order: 45, text: 'Load openmaic-teach for conversational tutoring, including selected passages, listening practice and retrying a question. Use the supplied material and continue with the learner’s reply. For a full selected classroom, load study and use openmaic_generate. The course list opens classrooms and reads official results.' })
  registerCourseTool(context)
  registerLearningFeedback(context)
  context.plugin(OpenmaicAgent)
}
