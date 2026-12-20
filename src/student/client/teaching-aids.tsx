import { useEffect } from 'react'
import { z } from 'zod'
import { TutoringAnswerForm, type SubmitTutoringAnswer } from './tutoring-answer.tsx'
/** Present persisted teaching aids directly beneath the Student reply. */
import type { Context } from '@deepseek-ai/cordis'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ChatNode, ToolCallBlock, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client'
import { reportAssistantReply, reportCompanionSignal } from './companion/companion-bus.ts'
import { NS } from './locales.ts'
import { TeachingAid } from '../../client/TeachingAid.tsx'
import type { PracticePackHandlers } from '../../client/PracticePackCard.tsx'
import type { Lab3dHandlers } from '../../client/Lab3dCard.tsx'
import { openmaicMetaFrom } from '../../fragment.ts'
import type { PersistedPracticeAttempt, PracticeRecordInput } from '../practice/schema.ts'
import type { RenderExplainerMp4Reply, RenderExplainerMp4Request } from '../video/schema.ts'
import type { SpeakText } from './english-speech.ts'

type Props = PropsRuntime<'conversation.chat.turnTail'> & PropsLocale<typeof NS> & {
  draftHint?: (sessionId: PropsRuntime<'conversation.chat.turnTail'>['sessionId'], prompt: string) => void
  submit?: (sessionId: PropsRuntime<'conversation.chat.turnTail'>['sessionId'], ...args: Parameters<SubmitTutoringAnswer>) => Promise<void>
  recordPractice?: (sessionId: PropsRuntime<'conversation.chat.turnTail'>['sessionId'], input: PracticeRecordInput) => Promise<PersistedPracticeAttempt>
  synthesizeSpeech?: SpeakText
  exportExplainerMp4?: (sessionId: PropsRuntime<'conversation.chat.turnTail'>['sessionId'], request: RenderExplainerMp4Request, signal: AbortSignal) => Promise<RenderExplainerMp4Reply>
}
const aidNames = new Set(['openmaic_widget', 'openmaic_slide', 'openmaic_render', 'study_practice_pack', 'study_explainer', 'study_3d_lab'])
const boundSource = z.object({ material: z.object({ title: z.string().optional(), selection: z.object({ kind: z.string() }).passthrough() }).optional() })
const learningSource = z.object({ studentLearning: boundSource.optional(), studentAttempt: boundSource.optional() })
function results(block: ToolCallBlock): ToolResultNode[] {
  const own = 'kind' in block && !block.isError && aidNames.has(block.call?.name ?? block.name) ? [block] : []
  return [...own, ...block.subCalls.flatMap(results)]
}
function hasBuiltInInteraction(toolName: string, block: ToolResultNode): boolean {
  if (toolName === 'openmaic_slide' || toolName === 'openmaic_widget' || toolName === 'study_explainer') return true
  if (toolName !== 'openmaic_render') return false
  const meta = openmaicMetaFrom(block.meta)
  return !!meta && /openmaicSubmitAnswer|<form\b|<textarea\b|<input\b/iu.test(meta.fragment)
}
function hasBuiltInSubmitForm(toolName: string, block: ToolResultNode): boolean {
  if (toolName !== 'openmaic_render') return false
  const meta = openmaicMetaFrom(block.meta)
  return !!meta && /<form\b/iu.test(meta.fragment)
}

/**
 * Find a Turn's official teaching results and render their retained content.
 * @param props - native Session hooks, Turn identity and locale.
 * @returns no contribution for other presets or Turns without teaching aids.
 */
