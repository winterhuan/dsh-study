import type { ProfileActions } from './learning-profile.tsx'
import type { KnowledgeGeneration } from '../knowledge/schema.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'
/** Interactive courses generated from the knowledge library, with no daily-plan state. */
import { z } from 'zod'
import { useEffect, useRef, useState } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'
import type { LearningContent } from '../openmaic.ts'
import type { LearningProfileView } from '../profile/schema.ts'
import type { StudentJsonValue, StudentSessionId } from '../types.ts'
import type { OpenmaicPlaybackResult } from '../openmaic/playback.ts'
import type { Translate } from './locales.ts'
import { profileAddress } from './profile-resource.ts'
import { clearKnowledgeSectionIntent, readKnowledgeSectionIntent, subscribeKnowledgeIntent } from './knowledge-intent.ts'
import { useLibraryWorkspace } from './library-workspace.ts'
import css from './learning-content.module.css'
import { tutoringPrompt } from './prompts.ts'
import type { VocabularyActions } from './vocabulary-actions.ts'
import type { ChineseWordbookActions } from './chinese-wordbook-actions.ts'
import type { MathNotebookActions } from './math-notebook-actions.ts'
import type { PracticeActions } from './practice-runner.tsx'

export type Playback = {
  profileActions: ProfileActions
  submitCourse: (sessionId: StudentSessionId, selection: KnowledgeGeneration, requestId: string) => Promise<void>
  notify: (message: string, success: boolean) => void
  startTutoring?: (sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>
  practice?: PracticeActions
  openLesson: (sessionId: StudentSessionId, id: string) => Promise<OpenmaicPlaybackResult>
  prepareLesson: (sessionId: StudentSessionId, id: string, retry?: boolean) => Promise<void>
  readResult?: (sessionId: StudentSessionId, id: string) => Promise<StudentJsonValue>
  openKnowledge: () => void
  openKnowledgeLesson?: (sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string) => void
  vocabulary?: VocabularyActions
  chineseWordbook?: ChineseWordbookActions
  mathNotebook?: MathNotebookActions
  draftTutoring: (sessionId: StudentSessionId, prompt: string) => void
}
const statusKeys = { planned: 'courseDraft', unknown: 'openmaicUnknown', generating: 'openmaicGenerating', ready: 'openmaicReady', failed: 'openmaicFailed' } as const
export function LearningContentView({ sessionId, data, available, working, t, openLesson, prepareLesson, readResult, draftTutoring, notify, showEvidence }: Playback & { sessionId: StudentSessionId; data: LearningContent | undefined; available: boolean; working: boolean; t: Translate; showEvidence?: (courseId: string) => void }) {
  const [busy, setBusy] = useState(false), [message, setMessage] = useState(''), [error, setError] = useState('')
  const [subject, setSubject] = useState<'all' | 'chinese' | 'math' | 'english'>('all')
  const lock = useRef(false)
  const [results, setResults] = useState<Record<string, ClassroomAnswers>>({})
  const lessons = data?.catalog.lessons.filter(lesson => lesson.learnerId === data.learnerId && lesson.termId === data.termId) ?? []
  const subjects = [...new Set(lessons.flatMap(lesson => lesson.subject ? [lesson.subject] : []))]
  const visible = lessons.filter(lesson => subject === 'all' || lesson.subject === subject)
  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError(''); setMessage('')
    try { await action() }
    catch (reason) { setError(reason instanceof Error ? reason.message : t('menuUnavailable')) }
    finally { lock.current = false; setBusy(false) }
  }
  return <div className={css.menu}>

    {working && <p role="status">{t('contentPreparing')}</p>}
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!lessons.length && data && !working && <p>{t('contentEmpty')}</p>}
    {!!lessons.length && <section><h3>{t('contentCourses')}</h3>{subjects.length > 1 && <div className={css.actions} role="group" aria-label={t('wbFilters')}>{(['all', 'chinese', 'math', 'english'] as const).filter(value => value === 'all' || subjects.includes(value)).map(value => <Button key={value} size="sm" variant={subject === value ? 'primary' : 'outline'} aria-pressed={subject === value} onClick={() => setSubject(value)}>{t(value === 'all' ? 'wbAll' : value)}</Button>)}</div>}<div className={css.catalog}>{visible.map(lesson => {
      const ready = lesson.status === 'ready'
      return <article key={lesson.id}>
        <h3>{lesson.title}</h3>
        <p>{[t(statusKeys[lesson.status]), lesson.subject ? t(lesson.subject) : '', lesson.audioTitles?.length ? t('wbCourseAudio').replace('{n}', String(lesson.audioTitles.length)) : ''].filter(Boolean).join(' · ')}</p>
        {lesson.warning && <p role="status">{lesson.warning}</p>}
        {lesson.error && <p role="alert">{lesson.error}</p>}
        <div className={css.actions}><Button disabled={!available || busy || (lesson.status === 'failed' && lesson.retryable === false)} onClick={() => void run(async () => {
          if (!ready) { await prepareLesson(sessionId, lesson.id, lesson.status === 'failed' && lesson.retryable === true); return }
          const opened = await openLesson(sessionId, lesson.id)
          if (opened.status !== 'opened') throw new Error(t('classroomUnavailable'))
          notify(t('menuPlaying'), true)
        })}>{t(ready ? 'contentOpenCourse' : lesson.retryable && lesson.status === 'failed' ? 'contentRetryStep' : lesson.status === 'generating' ? 'openmaicQuery' : 'contentPrepare')}</Button>
        {ready && readResult && <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
          const value = await readResult(sessionId, lesson.id)
          const { answers, cached } = answersSchema.parse(value)
          setResults(previous => ({ ...previous, [lesson.id]: answers }))
          if (cached) setMessage(t('contentCached'))
        })}>{t('contentAnswers')}</Button>}
        <Button variant="outline" disabled={!available || busy} onClick={() => draftTutoring(sessionId, tutoringPrompt(t, lesson))}>{t('tutorCourseAction')}</Button></div>
        {results[lesson.id] && showEvidence && <Button variant="ghost" size="sm" onClick={() => showEvidence(lesson.id)}>{t('wbEvidence')}</Button>}
        {results[lesson.id]?.length === 0 && <p>{t('contentNoResults')}</p>}
        {results[lesson.id]?.map(answer => <div key={answer.id}><p>{answer.question}</p><p>{t('contentAnswer')}: {Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer}</p><p>{t('contentScore')}: {answer.grade ?? t('contentPending')}{answer.feedback && ' · ' + answer.feedback}</p><Button variant="outline" size="sm" disabled={!available || busy} onClick={() => draftTutoring(sessionId, tutoringPrompt(t, lesson, answer))}>{t('tutorQuestionAction')}</Button></div>)}
      </article>
    })}</div></section>}
    {!!lessons.length && !visible.length && <p>{t('contentEmpty')}</p>}
  </div>
}

