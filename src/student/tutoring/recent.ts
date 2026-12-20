/** Bounded native-message summaries; replay never runs teaching or writes learning results. */
import { Service, type Context } from '@deepseek-ai/cordis'
import type { Session, SessionEvent } from '@deepseek-ai/dsh-session'
import type { ProjectionDefinition, ProjectionHandle } from '@deepseek-ai/dsh-session-projection'
import { z } from 'zod'
import { attemptMaterialSchema } from '../profile/schema.ts'

const entry = z.object({ id: z.string(), seq: z.number(), at: z.number(), title: z.string(), question: z.string(), answer: z.string(), feedback: z.string(), recording: z.boolean(), attempt: z.boolean().optional(), targetId: z.string().optional(), material: attemptMaterialSchema.optional() })
/** A detached excerpt with a stable native message identity. */
export type RecentEntry = z.infer<typeof entry>
const stateSchema = z.object({ entries: z.array(entry), active: z.string().nullable(), title: z.string(), receipts: z.array(z.string()), material: attemptMaterialSchema.nullable(), sources: z.record(z.string(), attemptMaterialSchema), turnSources: z.record(z.string(), attemptMaterialSchema) })
type State = z.infer<typeof stateSchema>
function remember(sources: State['sources'], key: string, material: NonNullable<State['material']>) {
  const keys = Object.keys(sources)
  const base = keys.length >= 1000 ? Object.fromEntries(keys.slice(-999).map(id => [id, sources[id]!])) : sources
  return { ...base, [key]: material }
}
const sourceSchema = z.object({ rpcId: z.string(), studentLearning: z.object({ title: z.string(), material: attemptMaterialSchema.optional() }).optional(), studentAttempt: z.object({ question: z.string(), answer: z.string(), recording: z.boolean(), targetId: z.string().optional(), material: attemptMaterialSchema.optional() }).optional(), studentAudio: z.object({ audioId: z.string() }).optional() })
const definition: ProjectionDefinition<'studentRecent', State> = {
  key: 'studentRecent', stateVersion: 3, stateSchema, init: initialState,
  apply(state, event) {
    if (event.type === 'agent/inbox/spliced') {
      let next = state
      for (const message of event.data.inserted) {
        if (message.source.kind === 'user' && 'studentRequestHash' in message.source && 'rpcId' in message.source) { const id = message.source.rpcId; next = { ...next, receipts: [...next.receipts.filter(prior => prior !== id), id].slice(-1000) } }
        const source = sourceSchema.safeParse(message.source).data
        if (!source || (!source.studentLearning && !source.studentAttempt && !source.studentAudio) || next.entries.some(row => row.id === source.rpcId)) continue
        const attempt = source.studentAttempt
        const title = source.studentLearning?.title ?? attempt?.material?.title ?? next.title
        const nextEntries = [...next.entries, { id: source.rpcId, seq: event.seq, at: event.time, title, question: attempt?.question ?? '', answer: attempt?.answer ?? '', recording: attempt?.recording ?? false, feedback: '', ...(attempt ? { attempt: true, ...(attempt.targetId ? { targetId: attempt.targetId } : {}), material: attempt.material } : {}), ...(source.studentLearning?.material ? { material: source.studentLearning.material } : {}) }]
        next = { ...next, title, entries: nextEntries.length > 2000 ? nextEntries.slice(-2000) : nextEntries }
      }
      return next
    }
    if (event.type === 'user/message') {
      const source = sourceSchema.safeParse(event.data.source).data
      if (source && state.entries.some(row => row.id === source.rpcId)) return { ...state, active: source.rpcId, ...(source.studentLearning ? { material: source.studentLearning.material ?? null } : source.studentAttempt?.material ? { material: source.studentAttempt.material } : {}) }
      // Ordinary chat ends feedback attachment to the prior submission while preserving the active learning material for follow-up teaching aids.
      if (event.data.source.kind === 'user') return { ...state, active: null }
    }
    if (event.type === 'tool/call' && ['openmaic_render', 'openmaic_widget', 'openmaic_slide', 'study_practice_pack', 'study_explainer', 'study_3d_lab'].includes(event.data.name) && state.material) {
      return { ...state, sources: remember(state.sources, event.data.callId, state.material) }
    }
    if (event.type === 'assistant/message') {
      const text = event.data.message.content.flatMap(part => part.type === 'text' ? [part.text] : []).join('\n')
      if (!text.trim()) return state
      const turnId = `turn-${event.data.turn}`
      if (state.material && state.turnSources[turnId] !== state.material) state = { ...state, turnSources: remember(state.turnSources, turnId, state.material) }
      if (!state.active) return state
      return { ...state, entries: state.entries.map(row => row.id === state.active ? { ...row, feedback: (row.feedback + (row.feedback ? '\n' : '') + text).slice(0, 3000) } : row) }
    }
    return state
  },
}
function initialState(): State { return { entries: [], active: null, title: '', receipts: [], material: null, sources: {}, turnSources: {} } }
function foldEvents(events: readonly SessionEvent[]): State {
  let state = initialState()
  for (const event of events) state = definition.apply(state, event)
  return state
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
  entries(session: Session): RecentEntry[] { return structuredClone(this.handle.stateOf(session).entries.slice(-20)) }
  /** All actual attempts are required for longitudinal judgments; text is bounded per submission. */
  attempts(session: Session): RecentEntry[] { return structuredClone(this.handle.stateOf(session).entries.filter(row => row.attempt)) }
  /** Read recent excerpts by replaying a SessionQuery observation in the Host.
   * @param events - validated raw events from one live-preferred observation.
   * @returns At most twenty native learning messages detached from the observation.
   */
  entriesFromEvents(events: readonly SessionEvent[]): RecentEntry[] { return structuredClone(foldEvents(events).entries.slice(-20)) }
  /** Read evidence and activity excerpts from one replay.
   * @param events - validated raw events from one live-preferred observation.
   * @returns Submitted answers and the last twenty learning messages.
   */
  evidenceFromEvents(events: readonly SessionEvent[]) {
    const { entries } = foldEvents(events)
    return { attempts: entries.filter(row => row.attempt), recent: entries.slice(-20) }
  }
  /** Resolve material from the original rendered aid, turn, audio or recitation request, never from the latest inbox. */
  materialFor(session: Session, source: { kind: 'aid'; callId: string } | { kind: 'turn'; turnId: string } | { kind: 'listening'; requestId: string } | { kind: 'recitation'; requestId: string }) {
    const state = this.handle.stateOf(session)
    if (source.kind === 'turn') return structuredClone(state.turnSources[source.turnId])
    return structuredClone(source.kind === 'aid' ? state.sources[source.callId] : state.entries.find(row => row.id === source.requestId)?.material)
  }
}
