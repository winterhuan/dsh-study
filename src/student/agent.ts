/** Learning capabilities scoped to the owning Agent preset and native children. */
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-skill'
import type {} from '@deepseek-ai/dsh-system-prompt'
import { createStudySkillProvider } from './skill-provider.ts'
import { registerCourseTool } from './records/tool.ts'
import * as OpenmaicAgent from '../index.ts'

export const name = 'student-agent'
export const inject = ['skills', 'tools', 'systemPrompt']

/** Register domain Skills and tools for the preset lifetime.
 * @param context - preset-scoped host services.
 */
export function apply(context: Context): void {
  context.effect(() => context.skills.registerProvider(() => createStudySkillProvider()), 'student: skills')
  context.systemPrompt.section({ name: 'student-panel', order: 45, text: 'Load study before generating a selected textbook course. Use it to design an engaging, age-appropriate lesson and include the design alongside the user requirements for this course in openmaic_generate.requirement, with the selected course id. The Host attaches the selected material and saves the classroom. The course list opens classrooms and reads official results.' })
  registerCourseTool(context)
  context.plugin(OpenmaicAgent)
}