const answersSchema = z.object({ cached: z.boolean().optional(), answers: z.array(z.object({ id: z.string(), question: z.string(), answer: z.union([z.string(), z.array(z.string())]), grade: z.number().nullable(), feedback: z.string() })) })
type ClassroomAnswers = z.infer<typeof answersSchema>['answers']

/** Browse textbooks, subject notebooks, extracurricular reading and textbook management in the knowledge library. */
export function KnowledgeHome({ t, useSessions, useResource, renderSlot }: { t: Translate } & PropsRuntime<'main'> & PropsRenderSlots<'student.knowledge.textbooks' | 'student.knowledge.mistakes' | 'student.knowledge.reading'>) {
  const sessions = useSessions(state => state.ids.map(id => state.byId[id]!).filter(item => item.cwd && !item.parentId && item.origin !== 'subagent' && (!item.projectionValues?.agentPreset || item.projectionValues.agentPreset === 'student')), (a, b) => a.length === b.length && a.every((item, i) => item === b[i]))
  const phase = useSessions(state => state.phase)
  const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions)
  return <main className={css.root} data-learner-library aria-label={t('menuLibrary')}><div className={css.page}>
    <header><h1>{t('menuLibrary')}</h1>{workspaces.length > 1 && <select aria-label={t('menuWorkspace')} value={session?.cwd} onChange={event => selectWorkspace(event.target.value)}>{workspaces.map(item => <option key={item.cwd} value={item.cwd}>{item.cwd}</option>)}</select>}</header>
    {session
      ? <LibrarySections key={session.id} sessionId={session.id} t={t} useResource={useResource<'student-profile'>} renderSlot={renderSlot} />
      : phase === 'pending' ? <div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>
        : <p>{t('menuNoSession')}</p>}
  </div></main>
}

