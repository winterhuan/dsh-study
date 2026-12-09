import { RecentLearning, type RecentActions } from './recent-learning.tsx'
import { LearningPanel } from './learning-panel.tsx'
import type { TutoringSelection } from '../tutoring/schema.ts'
/** Interactive courses generated from the knowledge library, with no daily-plan state. */
import { z } from 'zod'
import { useRef, useState } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives'
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { TermSettings } from '../files/schema.ts'
import type { LearningContent } from '../openmaic.ts'
import type { StudentJsonValue, StudentSessionId } from '../types.ts'
import type { OpenmaicPlaybackResult } from '../openmaic/playback.ts'
import type { Translate } from './locales.ts'
import { type UseStudentResource } from './workspace.ts'
import { studentResourceAddress } from './resource.ts'
import { useLibraryWorkspace } from './knowledge/library.tsx'
import css from './learning-content.module.css'
import { tutoringPrompt } from './prompts.ts'

type Playback = {
  recentActions?: RecentActions
  startTutoring?: (sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>
  openLesson: (sessionId: StudentSessionId, id: string) => Promise<OpenmaicPlaybackResult>
  prepareLesson: (sessionId: StudentSessionId, id: string, retry?: boolean) => Promise<void>
  readResult?: (sessionId: StudentSessionId, id: string) => Promise<StudentJsonValue>
  openKnowledge: () => void
  draftTutoring: (sessionId: StudentSessionId, prompt: string) => void
}
const statusKeys = { planned: 'courseDraft', unknown: 'openmaicUnknown', generating: 'openmaicGenerating', ready: 'openmaicReady', failed: 'openmaicFailed' } as const
function contentValue(value: StudentJsonValue | undefined): value is StudentJsonValue & LearningContent {
  return !!value && typeof value === 'object' && 'catalog' in value && 'learnerId' in value && 'termId' in value
}

/** Display saved interactive courses through the existing authorized resource stream. */
export function LearningSidebar({ sessionId, visible, running, pending, useResource, ...props }: { t: Translate } & Playback & PropsRuntime<'student.desk'>) {
  const view = useResource<'student'>(visible ? studentResourceAddress(sessionId, { kind: 'learning-content' }) : '')
  const data = contentValue(view.value?.data) ? view.value.data : undefined
  const available = view.status === 'live' && !!data && !data.catalog.error
  return <section className={css.sidebar} aria-label={props.t('contentTitle')}>
    {props.startTutoring && <LearningPanel key={sessionId} {...{ sessionId, visible, useResource }} startTutoring={props.startTutoring} openKnowledge={props.openKnowledge} t={props.t} />}
    {props.recentActions && <RecentLearning key={sessionId} sessionId={sessionId} active={visible} actions={props.recentActions} t={props.t} />}
    <LearningContentView key={JSON.stringify([sessionId, data?.learnerId, data?.termId])} {...props} {...{ sessionId, data, available }} working={running || pending} />
    {view.status === 'failed' && <p role="alert">{props.t(view.failure?.code === 'student/invalid-records' ? 'contentInvalid' : 'menuUnavailable')}</p>}
    {!data && view.status === 'live' && <p role="alert">{props.t(view.value?.status === 'missing' ? 'setupFirst' : 'contentInvalid')}</p>}
    {!data && view.status !== 'live' && view.status !== 'failed' && !running && !pending && <div className={css.loading} aria-busy="true" aria-label={props.t('menuLoading')}><span /></div>}
    {data?.catalog.error && <p role="alert">{data.catalog.error}</p>}
  </section>
}

function LearningContentView({ sessionId, data, available, working, t, openLesson, prepareLesson, readResult, openKnowledge, draftTutoring }: Playback & { sessionId: StudentSessionId; data: LearningContent | undefined; available: boolean; working: boolean; t: Translate }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('')
  const lock = useRef(false)
  const [results, setResults] = useState<Record<string, ClassroomAnswers>>({})
  const lessons = data?.catalog.lessons.filter(lesson => lesson.learnerId === data.learnerId && lesson.termId === data.termId) ?? []
  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError(''); setMessage('')
    try { await action() }
    catch (reason) { setError(reason instanceof Error ? reason.message : t('menuUnavailable')) }
    finally { lock.current = false; setBusy(false) }
  }
  return <div className={css.menu}>
    <header><h2>{t('contentTitle')}</h2><Button size="sm" onClick={openKnowledge}>{t('contentChoose')}</Button></header>
    {working && <p role="status">{t('contentPreparing')}</p>}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!lessons.length && data && !working && <p>{t('contentEmpty')}</p>}
    {!!lessons.length && <section><h3>{t('contentCourses')}</h3><div className={css.catalog}>{lessons.map(lesson => {
      const ready = lesson.status === 'ready'
      return <article key={lesson.id}>
        <h3>{lesson.title}</h3>
        <p>{t(statusKeys[lesson.status])}</p>
        {lesson.warning && <p role="status">{lesson.warning}</p>}
        {lesson.error && <p role="alert">{lesson.error}</p>}
        <div className={css.actions}><Button disabled={!available || busy || (lesson.status === 'failed' && lesson.retryable === false)} onClick={() => void run(async () => {
          if (!ready) { await prepareLesson(sessionId, lesson.id, lesson.status === 'failed' && lesson.retryable === true); return }
          const opened = await openLesson(sessionId, lesson.id)
          if (opened.status !== 'opened') throw new Error(t('classroomUnavailable'))
          setMessage(t('menuPlaying'))
        })}>{t(ready ? 'contentOpenCourse' : lesson.retryable && lesson.status === 'failed' ? 'contentRetryStep' : lesson.status === 'generating' ? 'openmaicQuery' : 'contentPrepare')}</Button>
        {ready && readResult && <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
          const value = await readResult(sessionId, lesson.id)
          const { answers, cached } = answersSchema.parse(value)
          setResults(previous => ({ ...previous, [lesson.id]: answers }))
          if (cached) setMessage(t('contentCached'))
        })}>{t('contentAnswers')}</Button>}
        <Button variant="outline" disabled={!available || busy} onClick={() => draftTutoring(sessionId, tutoringPrompt(t, lesson))}>{t('tutorCourseAction')}</Button></div>
        {results[lesson.id]?.length === 0 && <p>{t('contentNoResults')}</p>}
        {results[lesson.id]?.map(answer => <div key={answer.id}><p>{answer.question}</p><p>{t('contentAnswer')}: {Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer}</p><p>{t('contentScore')}: {answer.grade ?? t('contentPending')}{answer.feedback && ' · ' + answer.feedback}</p><Button variant="outline" size="sm" disabled={!available || busy} onClick={() => draftTutoring(sessionId, tutoringPrompt(t, lesson, answer))}>{t('tutorQuestionAction')}</Button></div>)}
      </article>
    })}</div></section>}
  </div>
}

