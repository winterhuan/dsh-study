/** Compact native entry to the same authorized operations as the course list. */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { courseOperation } from './courses.ts'

/** Register read-only course discovery for selected textbook generation. */
export function registerCourseTool(ctx: Context): void {
  ctx.effect(() => ctx.tools.register(defineTool({
    name: 'study_course',
    description: 'Find saved textbook courses or read their selected material, user requirements and local generation state.',
    parameters: {
      action: { type: 'string', required: true, enum: ['list', 'read'], description: 'list finds courses; read returns the selection and saved state.' },
      id: { type: 'string', description: 'Course id from the textbook library.' },
    },
    output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    isConcurrencySafe: () => false,
    execute: (args, exec) => courseOperation(exec, args),
  })), 'student: course operations')
}
