/** Register learning at existing message and reply extension points. */
import type { Context } from '@deepseek-ai/cordis'
import type { PropsRuntime, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots'
import type { ChatNode, ToolCallBlock } from '@deepseek-ai/dsh-client-ui-chat/client'
import type { UserTextRule } from '@deepseek-ai/dsh-client-ui-conversation/client'
import { z } from 'zod'
import { LearningCard } from './learning-card.tsx'
import type { LearningActions } from './learning-actions.ts'
import { NS } from './locales.ts'
const sourceSchema = z.object({ studentActivity: z.object({ id: z.string(), action: z.enum(['start', 'answer', 'end']), attemptId: z.string().optional() }) })
const questionResult = z.object({ activityId: z.string(), questionId: z.string(), saved: z.literal(true) })
/** Compact generated activity messages while retaining their original copyable text. */
export const learningMessageRule: UserTextRule = {
  id: 'student-learning-message', order: -100,
  match(text, from) {
    if (from !== 0) return
    const header = /^学习活动 [a-f0-9]{40}：([^\n]+)\n材料版本 [a-f0-9]{64}。study_activity read /u.exec(text)
    if (!header) return
    return { id: 'text', start: 0, end: text.length, data: { text, display: header[1]! } }
  },
}
function UserLearning({ source, sessionId, useResource, api, t }: PropsRuntime<'conversation.chat.user.before'> & PropsLocale<typeof NS> & { api: LearningActions }) {
  const parsed = sourceSchema.safeParse(source)
  if (!parsed.success) return null
  const value = parsed.data.studentActivity
  return <LearningCard {...{ sessionId, useResource, api, t }} id={value.id} material={value.action === 'start'} summary={value.action === 'end'} attemptId={value.attemptId} />
}
function cardResults(block: ToolCallBlock): { activityId: string; questionId: string }[] {
  const values: { activityId: string; questionId: string }[] = []
  if ('kind' in block && !block.isError && (block.call?.name ?? block.name) === 'study_activity') for (const part of block.content) {
    if (part.type !== 'text') continue
    try { const parsed = questionResult.safeParse(JSON.parse(part.text)); if (parsed.success) values.push(parsed.data) } catch {}
  }
  return [...values, ...block.subCalls.flatMap(cardResults)]
}
function LearningQuestions({ turn, useChat, useSessions, sessionId, useResource, api, t }: PropsRuntime<'conversation.chat.turnTail'> & PropsLocale<typeof NS> & { api: LearningActions }) {
  const preset = useSessions(s => s.byId[sessionId]?.projectionValues?.agentPreset), snapshot = useChat(s => s)
  if (preset !== 'student') return null
  const questions = snapshot.locations.getTurn(turn.turn).flatMap(key => {
    const node = snapshot.nodes.get(key)
    return node?.kind === 'tool-call' ? cardResults((node as ChatNode<'tool-call'>).data.root) : []
  })
  return questions.map(q => <LearningCard key={q.questionId} {...{ sessionId, useResource, api, t }} id={q.activityId} questionId={q.questionId} />)
}
export function registerLearningConversation(ctx: Context, api: LearningActions): void {
  ctx.uiConversation.userText.register(learningMessageRule)
  ctx.slots.inject('conversation.chat.user.before', () => ctx.slots.register({ name: 'conversation.chat.user.before', registrant: 'student-learning-source', priority: -10, locale: NS, select: props => sourceSchema.safeParse(props.source).success ? {} : null, inject: () => ({ api }) }, UserLearning))
  ctx.slots.inject('conversation.chat.turnTail', () => ctx.slots.register({ name: 'conversation.chat.turnTail', id: 'student-learning-questions', order: 25, locale: NS, inject: () => ({ api }) }, LearningQuestions))
}
