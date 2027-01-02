import type { ProfileActions } from './learning-profile.tsx'
import type { KnowledgeGeneration } from '../knowledge/schema.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'
/** Interactive courses generated from the knowledge library, with no daily-plan state. */
import { z } from 'zod'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'
import type { LearningContent } from '../openmaic.ts'
import type { LearningProfileView } from '../profile/schema.ts'
import type { StudentJsonValue, StudentSessionId } from '../types.ts'
import type { OpenmaicPlaybackResult } from '../openmaic/playback.ts'
import type { Translate } from './locales.ts'
import { profileAddress } from './profile-resource.ts'
import type { StudyActions } from './knowledge/study-tools.tsx'
import { type KnowledgeSection, type KnowledgeSectionIntent, clearKnowledgeSectionIntent, readKnowledgeSectionIntent, subscribeKnowledgeIntent } from './knowledge-intent.ts'
import { sameSessionList, selectStudentSessions, useLibraryWorkspace } from './library-workspace.ts'
import css from './learning-content.module.css'
import { tutoringPrompt } from './prompts.ts'
import type { VocabularyActions } from './vocabulary-actions.ts'
import type { ChineseWordbookActions } from './chinese-wordbook-actions.ts'
import type { MathNotebookActions } from './math-notebook-actions.ts'
import type { PracticeActions } from './practice-runner.tsx'

/** Classroom playback and sidebar tutoring actions wired by the host slot. */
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

/** Localized copy keys for OpenMAIC course generation statuses. */
export const COURSE_STATUS_KEYS = { planned: 'courseDraft', unknown: 'openmaicUnknown', generating: 'openmaicGenerating', ready: 'openmaicReady', failed: 'openmaicFailed' } as const

/** Validation schema for official classroom quiz answer snapshots returned by the host. */
export const classroomAnswersSchema = z.object({ cached: z.boolean().optional(), answers: z.array(z.object({ id: z.string(), question: z.string(), answer: z.union([z.string(), z.array(z.string())]), grade: z.number().nullable(), feedback: z.string() })) })

/** Parsed classroom quiz answer entries shared by the workbench and course catalog views. */
export type ClassroomAnswers = z.infer<typeof classroomAnswersSchema>['answers']

/** Open a ready course in the classroom viewer or trigger generation/retry; returns true when opened. */
export async function openOrPrepareCourse(
  course: { id: string; status: string; retryable?: boolean | undefined },
  actions: Pick<Playback, 'openLesson' | 'prepareLesson' | 'notify'>,
  sessionId: StudentSessionId,
  t: Translate,
): Promise<boolean> {
  if (course.status !== 'ready') { await actions.prepareLesson(sessionId, course.id, course.status === 'failed' && course.retryable === true); return false }
  const opened = await actions.openLesson(sessionId, course.id)
  if (opened.status !== 'opened') throw new Error(t('classroomUnavailable'))
  actions.notify(t('menuPlaying'), true)
  return true
}

