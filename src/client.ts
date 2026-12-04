/** Generate the selected textbook course and retain its job across interrupted calls. */
import { setTimeout } from 'node:timers/promises'
import { z } from 'zod'
import type { ToolExecution } from '@deepseek-ai/dsh-tools'
import { courseOperation } from './student/records/courses.ts'
import { COURSE_REQUIREMENT_LIMIT, courseGenerationOptionsSchema, lessonSchema } from './student/openmaic.ts'
import { boundedOpenmaicOperation } from './student/openmaic/connection.ts'
import type {} from './student/openmaic/service.ts'

const inputSchema = courseGenerationOptionsSchema.extend({
  blockId: z.string().min(1).max(160),
  requirement: z.string().trim().min(1).max(COURSE_REQUIREMENT_LIMIT),
})

/**
 * Wait for the selected course while retaining accepted jobs across cancellation.
 * @param raw - model-supplied course identity, requirements and generation options.
 * @param exec - authorized Study session and cancellation signal.
 * @returns the original classroom identity and playable URL.
 */
export async function generateClassroom(raw: unknown, exec: ToolExecution): Promise<string> {
  const { blockId, ...options } = inputSchema.parse(raw)
  if (!exec.agent) throw new Error('Open a Study session to generate a course.')
  const provider = exec.agent.ctx.get('studentOpenmaic')!
  return boundedOpenmaicOperation(exec.signal, provider.maxWaitMs, async signal => {
    const execution = { ...exec, signal }
    let lesson = lessonSchema.parse(await courseOperation(execution, { action: 'continue', id: blockId, ...options }))
    while (lesson.status === 'generating') {
      await setTimeout(provider.pollIntervalMs, undefined, { signal })
      lesson = lessonSchema.parse(await courseOperation(execution, { action: 'continue', id: blockId }))
    }
    if (lesson.status !== 'ready' || !lesson.classroomId || !lesson.url) throw new Error(`OpenMAIC generation failed. Retry the same course ${blockId}.`)
    return `Classroom ID: ${lesson.classroomId}\nClassroom URL:\n${lesson.url}`
  })
}
