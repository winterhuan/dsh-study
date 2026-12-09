/** Bounded native-message summaries; replay never runs teaching or writes learning results. */
import { Service, type Context } from '@deepseek-ai/cordis'
import type { Session } from '@deepseek-ai/dsh-session'
import type { ProjectionDefinition, ProjectionHandle } from '@deepseek-ai/dsh-session-projection'
import { z } from 'zod'

const entry = z.object({ id: z.string(), seq: z.number(), at: z.number(), title: z.string(), question: z.string(), answer: z.string(), feedback: z.string(), recording: z.boolean() })
/** A detached excerpt with a stable native message identity. */
export type RecentEntry = z.infer<typeof entry>
const stateSchema = z.object({ entries: z.array(entry), active: z.string().nullable(), title: z.string(), receipts: z.array(z.string()) })
type State = z.infer<typeof stateSchema>
const sourceSchema = z.object({ rpcId: z.string(), studentLearning: z.object({ title: z.string() }).optional(), studentAttempt: z.object({ question: z.string(), answer: z.string(), recording: z.boolean() }).optional(), studentAudio: z.object({ audioId: z.string() }).optional() })
const definition: ProjectionDefinition<'studentRecent', State> = {
  key: 'studentRecent', stateVersion: 1, stateSchema, init: () => ({ entries: [], active: null, title: '', receipts: [] }),
  apply(state, event) {
    if (event.type === 'agent/inbox/spliced') {
      let next = state
      for (const message of event.data.inserted) {
        if (message.source.kind === 'user' && 'studentRequestHash' in message.source && 'rpcId' in message.source) { const id = message.source.rpcId; next = { ...next, receipts: [...next.receipts.filter(prior => prior !== id), id].slice(-1000) } }
        const source = sourceSchema.safeParse(message.source).data
        if (!source || (!source.studentLearning && !source.studentAttempt && !source.studentAudio) || next.entries.some(row => row.id === source.rpcId)) continue
        const title = source.studentLearning?.title ?? next.title
        const attempt = source.studentAttempt
        next = { ...next, title, entries: [...next.entries, { id: source.rpcId, seq: event.seq, at: event.time, title, question: attempt?.question ?? '', answer: attempt?.answer ?? '', recording: attempt?.recording ?? false, feedback: '' }].slice(-20) }
      }
      return next
    }
    if (event.type === 'user/message') {
      const source = sourceSchema.safeParse(event.data.source).data
      if (source && state.entries.some(row => row.id === source.rpcId)) return { ...state, active: source.rpcId }
      // Synthetic context does not end the learner's turn; ordinary chat does.
      if (event.data.source.kind === 'user') return { ...state, active: null }
    }
    if (event.type === 'assistant/message' && state.active) {
      const text = event.data.message.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
      if (!text) return state
      return { ...state, entries: state.entries.map(row => row.id === state.active ? { ...row, feedback: (row.feedback + (row.feedback ? '\n' : '') + text).slice(0, 3000) } : row) }
    }
    return state
  },
}
declare module '@deepseek-ai/cordis' { interface Context { studentRecent: StudentRecent } }
/** Owns projection readiness; consumers read through this service after session preparation. */
export class StudentRecent extends Service {
  static inject = ['sessionProjections']
  private handle!: ProjectionHandle<State>
  constructor(ctx: Context) { super(ctx, 'studentRecent') }
  async [Service.init](): Promise<void> { this.handle = await this.ctx.sessionProjections.register(definition) }
  /** Check whether the native inbox admitted this request. */
  accepted(session: Session, requestId: string): boolean { return this.handle.stateOf(session).receipts.includes(requestId) }
  /** Read detached recent excerpts without retaining the observed session.
   * @param session - Live or query-prepared session.
   * @returns At most twenty native learning messages.
   */
  entries(session: Session): RecentEntry[] { return structuredClone(this.handle.stateOf(session).entries) }
}
