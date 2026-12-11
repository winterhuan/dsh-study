/** One right sidebar composes course continuation, evidence-backed practice and material selection. */
import { useEffect, useRef, useState } from 'react'
import { Button, IconLayersOutlineRegular, IconPlayOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { StudentJsonValue } from '../types.ts'
import type { LearningContent } from '../openmaic.ts'
import type { LearningTopic } from '../profile/schema.ts'
import { recommendedTopic } from '../profile/derive.ts'
import { studentResourceAddress } from './resource.ts'
import { profileAddress } from './profile-resource.ts'
import { LearningContentView, type Playback } from './learning-content.tsx'
import { LearningPanel } from './learning-panel.tsx'
import { LearningRewards, RewardEntry } from './learning-rewards.tsx'
import { LearningProfile, statusLabel } from './learning-profile.tsx'
import { VocabularyPanel } from './vocabulary-panel.tsx'
import { readListeningResume } from './listening-resume.ts'
import { clearWorkbenchRouteIntent, readWorkbenchRouteIntent, subscribeWorkbenchRouteIntent } from './workbench-intent.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

function contentValue(value: StudentJsonValue | undefined): value is StudentJsonValue & LearningContent {
  return !!value && typeof value === 'object' && 'catalog' in value && 'learnerId' in value && 'termId' in value
}
type Props = { t: Translate; openExams?: () => void; openExamAttempt?(sessionId: import('../types.ts').StudentSessionId, attemptId: string): void; rewardCommand(sessionId: import('../types.ts').StudentSessionId, command: import('../rewards/schema.ts').RewardCommand): Promise<import('../rewards/schema.ts').RewardResult> } & Playback & PropsRuntime<'student.desk'>
type Route = 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words'
const statuses = { planned: 'courseDraft', unknown: 'openmaicUnknown', generating: 'openmaicGenerating', ready: 'openmaicReady', failed: 'openmaicFailed' } as const
/** Session identity resets local navigation and drafts before another learner is rendered. */
export function LearningSidebar(props: Props) { return <Workbench key={props.sessionId} {...props} /> }
function Workbench(props: Props) {
  const { sessionId, visible, useResource, t } = props
  const [route, setRoute] = useState<Route>('home'), [history, setHistory] = useState<Route[]>([])
  const [rewardEntry, setRewardEntry] = useState(0)
  const [rewardOpened, setRewardOpened] = useState(false), [rewardPage, setRewardPage] = useState(0), [evidenceId, setEvidenceId] = useState('')
  const [libraryOpened, setLibraryOpened] = useState(false), [profileOpened, setProfileOpened] = useState(false), [wordsOpened, setWordsOpened] = useState(false)
  const [courseId, setCourseId] = useState(''), [evidenceCourseId, setEvidenceCourseId] = useState(''), [topicId, setTopicId] = useState(''), [page, setPage] = useState(0), [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), lock = useRef(false), request = useRef<{ key: string; id: string } | undefined>(undefined)
  const courseResource = useResource<'student'>(visible ? studentResourceAddress(sessionId, { kind: 'learning-content' }) : '')
  const raw = courseResource.value?.data
  const data: LearningContent | undefined = contentValue(raw) ? raw : undefined
  const profileResource = useResource<'student-profile'>(visible ? profileAddress(sessionId, route === 'profile' ? { weekly: true, offset: page * 30, ...(evidenceId ? { evidenceId } : {}), ...(topicId ? { topicId } : {}), ...(evidenceCourseId ? { courseId: evidenceCourseId } : {}) } : { rewardOffset: rewardPage * 20 }, refresh) : '')
  const profile = profileResource.value
  const available = courseResource.status === 'live' && !!data && !data.catalog.error
  const profileAvailable = profileResource.status === 'live' && !!profile
  const lessons = data?.catalog.lessons.filter(row => row.learnerId === data.learnerId && row.termId === data.termId) ?? []
  const course = lessons.find(row => row.id === profile?.profile.lastCourseId) ?? lessons.find(row => row.status === 'ready') ?? lessons[0]
  const topic = profile && recommendedTopic(profile.topics)
  const resumeListening = readListeningResume(sessionId)
  const working = props.running || props.pending
  function navigate(next: Route) {
    setError('')
    if (next === 'home') setHistory([])
    else if (next !== route) setHistory(previous => [...previous, route])
    if (next === 'rewards') setRewardOpened(true)
    if (next === 'library') setLibraryOpened(true)
    if (next === 'profile') setProfileOpened(true)
    if (next === 'words') setWordsOpened(true)
    setRoute(next)
  }
  useEffect(() => {
    const sync = () => {
      const intent = readWorkbenchRouteIntent()
      if (!intent) return
      clearWorkbenchRouteIntent(intent)
      if (intent.route === 'profile') { setEvidenceId(''); setTopicId(''); setEvidenceCourseId(''); setPage(0) }
      if (intent.route === 'rewards') setRewardEntry(value => value + 1)
      navigate(intent.route)
    }
    sync()
    return subscribeWorkbenchRouteIntent(sync)
  }, [])
  function back() {
    setError('')
    if (route === 'profile' && (topicId || evidenceCourseId || evidenceId)) {
      setTopicId(''); setEvidenceCourseId(''); setEvidenceId(''); setPage(0)
      return
    }
    setRoute(history.at(-1) ?? 'home')
    setHistory(previous => previous.slice(0, -1))
  }
  function showCourse(id: string) {
    if (lessons.some(row => row.id === id)) { setCourseId(id); navigate('courses'); return }
    // Older classroom evidence remains usable beyond the recent-course card limit.
    void run(async () => {
      const opened = await props.openLesson(sessionId, id)
      if (opened.status !== 'opened') throw new Error(t('classroomUnavailable'))
      props.notify(t('menuPlaying'), true); setRefresh(value => value + 1)
    })
  }
  async function run(action: () => Promise<void>) {
    if (lock.current) return
    lock.current = true; setBusy(true); setError('')
    try { await action() } catch (reason) { setError(reason instanceof Error ? reason.message : t('menuUnavailable')) }
    finally { lock.current = false; setBusy(false) }
  }
  async function practice(selected: LearningTopic) {
    if (!selected.selection || !props.startTutoring) throw new Error(t('wbSourceChanged'))
    const selection = selected.selection.kind === 'passage' ? { ...selected.selection, practice: { ...(selected.conceptId ? { conceptId: selected.conceptId } : {}) } } : selected.selection
    const key = JSON.stringify(selection)
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    await props.startTutoring(sessionId, selection, request.current.id)
    request.current = undefined; props.notify(t('wbSent'), true)
  }
  return <section className={css.sidebar} aria-label={t('wbTitle')}>
    {route !== 'home' && <header className={css.header}><Button size="sm" variant="ghost" onClick={() => navigate('home')}>{t('wbHome')}</Button>{route !== 'library' && route !== 'rewards' && <Button size="sm" variant="ghost" onClick={back}>{t('wbBack')}</Button>}</header>}
    {error && <p className={css.notice} role="alert">{error}</p>}
    {route === 'home' && <div className={css.stack}>
      <div className={css.between}><div><h2>{profile?.profile.fields.name || t('wbLearner')}</h2><small>{profile?.profile.fields.grade}</small></div><Button size="sm" variant="ghost" onClick={() => { setEvidenceId(''); setTopicId(''); setEvidenceCourseId(''); setPage(0); navigate('profile') }}>{t('wbProfile')}</Button></div>
      {profile && <RewardEntry data={profile.rewards} open={() => { setRewardEntry(value => value + 1); navigate('rewards') }} t={t} />}
      <section className={css.section}><header className={css.between}><h3>{t('wbContinue')}</h3><Button size="sm" variant="ghost" onClick={() => { setCourseId(''); navigate('courses') }}>{t('wbCourses')} · {lessons.length}</Button></header>
        {course ? <article className={css.continueCard}><div className={css.between}><small>{t('contentCourses')}{course.subject ? ' · ' + t(course.subject) : ''}</small><span className={css.badge}>{t(statuses[course.status])}</span></div><h2>{course.title}</h2>
          {course.audioTitles?.length ? <small>{t('wbCourseAudio').replace('{n}', String(course.audioTitles.length))}</small> : null}
          {course.error && <p role="alert">{course.error}</p>}{course.warning && <p role="status">{course.warning}</p>}
          <Button disabled={!available || busy || course.status === 'failed' && course.retryable === false} onClick={() => void run(async () => {
            if (course.status !== 'ready') { await props.prepareLesson(sessionId, course.id, course.status === 'failed' && course.retryable === true); return }
            const opened = await props.openLesson(sessionId, course.id)
            if (opened.status !== 'opened') throw new Error(t('classroomUnavailable'))
            props.notify(t('menuPlaying'), true); setRefresh(value => value + 1)
          })}><IconPlayOutlineRegular />{t(course.status === 'ready' ? 'wbResume' : course.status === 'generating' ? 'openmaicQuery' : course.status === 'failed' && course.retryable ? 'contentRetryStep' : 'contentPrepare')}</Button>
        </article> : data && <p className={css.notice}>{t('wbNoCourse')}</p>}
        {!data && courseResource.status !== 'failed' && courseResource.status !== 'live' && <div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>}
      </section>
      <section className={css.section}><header className={css.between}><h3>{t('wbTarget')}</h3><small>{t('wbFromProfile')}</small></header>
        {topic ? <article className={css.card}>{topic.lessonTitle !== topic.title && <small>{topic.lessonTitle}</small>}<h2>{topic.title}</h2><span className={css.badge}>{statusLabel(topic.status, t)}</span><p>{t(topic.status === 'weak' ? 'wbReasonWeak' : topic.status === 'assisted' ? 'wbReasonAssisted' : topic.status === 'review' ? 'wbReasonReview' : 'wbReasonUncertain')}</p>
          <div className={css.between}><Button variant="outline" disabled={!profileAvailable || busy || working} onClick={() => void run(() => practice(topic))}>{t('wbPractice')}</Button><Button size="sm" variant="ghost" onClick={() => { setEvidenceId(''); setTopicId(topic.id); setEvidenceCourseId(''); setPage(0); navigate('profile') }}>{t('wbEvidence')} · {topic.evidenceCount}</Button></div>
        </article> : profile && <p className={css.notice}>{t('wbNoRecommendation')}</p>}
      </section>
      <section className={css.section}><h3>{t('wbSelf')}</h3>
        {resumeListening && props.startTutoring && resumeListening.indexSha256 && <Button variant="outline" className={css.choice} disabled={busy || working} onClick={() => void run(async () => {
          const selection = { kind: 'audio' as const, bookId: resumeListening.bookId, lessonId: resumeListening.lessonId, indexSha256: resumeListening.indexSha256!, audioId: resumeListening.audioId, sha256: resumeListening.sha256 }
          const key = JSON.stringify(selection)
          if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
          await props.startTutoring!(sessionId, selection, request.current.id)
          request.current = undefined; props.notify(t('wbSent'), true)
        })}><strong>{t('listeningResume').replace('{n}', String(resumeListening.index + 1))}</strong>{resumeListening.title && <small>{resumeListening.title}</small>}</Button>}
        <Button variant="outline" className={css.choice} onClick={() => navigate('library')}><span><IconLayersOutlineRegular /> {t('wbLibrary')}</span><small>{t('wbMaterials')}</small></Button>
      </section>
      <section className={css.section}><h3>{t('wbExploreSection')}</h3>
        {props.vocabulary && <Button variant="outline" className={css.choice} onClick={() => navigate('words')}><strong>{t('wordsTitle')}</strong><small>{profile?.english?.vocabulary ? t('wordsCount').replace('{n}', String(profile.english.vocabulary)) : t('wordsHomeHelp')}</small></Button>}
        <Button variant="outline" className={css.choice} onClick={() => props.openExams?.()}><strong>{t('wbExams')}</strong><small>{t('wbExamsHelp')}</small></Button>
      </section>
    </div>}
    {route === 'courses' && <><h2>{t('wbCourses')}</h2><LearningContentView {...props} data={data && courseId ? { ...data, catalog: { ...data.catalog, lessons: lessons.filter(row => row.id === courseId) } } : data} available={available} working={working} showEvidence={id => {
      setEvidenceId(''); setTopicId(''); setEvidenceCourseId(id); setPage(0); navigate('profile')
    }} /></>}
    {libraryOpened && props.startTutoring && <div hidden={route !== 'library'}><LearningPanel {...props} visible={visible && route === 'library'} working={working} startTutoring={props.startTutoring} done={() => navigate('home')} openCourse={showCourse} /></div>}
    {profileOpened && <div hidden={route !== 'profile'}><LearningProfile {...props} data={profile} available={profileAvailable} actions={props.profileActions} topicId={topicId} courseId={evidenceCourseId} evidenceId={evidenceId} selectTopic={id => { setEvidenceId(''); setTopicId(id); setEvidenceCourseId('') }} page={page} setPage={setPage} practice={practice} openCourse={showCourse} /></div>}
    {rewardOpened && <div hidden={route !== 'rewards'}><LearningRewards entry={rewardEntry} data={profile?.rewards} available={profileAvailable} command={input => props.rewardCommand(sessionId, input)} evidence={id => { setEvidenceId(id); setTopicId(''); setEvidenceCourseId(''); setPage(0); navigate('profile') }} home={() => navigate('home')} refresh={() => setRefresh(value => value + 1)} page={rewardPage} setPage={setRewardPage} notify={props.notify} t={t} /></div>}
    {wordsOpened && props.vocabulary && <div hidden={route !== 'words'}><VocabularyPanel useResource={useResource} sessionId={sessionId} visible={visible} active={route === 'words'} actions={props.vocabulary} {...(props.startTutoring ? { startTutoring: props.startTutoring } : {})} {...(props.openKnowledgeLesson ? { openKnowledgeLesson: props.openKnowledgeLesson } : {})} notify={props.notify} t={t} /></div>}
    {working && <p className={css.notice} role="status">{t('contentPreparing')}</p>}
    {courseResource.failure && <p role="alert">{courseResource.failure.message}</p>}
    {!data && courseResource.status === 'live' && <p role="alert">{t(courseResource.value?.status === 'missing' ? 'setupFirst' : 'contentInvalid')}</p>}
    {profileResource.failure && <p role="alert">{profileResource.failure.message}<Button size="sm" variant="ghost" onClick={() => setRefresh(value => value + 1)}>{t('wbRefresh')}</Button></p>}
    {profile?.partial && <p role="status">{t('recentPartial')}</p>}
  </section>
}
