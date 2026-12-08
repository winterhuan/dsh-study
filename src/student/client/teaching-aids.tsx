/** Present persisted teaching aids directly beneath the Student reply. */
import type { Context } from '@deepseek-ai/cordis'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ChatNode, ToolCallBlock, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { NS } from './locales.ts'
import { TeachingAid } from '../../client/TeachingAid.tsx'

type Props = PropsRuntime<'conversation.chat.turnTail'> & PropsLocale<typeof NS>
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
export function TeachingAids({ turn, useSessions, sessionId, useChat, t }: Props) {
  const preset = useSessions(state => state.byId[sessionId]?.projectionValues?.agentPreset)
  const snapshot = useChat(value => value)
  const aids = snapshot.locations.getTurn(turn.turn).flatMap(key => {
    const node = snapshot.nodes.get(key)
    return node?.kind === 'tool-call' ? results((node as ChatNode<'tool-call'>).data.root) : []
  })
  if (preset !== 'student' || !aids.length) return null
  return <section className="student-teaching-aids" aria-label={t('teachingAids')}>
    <h3>{t('teachingAids')}</h3><p>{t('teachingAidsHelp')}</p><p>{t('learningCardDisplayOnly')}</p>
    {aids.map(block => <TeachingAid key={block.callId} callId={block.callId} block={block} toolName={block.call?.name ?? block.name} t={t} />)}
  </section>
}

/**
 * Register discovery in the existing completed-reply surface.
 * @param context - native conversation and slot services.
 */
export function registerTeachingAids(context: Context): void {
  context.slots.inject('conversation.chat.turnTail', () => context.slots.register({
    name: 'conversation.chat.turnTail', id: 'student-teaching-aids', order: 24, locale: NS,
  }, TeachingAids))
}
