import { TutoringAnswerForm, type SubmitTutoringAnswer } from './tutoring-answer.tsx'
/** Present persisted teaching aids directly beneath the Student reply. */
import type { Context } from '@deepseek-ai/cordis'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ChatNode, ToolCallBlock, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { NS } from './locales.ts'
import { TeachingAid } from '../../client/TeachingAid.tsx'

type Props = PropsRuntime<'conversation.chat.turnTail'> & PropsLocale<typeof NS> & { submit?: (sessionId: PropsRuntime<'conversation.chat.turnTail'>['sessionId'], ...args: Parameters<SubmitTutoringAnswer>) => Promise<void> }
const aidNames = new Set(['openmaic_widget', 'openmaic_slide', 'openmaic_render'])
function results(block: ToolCallBlock): ToolResultNode[] {
  const own = 'kind' in block && !block.isError && aidNames.has(block.call?.name ?? block.name) ? [block] : []
  return [...own, ...block.subCalls.flatMap(results)]
}

/**
 * Find a Turn's official teaching results and render their retained content.
 * @param props - native Session hooks, Turn identity and locale.
 * @returns no contribution for other presets or Turns without teaching aids.
 */
export function TeachingAids({ turn, useSessions, sessionId, useChat, t, submit }: Props) {
  const preset = useSessions(state => state.byId[sessionId]?.projectionValues?.agentPreset)
  const snapshot = useChat(value => value)
  const aids = snapshot.locations.getTurn(turn.turn).flatMap(key => {
    const node = snapshot.nodes.get(key)
    return node?.kind === 'tool-call' ? results((node as ChatNode<'tool-call'>).data.root) : []
  })
  if (preset !== 'student' || !aids.length) return null
  return <section className="student-teaching-aids" aria-label={t('teachingAids')}>
    <h3>{t('teachingAids')}</h3><p>{t('teachingAidsHelp')}</p>
    {aids.map(block => {
      const toolName = block.call?.name ?? block.name
      return <TutoringAnswerForm key={block.callId} callId={block.callId} t={t} defaultCollapsed={toolName === 'openmaic_slide'} {...(submit ? { submit: (answer, requestId) => submit(sessionId, answer, requestId) } : {})}><TeachingAid callId={block.callId} block={block} toolName={toolName} t={t} /></TutoringAnswerForm>
    })}
  </section>
}

/**
 * Register discovery in the existing completed-reply surface.
 * @param context - native conversation and slot services.
 */
export function registerTeachingAids(context: Context): void {
  context.slots.inject('conversation.chat.turnTail', () => context.slots.register({
    name: 'conversation.chat.turnTail', id: 'student-teaching-aids', order: 24, locale: NS,
    inject: () => ({ submit: async (sessionId: Props['sessionId'], answer: Parameters<SubmitTutoringAnswer>[0], requestId: string) => {
      const result = await context.remote.student.answerTutoring(sessionId, answer, requestId, new AbortController().signal)
      if (!result.ok) throw new Error(result.error.message)
    } }),
  }, TeachingAids))
}
