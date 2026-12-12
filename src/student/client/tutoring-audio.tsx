import { useEffect, useRef, useState } from 'react'
import type { Context } from '@deepseek-ai/cordis'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import { z } from 'zod'
import { NS } from './locales.ts'
import { knowledgeAddress } from './resource.ts'
import type { CheckReading } from './reading-review.tsx'
import { ListeningPractice } from './listening-practice.tsx'
import { takeAudioAutoOpen } from './auto-open.ts'
import { requestKnowledgeLesson } from './knowledge-intent.ts'
import { readListeningResume, saveListeningResume } from './listening-resume.ts'
import { reportCompanionListening, reportCompanionSignal } from './companion/companion-bus.ts'
import type { AudioTranscript } from '../knowledge/transcript.ts'
import type { SubmitTutoringAnswer } from './tutoring-answer.tsx'
import type { SpeakEnglish } from './english-speech.ts'
import css from './learning.module.css'

const audioSource = z.object({
  rpcId: z.string(),
  studentLearning: z.object({ title: z.string().optional() }).optional(),
  studentAudio: z.object({ bookId: z.string(), audioId: z.string(), sha256: z.string(), lessonId: z.string().optional(), indexSha256: z.string().optional() }),
})
type Props = PropsRuntime<'conversation.chat.user.before'> & PropsLocale<typeof NS> & {
  synthesizeSpeech: SpeakEnglish
  checkReading(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], ...args: Parameters<CheckReading>): ReturnType<CheckReading>
  readTranscript(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], selection: z.infer<typeof audioSource>['studentAudio']): Promise<AudioTranscript | null>
  confirmReceipt(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], id: string): Promise<boolean>
  submit(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], ...args: Parameters<SubmitTutoringAnswer>): Promise<void>
  openKnowledgeLesson?(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], bookId: string, lessonId: string): void
}

/** Load original audio and reviewed timing automatically for a new listening message. */
function TutoringAudio({ source, sessionId, useResource, t, readTranscript, submit, confirmReceipt, checkReading, openKnowledgeLesson, synthesizeSpeech }: Props) {
  const [load, setLoad] = useState(0), [ready, setReady] = useState(false)
  const [transcript, setTranscript] = useState<AudioTranscript | null>(null), [error, setError] = useState('')
  const loadGen = useRef(0), alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false; loadGen.current += 1 } }, [])
  const selection = audioSource.safeParse(source).data
  const binding = selection ? { bookId: selection.studentAudio.bookId, audioId: selection.studentAudio.audioId, sha256: selection.studentAudio.sha256 } : undefined
  const address = binding && load ? knowledgeAddress(sessionId, { kind: 'audio', ...binding }, load) : ''
  const audio = useResource<'student-knowledge'>(address)
  const resume = selection ? readListeningResume(sessionId) : undefined
  const resumeIndex = selection && resume && resume.audioId === binding!.audioId && resume.sha256 === binding!.sha256 && resume.revision === (transcript?.revision ?? 0) ? resume.index : undefined
  function loadMaterial() {
    if (!selection) return
    const current = ++loadGen.current
    setLoad(value => value + 1); setError(''); setReady(false)
    void readTranscript(sessionId, binding!)
      .then(value => { if (alive.current && loadGen.current === current) { setTranscript(value); setReady(true) } })
      .catch(reason => { if (alive.current && loadGen.current === current) setError(reason instanceof Error ? reason.message : t('tutoringFailed')) })
  }
  useEffect(() => {
    if (selection && takeAudioAutoOpen(selection.rpcId)) loadMaterial()
  }, [selection?.rpcId])
  if (!selection) return null
  if (audio.value?.kind === 'audio' && ready) return <>
    {selection.studentAudio.lessonId && openKnowledgeLesson && <div className={css.actions}><Button size="sm" variant="ghost" onClick={() => openKnowledgeLesson(sessionId, selection.studentAudio.bookId, selection.studentAudio.lessonId!)}>{t('listeningBackLesson')}</Button></div>}
    <ListeningPractice synthesize={(request, signal) => synthesizeSpeech(sessionId, request, signal)} key={sessionId + selection.rpcId + (transcript?.revision ?? 0)} title={selection.studentLearning?.title} openReview={selection.studentAudio.lessonId && openKnowledgeLesson ? () => openKnowledgeLesson(sessionId, selection.studentAudio.bookId, selection.studentAudio.lessonId!) : undefined} checkReading={(answer, signal) => checkReading(sessionId, answer, signal)} storageKey={'study-listening:' + sessionId + ':' + selection.rpcId + ':' + binding!.sha256} confirmReceipt={id => confirmReceipt(sessionId, id)} src={`data:${audio.value.mediaType};base64,${audio.value.data}`} transcript={transcript} requestId={selection.rpcId} submit={(answer, requestId) => submit(sessionId, answer, requestId)} resumeIndex={resumeIndex} onRecordingChange={active => reportCompanionListening(sessionId, active)} onSubmitted={() => reportCompanionSignal(sessionId, 'encouraging')} onResume={index => { if (selection.studentAudio.lessonId) saveListeningResume({ sessionId, bookId: binding!.bookId, lessonId: selection.studentAudio.lessonId, ...(selection.studentAudio.indexSha256 ? { indexSha256: selection.studentAudio.indexSha256 } : {}), audioId: binding!.audioId, sha256: binding!.sha256, ...(selection.studentLearning?.title ? { title: selection.studentLearning.title } : {}), revision: transcript?.revision ?? 0, index, updatedAt: Date.now() }) }} t={t} />
  </>
  return <div className={css.actions}>
    <Button size="sm" variant="outline" disabled={!!load && !audio.failure && !error} onClick={() => loadMaterial()}>{t(load && !audio.failure && !error ? 'learningLoadingRecording' : 'learningLoadRecording')}</Button>
    {(audio.failure || error) && <span role="alert">{error || audio.failure?.message}</span>}
  </div>
}

/** Mount listening practice on messages carrying verified listening material. */
export function registerTutoringAudio(context: Context, synthesizeSpeech: SpeakEnglish): void {
  context.slots.inject('conversation.chat.user.before', () => context.slots.register({
    name: 'conversation.chat.user.before', registrant: 'student-tutoring-audio', priority: -10, locale: NS,
    select: ({ source }) => audioSource.safeParse(source).success ? {} : null,
    inject: () => ({
      synthesizeSpeech,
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
      openKnowledgeLesson: (sessionId: Props['sessionId'], bookId: string, lessonId: string) => {
        requestKnowledgeLesson(sessionId, bookId, lessonId)
        context.layout.selectPanel('student-knowledge' as MainPanelId)
      },
    }),
  }, TutoringAudio))
}