/** Interactive course catalog list with subject filtering, playback launch and answer inspection. */
export function LearningContentView({ sessionId, profile, onProgress, onOpened, data, available, working, t, openLesson, prepareLesson, readResult, draftTutoring, notify, showEvidence }: Playback & { sessionId: StudentSessionId; data: LearningContent | undefined; available: boolean; working: boolean; t: Translate; profile?: LearningProfileView['profile'] | undefined; onOpened?: () => void; onProgress?: (id: string, state: 'done' | 'clear') => Promise<void>; showEvidence?: (courseId: string) => void }) {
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
      const progress = profile?.courseProgress?.[lesson.id]
      return <article key={lesson.id}>
        <h3>{lesson.title}</h3>
        <p>{[t(COURSE_STATUS_KEYS[lesson.status]), lesson.subject ? t(lesson.subject) : '', lesson.audioTitles?.length ? t('wbCourseAudio').replace('{n}', String(lesson.audioTitles.length)) : ''].filter(Boolean).join(' · ')}</p>
        {ready && profile && onProgress && <div className={css.actions}>
          <small>{t(progress === 'done' ? 'wbCompleted' : progress === 'active' ? 'wbActive' : 'wbUnmarked')}</small>
          {progress !== 'done' && <Button size="sm" variant="outline" disabled={busy || !available} onClick={() => void run(() => onProgress(lesson.id, 'done'))}>{t('wbCourseDone')}</Button>}
          {progress === 'done' && <Button size="sm" variant="ghost" disabled={busy || !available} onClick={() => void run(() => onProgress(lesson.id, 'clear'))}>{t('wbClearProgress')}</Button>}
        </div>}
        {lesson.warning && <p role="status">{lesson.warning}</p>}
        {lesson.error && <p role="alert">{lesson.error}</p>}
        <div className={css.actions}><Button disabled={!available || busy || (lesson.status === 'failed' && lesson.retryable === false)} onClick={() => void run(async () => { if (await openOrPrepareCourse(lesson, { openLesson, prepareLesson, notify }, sessionId, t)) onOpened?.() })}>{t(ready ? progress === 'done' ? 'wbReplay' : profile && !progress ? 'wbStartCourse' : 'contentOpenCourse' : lesson.retryable && lesson.status === 'failed' ? 'contentRetryStep' : lesson.status === 'generating' ? 'openmaicQuery' : 'contentPrepare')}</Button>
        {ready && readResult && <Button variant="outline" disabled={busy} onClick={() => void run(async () => {
          const { answers, cached } = classroomAnswersSchema.parse(await readResult(sessionId, lesson.id))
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

const StudyTools=lazy(()=>import('./knowledge/study-tools.tsx').then(module=>({default:module.StudyTools})))

/** Browse textbooks, subject notebooks, extracurricular reading and textbook management in the knowledge library. */
export function KnowledgeHome({ t, useSessions, useResource, renderSlot, study }: { t: Translate; study?:StudyActions } & PropsRuntime<'main'> & PropsRenderSlots<'student.knowledge.textbooks' | 'student.knowledge.mistakes' | 'student.knowledge.reading'>) {
  const sessions = useSessions(selectStudentSessions, sameSessionList)
  const phase = useSessions(state => state.phase)
  const { session, workspaces, selectWorkspace } = useLibraryWorkspace(sessions)
  return <main className={`${css.root} study-surface`} data-learner-library aria-label={t('menuLibrary')}><div className={css.page}>
    <header><h1>{t('menuLibrary')}</h1>{workspaces.length > 1 && <select aria-label={t('menuWorkspace')} value={session?.cwd} onChange={event => selectWorkspace(event.target.value)}>{workspaces.map(item => <option key={item.cwd} value={item.cwd}>{item.cwd}</option>)}</select>}</header>
    {session
      ? <LibrarySections key={session.id} sessionId={session.id} study={study} t={t} useResource={useResource<'student-profile'>} renderSlot={renderSlot} />
      : phase === 'pending' ? <div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>
        : <p>{t('menuNoSession')}</p>}
  </div></main>
}

function LibrarySections({ sessionId, t, useResource, renderSlot, study }: { study?:StudyActions | undefined; sessionId: StudentSessionId; t: Translate; useResource: (address: string) => ResourceSnapshot<LearningProfileView> } & PropsRenderSlots<'student.knowledge.textbooks' | 'student.knowledge.mistakes' | 'student.knowledge.reading'>) {
  const [section, setSection] = useState<KnowledgeSection>(() => readKnowledgeSectionIntent()?.section ?? 'shelf')
  const [entry,setEntry]=useState<KnowledgeSectionIntent>()
  const [opened, setOpened] = useState<{ mistakes: boolean; reading: boolean }>(() => {
    const initial = readKnowledgeSectionIntent()?.section
    return { mistakes: initial === 'mistakes', reading: initial === 'reading' }
  })
  const selectSection = (next: KnowledgeSection, intent?:KnowledgeSectionIntent) => {
    setEntry(intent)
    setSection(next)
    if (next === 'mistakes' || next === 'reading') setOpened(prev => prev[next] ? prev : { ...prev, [next]: true })
  }
  useEffect(() => {
    const sync = () => {
      const intent = readKnowledgeSectionIntent()
      if (!intent) return
      if (intent.target && intent.target.sessionId!==sessionId) return
      selectSection(intent.section,intent)
      clearKnowledgeSectionIntent(intent)
    }
    sync()
    return subscribeKnowledgeIntent(sync)
  }, [])
  const view = useResource(profileAddress(sessionId, {}))
  const fields = view.value?.profile?.fields
  const summary = fields ? [fields.name, fields.grade].filter(Boolean).join(' · ') : ''
  return <>
    <div className={css.libraryNavigation} data-section={section}>
      <SegmentedControl id="knowledge-sections" className={css.libraryMenu} label={t('menuLibrary')} value={section} onChange={next=>selectSection(next)}
        options={[{ value: 'shelf', label: t('menuShelf') }, {value:'graph',label:t('menuGraph')}, {value:'bank',label:t('menuBank')}, { value: 'mistakes', label: t('menuMistakeShelf') }, { value: 'manage', label: t('menuManageBooks') }, { value: 'reading', label: t('menuReadingShelf') }]} />
      {summary && <p className={css.profile}>{summary}</p>}
    </div>
    <div hidden={section !== 'shelf' && section !== 'manage'} role="tabpanel" id={`knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}-panel`} aria-labelledby={`knowledge-sections-${section === 'manage' ? 'manage' : 'shelf'}`}>
      {renderSlot('student.knowledge.textbooks', { maintenance: section === 'manage', workspaceSessionId: sessionId })}
    </div>
    {study && (section==='graph'||section==='bank') && <div role="tabpanel" id={`knowledge-sections-${section}-panel`} aria-labelledby={`knowledge-sections-${section}`}>
      <Suspense fallback={<p role="status">{t('menuLoading')}</p>}>
        <StudyTools key={section+'/'+(entry?.sequence??0)} sessionId={sessionId} actions={study} section={section} zh={t('studyLocale')==='zh'} target={entry?.target}/>
      </Suspense>
    </div>}
    <div hidden={section !== 'mistakes'} role="tabpanel" id="knowledge-sections-mistakes-panel" aria-labelledby="knowledge-sections-mistakes">
      {opened.mistakes && renderSlot('student.knowledge.mistakes', { sessionId, active: section === 'mistakes', ...(entry?.section==='mistakes' && entry.target?.mistakeId && {openMistakeId:entry.target.mistakeId}), mistakeStates: view.value?.mistakeStates })}
    </div>
    <div hidden={section !== 'reading'} role="tabpanel" id="knowledge-sections-reading-panel" aria-labelledby="knowledge-sections-reading">
      {opened.reading && renderSlot('student.knowledge.reading', { sessionId, active: section === 'reading', learnerGrade: fields?.grade, chineseSummary: view.value?.cadence?.disciplines.chinese })}
    </div>
  </>
}

export { LearningSidebar } from './workbench.tsx'
