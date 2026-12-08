/** Host operations share the authorized main conversation and protected workspace store. */
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { ToolExecution } from '@deepseek-ai/dsh-tools'
import type { Context } from '@deepseek-ai/cordis'
import { createUserMessage } from '@deepseek-ai/dsh-llm'
import type {} from '../records/service.ts'
import { learningCommandSchema, transcriptCommandSchema, type LearningCommand, type LearningActivityView, type LearningActivity, type TranscriptCommand, type AudioTranscript, type LearningOverview } from './activity-schema.ts'
import { activitySourceState, snapshotActivitySource } from './activity-source.ts'
import type { LearningDelivery } from './activity-store.ts'

declare module '@deepseek-ai/dsh-llm' {
  interface MessageSourceMap {
    'student-activity': { kind: 'user'; rpcId: string; studentActivity: { id: string; action: 'start' | 'answer' | 'end'; attemptId?: string } }
  }
}
type Execution = Pick<ToolExecution, 'agent' | 'signal'>
function main(exec: Execution): Agent {
  const agent = exec.agent
  if (!agent?.session.header.cwd || agent.session.header.parentSession || agent.session.header.origin === 'subagent') throw new Error('请选择主学习会话')
  return agent
}
function deliveryText(activity: LearningActivity, delivery: LearningDelivery): string {
  const header = `学习活动 ${activity.id}：${activity.source.title}\n材料版本 ${activity.source.hash}。study_activity read 可分段读取保留材料；每次只提出一个小问题。`
  if (delivery.kind === 'start') return `${header}\n在当前会话辅导我${activity.source.audio ? '听读这份音频' : activity.source.original ? '独立重做这道题' : '学习这段课文'}。${activity.questions.length ? '已有题卡，请等我作答，不要提前展示旧答案或订正。' : '先读材料，再用 study_activity question 提供一个问题。'}\n${activity.source.text.slice(0, 4000)}${activity.source.text.length > 4000 ? '\n（材料有省略，请按需读取）' : ''}`
  if (delivery.kind === 'end') return `${header}\n本次学习已结束：${activity.attempts.filter(a => !a.skipped).length} 次回答、${activity.attempts.filter(a => a.skipped).length} 次跳过。请简短回顾实际行为和反馈来源，不将结束或播放解释为掌握。`
  const attempt = activity.attempts.find(a => a.id === delivery.attemptId)!, question = activity.questions.find(q => q.id === attempt.questionId)!
  return `${header}\n已保存尝试 ${attempt.id}，题目 ${question.id}：${question.prompt}\n${question.options.map(o => `${o.id}: ${o.text}`).join('\n')}\n${attempt.skipped ? '我跳过了这道题，请给一个可选提示，不要推断答错。' : `我的原回答：${JSON.stringify(attempt.answer)}\n已使用提示：${JSON.stringify(attempt.hints.map(h => question.hints[h]))}\n请用 study_activity feedback 保存辅导反馈，再在会话中解释。不确定时保持 unknown；不要将辅导评价写为官方成绩。`}`
}
/** Reconcile against durable inbox insertions before waking the driver; a lost response never admits twice. */
export async function deliverLearning(agent: Agent): Promise<void> {
  const records = agent.ctx.get('studentRecords')
  if (!records || !agent.session.header.cwd || agent.session.header.parentSession) return
  await records.run(agent.session.header.cwd, async () => {
    const store = records.current(agent.session.header.cwd!), owner = store.courseOwner()
    for (const delivery of store.learning.deliveries(owner, agent.session.id).filter(d => d.state === 'pending')) {
      const previous = agent.session.snapshotEvents().flatMap(event => event.type === 'agent/inbox/spliced' ? event.data.inserted : []).find(message => message.source.kind === 'user' && 'rpcId' in message.source && message.source.rpcId === delivery.id)
      if (previous && (!('studentActivity' in previous.source) || previous.source.studentActivity.id !== delivery.activityId || previous.source.studentActivity.attemptId !== delivery.attemptId)) throw new Error('学习消息身份冲突，请保留记录并重新打开会话')
      if (!previous) {
        const activity = store.learning.get(owner, delivery.activityId, agent.session.id)
        agent.followup(createUserMessage({ source: { kind: 'user', rpcId: delivery.id, studentActivity: { id: activity.id, action: delivery.kind, ...(delivery.attemptId ? { attemptId: delivery.attemptId } : {}) } }, content: [{ type: 'text', text: deliveryText(activity, delivery) }] }))
      }
      if (!await agent.ctx.sessions.flush(agent.session)) throw new Error('会话存储暂不可用，回答已保留，稍后重试反馈投递')
      store.learning.delivered(delivery)
    }
  })
}
/** Restore pending work only when its native session is restored, before the driver consumes its inbox. */
export function registerLearningRecovery(ctx: Context): void {
  ctx.on('agent/created', async ({ agent }) => { await deliverLearning(agent) })
}
/** Reads remain available when delivery fails; saved attempts never depend on tutor availability. */
export async function learningView(exec: Execution, id: string): Promise<LearningActivityView> {
  const agent = main(exec), store = agent.ctx.get('studentRecords')!.current(agent.session.header.cwd!), owner = store.courseOwner()
  const activity = store.learning.get(owner, id, agent.session.id)
  const sourceState = await activitySourceState(exec, store, activity.source)
  return { activity, sourceState, delivery: store.learning.deliveries(owner, agent.session.id, id).map(({ id, state }) => ({ id, state })) }
}
export async function learningOverview(exec: Execution): Promise<LearningOverview> {
  const agent = main(exec), store = agent.ctx.get('studentRecords')!.current(agent.session.header.cwd!), owner = store.courseOwner()
  const recommendations = []
  for (const rec of store.learning.recommendations(owner)) {
    if (await activitySourceState(exec, store, store.learning.get(owner, rec.activityId).source) !== 'current') continue
    recommendations.push(rec)
    if (recommendations.length === 3) break
  }
  return { owner, activities: store.learning.list(owner).map(a => ({ id: a.id, title: a.source.title, sessionId: a.sessionId, state: a.state, revision: a.revision, updatedAt: a.updatedAt })), recommendations }
}
export async function learningCommand(exec: Execution, raw: LearningCommand): Promise<LearningActivityView | LearningOverview> {
  const command = learningCommandSchema.parse(raw), agent = main(exec), records = agent.ctx.get('studentRecords')!
  let id: string | undefined
  await records.run(agent.session.header.cwd!, async () => {
    exec.signal.throwIfAborted()
    const store = records.ensure(exec), owner = store.courseOwner()
    if (command.action === 'dismiss') { store.learning.dismiss(owner, command.evidenceId); return }
    if (command.action === 'start') {
      const prior = store.learning.priorStart(owner, agent.session.id, command.requestId, command)
      if (prior) { id = prior.id; return }
      const { source, assets } = await snapshotActivitySource(exec, store, command.selection)
      id = store.learning.start(owner, agent.session.id, command.requestId, command, source, assets).id
    } else if (command.action === 'recommendation') {
      const prior = store.learning.priorStart(owner, agent.session.id, command.requestId, command)
      if (prior) { id = prior.id; return }
      const rec = store.learning.recommendations(owner).find(r => r.id === command.evidenceId)
      if (!rec) throw new Error('这条建议已更新，请刷新后选择')
      const original = store.learning.get(owner, rec.activityId)
      if (await activitySourceState(exec, store, original.source) !== 'current') throw new Error('材料已更新，请重新选择当前材料')
      id = store.learning.start(owner, agent.session.id, command.requestId, command, original.source, [], { activity: original, questionId: rec.questionId, segmentId: rec.segmentId }).id
    } else if (command.action === 'deliver') { store.learning.get(owner, command.id, agent.session.id); id = command.id }
    else id = store.learning.command(owner, agent.session.id, command).id
  })
  // Admission is already durable. Transport errors leave the outbox pending for the same identity.
  try { await deliverLearning(agent) } catch (error) { agent.ctx.logger.warn(`Student delivery pending: ${error instanceof Error ? error.message : String(error)}`) }
  return id ? learningView(exec, id) : learningOverview(exec)
}
export async function learningTranscript(exec: Execution, raw: TranscriptCommand): Promise<AudioTranscript | null> {
  const command = transcriptCommandSchema.parse(raw), agent = main(exec), records = agent.ctx.get('studentRecords')!
  return records.run(agent.session.header.cwd!, async () => {
    const store = command.action === 'read' ? records.current(agent.session.header.cwd!) : records.ensure(exec)
    const audio = store.audio.list(command.bookId).find(a => a.id === command.audioId && a.sha256 === command.sha256)
    if (!audio) throw new Error('音频已变更，请重新打开音频详情')
    exec.signal.throwIfAborted()
    return command.action === 'read' ? store.learning.transcript(audio.id, audio.sha256) ?? null : store.learning.saveTranscript(command, audio.duration)
  })
}
