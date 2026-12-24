/** Generate the selected textbook course and retain its job across interrupted calls. */
import { setTimeout } from 'node:timers/promises';
import { z } from 'zod';
import { confirmCourseRequirement, courseOperation } from "./student/records/courses.js";
import { COURSE_REQUIREMENT_LIMIT, lessonSchema } from "./student/openmaic.js";
import { boundedOpenmaicOperation, OpenmaicError } from "./student/openmaic/connection.js";
const inputSchema = z.object({
    blockId: z.string().min(1).max(160),
    requirement: z.string().trim().min(1).max(COURSE_REQUIREMENT_LIMIT),
});
/**
 * Wait for the selected course while retaining accepted jobs across cancellation.
 * @param raw - model-supplied course identity, requirements and generation options.
 * @param exec - authorized Study session and cancellation signal.
 * @returns the original classroom identity and playable URL.
 */
export async function generateClassroom(raw, exec) {
    const { blockId, ...options } = inputSchema.parse(raw);
    if (!exec.agent)
        throw new Error('Open a Study session to generate a course.');
    const provider = exec.agent.ctx.get('studentOpenmaic');
    let lesson;
    // Keep human confirmation outside OpenMAIC's wait budget so waiting for approval never times out as an OpenMAIC error.
    const approved = await confirmCourseRequirement(exec, { action: 'continue', id: blockId, ...options });
    try {
        return await boundedOpenmaicOperation(exec.signal, provider.maxWaitMs, async (signal) => {
            const execution = { ...exec, signal };
            lesson = lessonSchema.parse(await courseOperation(execution, { action: 'continue', id: blockId, ...options }, approved));
            while (lesson.status === 'generating') {
                await setTimeout(provider.pollIntervalMs, undefined, { signal });
                try {
                    lesson = lessonSchema.parse(await courseOperation(execution, { action: 'continue', id: blockId }));
                }
                catch (error) {
                    if (!(error instanceof OpenmaicError) || !(error.code === 'operation-timeout' || error.code === 'service-unavailable' && (error.status === undefined || error.status >= 500)))
                        throw error;
                }
            }
            if (lesson.status !== 'ready' || !lesson.classroomId || !lesson.url)
                throw new Error(`Job ${lesson.jobId}: ${lesson.error ?? 'OpenMAIC generation failed.'}\nRetryable: ${lesson.retryable === true}`);
            return `Classroom ID: ${lesson.classroomId}\nClassroom URL:\n${lesson.url}${lesson.warning ? '\n' + lesson.warning : ''}`;
        });
    }
    catch (error) {
        if (error instanceof OpenmaicError && error.code === 'operation-timeout' && lesson?.status === 'generating')
            return `Job ID: ${lesson.jobId}\nPoll URL: ${lesson.pollUrl}\nResume this course to check its progress.`;
        throw error;
    }
}
//# sourceMappingURL=client.js.map