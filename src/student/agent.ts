/** Learning capabilities scoped to the owning Agent preset and native children. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-skill'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { createStudySkillProvider } from './skill-provider.ts'
import { registerActivityTool } from './learning/activity-tool.ts'
import { registerCourseTool } from './records/tool.ts'
import * as OpenmaicAgent from '../index.ts'

export const name = 'student-agent'
export const inject = ['skills', 'tools', 'systemPrompt']

/** Register domain Skills and tools for the preset lifetime.
 * @param context - preset-scoped host services.
 */
export function apply(context: Context): void {
  context.effect(() => context.skills.registerProvider(() => createStudySkillProvider()), 'student: skills')
  context.systemPrompt.section({ name: 'student-panel', order: 45, text: 'For admitted short learning, use study_activity to read the retained material, publish one question and save feedback for the exact attempt. Wait for a card answer; free chat is not an assessed attempt. For other tutoring, load openmaic-teach. Generate a selected textbook classroom only when requested: load study and pass its course ID and complete teaching requirement to openmaic_generate. The course list opens classrooms and reads official results.' })
  registerCourseTool(context)
  registerActivityTool(context)
  context.plugin(OpenmaicAgent)
}
