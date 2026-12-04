/** Compact native entry to the same authorized operations as the course list. */
import type { Context } from '@deepseek-ai/cordis'
import { defineTool } from '@deepseek-ai/dsh-tools'
import { courseOperation } from './courses.ts'

/** Register course discovery and recovery for selected textbook generation. */
export function registerCourseTool(ctx: Context): void {
  ctx.effect(() => ctx.tools.register(defineTool({
    name: 'study_course',
    description: 'Inspect textbook courses, OpenMAIC capabilities and run media, or retry an existing run.',
    parameters: {
      action: { type: 'string', required: true, enum: ['list', 'read', 'capabilities', 'media', 'retry'], description: 'read includes selected text; media lists element IDs; retry resumes a failed step or media element after user confirmation.' },
      elementId: { type: 'string', description: 'For retry of one failed image or video, use its ID from media.' },
      id: { type: 'string', description: 'Course id from the textbook library.' },
    },
    output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
    isConcurrencySafe: () => false,
    execute: (args, exec) => courseOperation(exec, args),
  })), 'student: course operations')
}