export function TeachingAids({ turn, useSessions, sessionId, useChat, t, submit, draftHint, recordPractice, synthesizeSpeech, exportExplainerMp4 }: Props) {
  const preset = useSessions(state => state.byId[sessionId]?.projectionValues?.agentPreset)
  const snapshot = useChat(value => value)
  const turnKeys = snapshot.locations.getTurn(turn.turn)
  const settledText = preset === 'student' ? turnKeys.flatMap(key => {
    const node = snapshot.nodes.get(key)
    if (node?.kind !== 'assistant-step') return []
    const data = (node as ChatNode<'assistant-step'>).data
    if (data.status !== 'settled') return []
    return data.blocks.flatMap(block => block.kind === 'text' ? [block.text] : [])
  }).join('\n').trim() : ''
  useEffect(() => {
    if (preset === 'student' && settledText && turn.end) reportAssistantReply(sessionId, turn.turn, settledText, turn.end.time)
  }, [preset, sessionId, turn.turn, turn.end, settledText])
  const hintProps = { sessionId, draftHint: draftHint ? (prompt: string) => draftHint(sessionId, prompt) : undefined }
  const aids = turnKeys.flatMap(key => {
    const node = snapshot.nodes.get(key)
    return node?.kind === 'tool-call' ? results((node as ChatNode<'tool-call'>).data.root) : []
  })
  if (preset !== 'student') return null
  const order = Array.isArray(snapshot.order) ? snapshot.order : []
  const lastStepKey = turnKeys.findLast(key => snapshot.nodes.get(key)?.kind === 'assistant-step' || snapshot.nodes.get(key)?.kind === 'tool-call')
  let activeMaterial: { title?: string | undefined; selection: { kind: string; [key: string]: unknown } } | undefined
  for (let index = lastStepKey ? order.lastIndexOf(lastStepKey) - 1 : -1; index >= 0; index--) {
    const node = snapshot.nodes.get(order[index]!)
    if (node?.kind !== 'user' && node?.kind !== 'steering') continue
    const source = learningSource.safeParse((node as ChatNode<'user' | 'steering'>).data.source).data
    if (!source?.studentLearning && !source?.studentAttempt?.material) continue
    activeMaterial = source.studentLearning?.material ?? source.studentAttempt?.material
    break
  }
  if (!aids.length) {
    if (!settledText || !submit || !activeMaterial) return null
    return <TutoringAnswerForm {...hintProps} key={`turn-${turn.turn}`} callId={`turn-${turn.turn}`} sourceKind="turn" initialQuestion={settledText.slice(-300)} t={t} defaultCollapsed submit={async (answer, requestId) => { await submit(sessionId, answer, requestId); reportCompanionSignal(sessionId, 'encouraging') }} />
  }
  return <section className="student-teaching-aids" aria-label={t('teachingAids')}>
    <h3>{t('teachingAids')}</h3><p>{t('teachingAidsHelp')}</p>
    {aids.map(block => {
      const toolName = block.call?.name ?? block.name
      if (toolName === 'study_practice_pack' || toolName === 'study_3d_lab') {
        const packHandlers: PracticePackHandlers & Lab3dHandlers = {
          ...(toolName === 'study_3d_lab' && synthesizeSpeech ? { synthesizeSpeech: (request: Parameters<SpeakText>[1], signal: AbortSignal) => synthesizeSpeech(sessionId, request, signal) } : {}),
          ...(submit ? { submitToTutor: async (answer, requestId) => { await submit(sessionId, answer, requestId); reportCompanionSignal(sessionId, 'encouraging') } } : {}),
          ...(recordPractice && (activeMaterial || toolName === 'study_3d_lab') ? {
            recordPractice: (input: PracticeRecordInput) => recordPractice(sessionId, input),
            onLocalCorrect: () => reportCompanionSignal(sessionId, 'encouraging'),
          } : {}),
        }
        return <TeachingAid key={block.callId} callId={block.callId} block={block} toolName={toolName} t={t} {...packHandlers} />
      }
      const explainerHandlers = toolName === 'study_explainer'
        ? {
            ...(synthesizeSpeech ? { synthesizeSpeech: (request: Parameters<SpeakText>[1], signal: AbortSignal) => synthesizeSpeech(sessionId, request, signal) } : {}),
            ...(exportExplainerMp4 ? { exportMp4: (request: RenderExplainerMp4Request, signal: AbortSignal) => exportExplainerMp4(sessionId, request, signal) } : {}),
          }
        : {}
      return <TutoringAnswerForm {...hintProps} key={block.callId} callId={block.callId} t={t} defaultCollapsed={hasBuiltInInteraction(toolName, block)} autoSubmitFromFrame={hasBuiltInSubmitForm(toolName, block)} {...(submit ? { submit: async (answer, requestId) => { await submit(sessionId, answer, requestId); reportCompanionSignal(sessionId, 'encouraging') } } : {})}><TeachingAid callId={block.callId} block={block} toolName={toolName} t={t} {...explainerHandlers} /></TutoringAnswerForm>
    })}
  </section>
}

/**
 * Register discovery in the existing completed-reply surface.
 * @param context - native conversation and slot services.
 * @param draftHint - append a question without sending it.
 * @param synthesizeSpeech - optional host TTS callback for explainer narration and scene read-aloud.
 * @param exportExplainerMp4 - optional local MP4 video renderer callback.
 */
export function registerTeachingAids(
  context: Context,
  draftHint: NonNullable<Props['draftHint']>,
  synthesizeSpeech?: SpeakText,
  exportExplainerMp4?: Props['exportExplainerMp4'],
): void {
  context.slots.inject('conversation.chat.turnTail', () => context.slots.register({
    name: 'conversation.chat.turnTail', id: 'student-teaching-aids', order: 24, locale: NS,
    inject: () => ({
      draftHint,
      ...(synthesizeSpeech ? { synthesizeSpeech } : {}),
      ...(exportExplainerMp4 ? { exportExplainerMp4 } : {}),
      submit: async (sessionId: Props['sessionId'], answer: Parameters<SubmitTutoringAnswer>[0], requestId: string) => {
        const result = await context.remote.student.answerTutoring(sessionId, answer, requestId, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
      },
      recordPractice: async (sessionId: Props['sessionId'], input: PracticeRecordInput) => {
        const result = await context.remote.student.practice(sessionId, { action: 'record', input }, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        if (result.value.kind !== 'recorded') throw new Error()
        return result.value.attempt
      },
    }),
  }, TeachingAids))
}
