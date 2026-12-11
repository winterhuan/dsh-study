import { useState } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { z } from 'zod'
import { NS } from './locales.ts'
import { knowledgeAddress } from './resource.ts'
import type { CheckReading } from './reading-review.tsx'
import { ListeningPractice } from './listening-practice.tsx'
import type { AudioTranscript } from '../knowledge/transcript.ts'
import type { SubmitTutoringAnswer } from './tutoring-answer.tsx'
import css from './learning.module.css'

const audioSource = z.object({ rpcId: z.string(), studentAudio: z.object({ bookId: z.string(), audioId: z.string(), sha256: z.string() }) })
type Props = PropsRuntime<'conversation.chat.user.before'> & PropsLocale<typeof NS> & {
  checkReading(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], ...args: Parameters<CheckReading>): ReturnType<CheckReading>
  readTranscript(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], selection: z.infer<typeof audioSource>['studentAudio']): Promise<AudioTranscript | null>
  confirmReceipt(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], id: string): Promise<boolean>
  submit(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], ...args: Parameters<SubmitTutoringAnswer>): Promise<void>
}

/** Load original audio and reviewed timing only when the learner opens practice. */
function TutoringAudio({ source, sessionId, useResource, t, readTranscript, submit, confirmReceipt, checkReading }: Props) {
  const [load, setLoad] = useState(0), [ready, setReady] = useState(false)
  const [transcript, setTranscript] = useState<AudioTranscript | null>(null), [error, setError] = useState('')
  const selection = audioSource.safeParse(source).data
  const address = selection && load ? knowledgeAddress(sessionId, { kind: 'audio', ...selection.studentAudio }, load) : ''
  const audio = useResource<'student-knowledge'>(address)
  if (!selection) return null
  if (audio.value?.kind === 'audio' && ready) return <ListeningPractice key={sessionId + selection.rpcId + (transcript?.revision ?? 0)} checkReading={(answer, signal) => checkReading(sessionId, answer, signal)} storageKey={'study-listening:' + sessionId + ':' + selection.rpcId + ':' + selection.studentAudio.sha256} confirmReceipt={id => confirmReceipt(sessionId, id)} src={`data:${audio.value.mediaType};base64,${audio.value.data}`} transcript={transcript} requestId={selection.rpcId} submit={(answer, requestId) => submit(sessionId, answer, requestId)} t={t} />
  return <div className={css.actions}>
    <Button size="sm" variant="outline" disabled={!!load && !audio.failure && !error} onClick={() => {
      setLoad(value => value + 1); setError(''); setReady(false)
      void readTranscript(sessionId, selection.studentAudio).then(value => { setTranscript(value); setReady(true) }).catch(reason => setError(reason instanceof Error ? reason.message : t('tutoringFailed')))
    }}>{t(load && !audio.failure && !error ? 'learningLoadingRecording' : 'learningLoadRecording')}</Button>
    {(audio.failure || error) && <span role="alert">{error || audio.failure?.message}</span>}
  </div>
}

/** Mount listening practice on messages carrying verified listening material. */
export function registerTutoringAudio(context: Context): void {
  context.slots.inject('conversation.chat.user.before', () => context.slots.register({
    name: 'conversation.chat.user.before', registrant: 'student-tutoring-audio', priority: -10, locale: NS,
    select: ({ source }) => audioSource.safeParse(source).success ? {} : null,
    inject: () => ({
      checkReading: async (sessionId: Props['sessionId'], answer: Parameters<CheckReading>[0], signal: AbortSignal) => {
        const result = await context.remote.student.checkReading(sessionId, answer, signal)
        if (!result.ok) throw new Error(result.error.message)
        return result.value
      },
      confirmReceipt: async (sessionId: Props['sessionId'], id: string) => {
        const result = await context.remote.student.tutoringReceipt(sessionId, id, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        return result.value
      },
      readTranscript: async (sessionId: Props['sessionId'], selection: z.infer<typeof audioSource>['studentAudio']) => {
        const result = await context.remote.student.learningTranscript(sessionId, { action: 'read', ...selection }, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
        return result.value
      },
      submit: async (sessionId: Props['sessionId'], answer: Parameters<SubmitTutoringAnswer>[0], requestId: string) => {
        const result = await context.remote.student.answerTutoring(sessionId, answer, requestId, new AbortController().signal)
        if (!result.ok) throw new Error(result.error.message)
      },
    }),
  }, TutoringAudio))
}