const answersSchema = z.object({ cached: z.boolean().optional(), answers: z.array(z.object({ id: z.string(), question: z.string(), answer: z.union([z.string(), z.array(z.string())]), grade: z.number().nullable(), feedback: z.string() })) })
type ClassroomAnswers = z.infer<typeof answersSchema>['answers']

/** Browse textbooks, subject notebooks and textbook management in the knowledge library. */
export function KnowledgeHome({ t, useSessions, useResource, renderSlot }: { t: Translate } & PropsRuntime<'main'> & PropsRenderSlots<'student.knowledge.textbooks' | 'student.knowledge.mistakes'>) {
  const sessions = useSessions(state => state.ids.map(id => state.byId[id]!).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && (!item.projectionValues?.agentPreset || item.projectionValues.agentPreset === 'student')), (a, b) => a.length === b.length && a.every((item, i) => item === b[i]))
  const phase = useSessions(state => state.phase)
  const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions)
  return <main className={css.root} data-learner-library aria-label={t('menuLibrary')}><div className={css.page}>
    <header><h1>{t('menuLibrary')}</h1>{workspaces.length > 1 && <select aria-label={t('menuWorkspace')} value={session?.cwd} onChange={event => selectWorkspace(event.target.value)}>{workspaces.map(item => <option key={item.cwd} value={item.cwd}>{item.cwd}</option>)}</select>}</header>
    {session
      ? <LibrarySections key={session.id} sessionId={session.id} t={t} useResource={useResource<'student'>} renderSlot={renderSlot} />
      : phase === 'pending' ? <div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>
        : <p>{t('menuNoSession')}</p>}
  </div></main>
}

function LibrarySections({ sessionId, t, useResource, renderSlot }: { sessionId: StudentSessionId; t: Translate; useResource: UseStudentResource } & PropsRenderSlots<'student.knowledge.textbooks' | 'student.knowledge.mistakes'>) {
  const [section, setSection] = useState<'shelf' | 'mistakes' | 'manage'>('shelf')
  const [mistakesOpened, setMistakesOpened] = useState(false)
  const view = useResource(studentResourceAddress(sessionId, { kind: 'settings' }))
  const data = view.value?.data
  const profile = settingsValue(data) ? data.profile : undefined
  const grade = profile && (profile.grade === 2 ? t('gradeTwo') : profile.grade === 1 ? t('gradeOne') : t('menuGrade').replace('{n}', String(profile.grade)))
  return <>
    {profile && grade && <p className={css.profile}>{[profile.region, t(profile.schoolSystem), t('menuVolume').replace('{grade}', grade).replace('{term}', t(profile.term))].join(' · ')}</p>}
    <div className={css.libraryNavigation}><SegmentedControl id="knowledge-sections" className={css.libraryMenu} label={t('menuLibrary')} value={section} onChange={next => { setSection(next); if (next === 'mistakes') setMistakesOpened(true) }}
      options={[{ value: 'shelf', label: t('menuShelf') }, { value: 'mistakes', label: t('menuMistakeShelf') }, { value: 'manage', label: t('menuManageBooks') }]} />
      {section !== 'manage' && <Button size="sm" onClick={() => setSection('manage')}>{t('menuManageBooks')}</Button>}
    </div>
    <div hidden={section === 'mistakes'} role="tabpanel" id={`knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}-panel`} aria-labelledby={`knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}`}>
      {renderSlot('student.knowledge.textbooks', { maintenance: section === 'manage', workspaceSessionId: sessionId })}
    </div>
    <div hidden={section !== 'mistakes'} role="tabpanel" id="knowledge-sections-mistakes-panel" aria-labelledby="knowledge-sections-mistakes">
      {mistakesOpened && renderSlot('student.knowledge.mistakes', { sessionId, active: section === 'mistakes' })}
    </div>
  </>
}

function settingsValue(value: StudentJsonValue | undefined): value is StudentJsonValue & TermSettings {
  return !!value && typeof value === 'object' && 'profile' in value && 'termId' in value
}
