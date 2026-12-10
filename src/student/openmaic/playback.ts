/** Authorized playback opening preserves original Student lesson and learner ownership. */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { Remote, TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol'
import type {} from '@deepseek-ai/dsh-typert-registry'
import type {} from '@deepseek-ai/dsh-api-remote-access'
import type {} from './service.ts'
import { lessonSchema } from '../openmaic.ts'
import type { StudentSessionId } from '../types.ts'
import type { OpenmaicBrowserResult } from './browser.ts'

declare module '@deepseek-ai/cordis' { interface Context { /** Same-workspace lesson playback through dedicated authenticated Chrome. */ studentOpenmaicPlayback: StudentOpenmaicPlayback } }
/** Safe opening outcome retains pending ownership and parent login failures. */
export type OpenmaicPlaybackResult = OpenmaicBrowserResult | { status: 'unavailable' | 'ownership-unresolved'; reason: string }
/** Browser opening is a Client action, not a model-visible secret exchange. */
export class StudentOpenmaicPlayback extends TypertRemoteService {
  static inject = ['typert', 'agents', 'studentOpenmaic', 'remoteAccess']
  constructor(ctx: Context) { super(ctx, 'studentOpenmaicPlayback') }
  /**
   * Open one independently read lesson after checking original learner, term and block.
   * @param sessionId - Registered main Student conversation identity.
   * @param lessonId - Original agent-authored lesson-log entry.
   * @param signal - Cancellation for independent reads and browser opening.
   * @returns Safe playback, unresolved ownership or recovery outcome.
   */
  @Remote({ resources: { session: sessionId => sessionId } })
  async open(sessionId: StudentSessionId, lessonId: string, signal: AbortSignal): Promise<OpenmaicPlaybackResult> {
    const agent = this.ctx.agents.get(sessionId)
    if (!agent || agent.session.id !== sessionId || agent.session.header.parentSession || agent.session.header.origin === 'subagent') return { status: 'unavailable', reason: 'Open the original Student conversation to continue this classroom.' }
    const records = agent.ctx.get('studentRecords')
    return records && agent.session.header.cwd
      ? records.run(agent.session.header.cwd, () => this.openLesson(agent, lessonId, signal))
      : this.openLesson(agent, lessonId, signal)
  }
  private async openLesson(agent: Agent, lessonId: string, signal: AbortSignal): Promise<OpenmaicPlaybackResult> {
    const workspace = agent.session.header.cwd!
    const store = agent.ctx.get('studentRecords')?.ensure({ agent, signal })
    const row = store?.interactive(lessonId)
    if (!row) return { status: 'unavailable', reason: 'Course not found.' }
    const lesson = lessonSchema.parse(JSON.parse(String(row.lesson)))
    if (lesson.status !== 'ready' || !lesson.classroomId || !lesson.learnerKey || !lesson.learnerId || !lesson.termId) return { status: 'unavailable', reason: 'The classroom is not ready.' }
    const active = store!.courseOwner()
    if (active.learnerId !== lesson.learnerId || active.termId !== lesson.termId) return { status: 'ownership-unresolved', reason: 'Course belongs to a different learner or term.' }
    const owner = { learnerId: lesson.learnerId, termId: lesson.termId, blockId: lessonId, classroomId: lesson.classroomId, learnerKey: lesson.learnerKey, base: lesson.base }
    if (!await this.ctx.studentOpenmaic.generation(workspace).verify(owner, lesson.classroomId, signal)) return { status: 'ownership-unresolved', reason: 'Classroom identity changed.' }
    const result = await this.ctx.studentOpenmaic.browser.open(lesson.classroomId, signal)
    if (result.status === 'opened') store!.learningProfile.opened(JSON.stringify(active), lessonId)
    return result
  }
}
