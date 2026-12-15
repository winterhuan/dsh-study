/** Mount text-backed Chinese recitation practice on native messages carrying confirmed segments. */
import type { Context } from '@deepseek-ai/cordis'
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { MainPanelId } from '@deepseek-ai/dsh-client-ui-layout/client'
import type {} from '@deepseek-ai/dsh-client-ui-layout/client'
import { z } from 'zod'
import { NS } from './locales.ts'
import { profileAddress } from './profile-resource.ts'
import type { SpeakText } from './english-speech.ts'
import { requestKnowledgeLesson } from './knowledge-intent.ts'
import { reportCompanionListening, reportCompanionSignal } from './companion/companion-bus.ts'
import { readRecitationResume, saveRecitationResume } from './recitation-resume.ts'
import type { CheckReading } from './reading-review.tsx'
import { RecitationPractice } from './recitation-practice.tsx'
import type { SubmitTutoringAnswer } from './tutoring-answer.tsx'
import css from './learning.module.css'

const recitationSourceSchema = z.object({
  rpcId: z.string(),
  studentRecitation: z.object({
    bookId: z.string(),
    lessonId: z.string(),
    indexSha256: z.string(),
    contentSha256: z.string(),
    title: z.string(),
    subject: z.enum(['chinese', 'english']).optional(),
    segments: z.array(z.object({ id: z.string(), text: z.string() })).min(1),
  }),
})

type Props = PropsRuntime<'conversation.chat.user.before'> & PropsLocale<typeof NS> & {
  synthesizeSpeech: SpeakText
  checkReading(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], ...args: Parameters<CheckReading>): ReturnType<CheckReading>
  submit(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], ...args: Parameters<SubmitTutoringAnswer>): Promise<void>
  openKnowledgeLesson?(sessionId: PropsRuntime<'conversation.chat.user.before'>['sessionId'], bookId: string, lessonId: string): void
}

function TutoringRecitation({ source, sessionId, useSessions, useResource, t, synthesizeSpeech, checkReading, submit, openKnowledgeLesson }: Props) {
  const workspace = useSessions(state => state.byId[sessionId]?.cwd)
  const parsed = recitationSourceSchema.safeParse(source).data
  const profile = useResource<'student-profile'>(parsed ? profileAddress(sessionId, {}, 0) : '')
  if (!parsed) return null
  const { studentRecitation } = parsed
  const savedResume = readRecitationResume(sessionId, workspace)
  const matchingResume = savedResume && savedResume.bookId === studentRecitation.bookId && savedResume.lessonId === studentRecitation.lessonId && savedResume.contentSha256 === studentRecitation.contentSha256 ? savedResume : undefined
  return <>
    {openKnowledgeLesson && <div className={css.actions}><Button size="sm" variant="ghost" onClick={() => openKnowledgeLesson(sessionId, studentRecitation.bookId, studentRecitation.lessonId)}>{t('listeningBackLesson')}</Button></div>}
    <RecitationPractice
      key={sessionId + ':' + parsed.rpcId + ':' + studentRecitation.contentSha256}
      title={studentRecitation.title}
      subject={studentRecitation.subject}
      segments={studentRecitation.segments}
      requestId={parsed.rpcId}
      contentSha256={studentRecitation.contentSha256}
      learnerGrade={profile.value?.profile?.fields?.grade}
      resumeIndex={matchingResume?.index}
      resumeCompleted={matchingResume?.completed}
      resumeMaskMode={matchingResume?.maskMode}
      onResume={state => saveRecitationResume({
        sessionId,
        workspace,
        completed: state.completed,
        bookId: studentRecitation.bookId,
        lessonId: studentRecitation.lessonId,
        indexSha256: studentRecitation.indexSha256,
        contentSha256: studentRecitation.contentSha256,
        title: studentRecitation.title,
        index: state.index,
        maskMode: state.maskMode,
        total: state.total,
        completedCount: state.completedCount,
        updatedAt: Date.now(),
      })}
      synthesize={(request, signal) => synthesizeSpeech(sessionId, request, signal)}
      checkReading={(answer, signal) => checkReading(sessionId, answer, signal)}
      submit={(answer, requestId) => submit(sessionId, answer, requestId)}
      sessionId={sessionId} onRecordingChange={active => reportCompanionListening(sessionId, active)}
      onSubmitted={() => reportCompanionSignal(sessionId, 'encouraging')}
      t={t}
    />
  </>
}

/** Register the Chinese text-backed recitation card on user messages with verified segments. */
export function registerTutoringRecitation(context: Context, synthesizeSpeech: SpeakText): void {
  context.slots.inject('conversation.chat.user.before', () => context.slots.register({
    name: 'conversation.chat.user.before',
    registrant: 'student-tutoring-recitation',
    priority: -11,
    locale: NS,
    select: ({ source }) => recitationSourceSchema.safeParse(source).success ? {} : null,
    inject: () => ({
      synthesizeSpeech,
      checkReading: async (sessionId: Props['sessionId'], answer: Parameters<CheckReading>[0], signal: AbortSignal) => {
        const result = await context.remote.student.checkReading(sessionId, answer, signal)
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
  }, TutoringRecitation))
}