function LibrarySections({ sessionId, t, useResource, renderSlot }: { sessionId: StudentSessionId; t: Translate; useResource: (address: string) => ResourceSnapshot<LearningProfileView> } & PropsRenderSlots<'student.knowledge.textbooks' | 'student.knowledge.mistakes' | 'student.knowledge.reading'>) {
  const [section, setSection] = useState<'shelf' | 'mistakes' | 'manage' | 'reading'>(() => readKnowledgeSectionIntent()?.section ?? 'shelf')
  const [mistakesOpened, setMistakesOpened] = useState(() => readKnowledgeSectionIntent()?.section === 'mistakes')
  const [readingOpened, setReadingOpened] = useState(() => readKnowledgeSectionIntent()?.section === 'reading')
  useEffect(() => {
    const sync = () => {
      const intent = readKnowledgeSectionIntent()
      if (!intent) return
      setSection(intent.section)
      if (intent.section === 'mistakes') setMistakesOpened(true)
      if (intent.section === 'reading') setReadingOpened(true)
      clearKnowledgeSectionIntent(intent)
    }
    sync()
    return subscribeKnowledgeIntent(sync)
  }, [])
  const view = useResource(profileAddress(sessionId, {}))
  const fields = view.value?.profile?.fields
  const summary = fields ? [fields.name, fields.grade].filter(Boolean).join(' · ') : ''
  return <>
    <div className={css.libraryNavigation}>
      <SegmentedControl id="knowledge-sections" className={css.libraryMenu} label={t('menuLibrary')} value={section} onChange={next => {
        setSection(next)
        if (next === 'mistakes') setMistakesOpened(true)
        if (next === 'reading') setReadingOpened(true)
      }}
        options={[{ value: 'shelf', label: t('menuShelf') }, { value: 'mistakes', label: t('menuMistakeShelf') }, { value: 'manage', label: t('menuManageBooks') }, { value: 'reading', label: t('menuReadingShelf') }]} />
      {summary && <p className={css.profile}>{summary}</p>}
    </div>
    <div hidden={section !== 'shelf' && section !== 'manage'} role="tabpanel" id={`knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}-panel`} aria-labelledby={`knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}`}>
      {renderSlot('student.knowledge.textbooks', { maintenance: section === 'manage', workspaceSessionId: sessionId })}
    </div>
    <div hidden={section !== 'mistakes'} role="tabpanel" id="knowledge-sections-mistakes-panel" aria-labelledby="knowledge-sections-mistakes">
      {mistakesOpened && renderSlot('student.knowledge.mistakes', { sessionId, active: section === 'mistakes', mistakeStates: view.value?.mistakeStates })}
    </div>
    <div hidden={section !== 'reading'} role="tabpanel" id="knowledge-sections-reading-panel" aria-labelledby="knowledge-sections-reading">
      {readingOpened && renderSlot('student.knowledge.reading', { sessionId, active: section === 'reading', learnerGrade: fields?.grade, chineseSummary: view.value?.cadence?.disciplines.chinese })}
    </div>
  </>
}

export { LearningSidebar } from './workbench.tsx'
