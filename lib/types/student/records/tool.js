import { defineTool } from '@deepseek-ai/dsh-tools';
import { confirmCourseRetry, courseOperation } from "./courses.js";
/** Register course discovery and recovery for selected textbook generation. */
export function registerCourseTool(ctx) {
    ctx.effect(() => ctx.tools.register(defineTool({
        name: 'study_course',
        description: 'Inspect textbook courses, OpenMAIC capabilities and run media, or retry an existing run.',
        parameters: {
            action: { type: 'string', required: true, enum: ['list', 'read', 'review', 'capabilities', 'media', 'retry'], description: 'read returns source and requirement. review returns classroom JSON in chunks. media lists IDs. retry asks the learner to confirm before restarting the paused run.' },
            offset: { type: 'integer', description: 'Continue review at nextOffset.' },
            elementId: { type: 'string', description: 'For retry of one failed image or video, use its ID from media.' },
            id: { type: 'string', description: 'Course id from the textbook library.' },
        },
        output: { schema: { type: 'json' }, render: (_args, value) => [{ type: 'text', text: JSON.stringify(value) }] },
        isConcurrencySafe: () => false,
        execute: async (args, exec) => { await confirmCourseRetry(exec, args); return courseOperation(exec, args); },
    })), 'student: course operations');
}
//# sourceMappingURL=tool.js.map