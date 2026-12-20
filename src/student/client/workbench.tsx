/** One right sidebar composes course continuation, evidence-backed practice and material selection. */
import { z } from 'zod'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { Button, IconLayersOutlineRegular, IconPlayOutlineRegular, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { StudentJsonValue } from '../types.ts'
import type { LearningContent } from '../openmaic.ts'
import type { LearningTopic } from '../profile/schema.ts'
import { progressSuggestedTopic, recommendedTopic } from '../profile/derive.ts'
import { knowledgeAddress, studentResourceAddress } from './resource.ts'
import { profileAddress } from './profile-resource.ts'
import { useResumeUpdates } from './resume-storage.ts'
import { LearningContentView, type Playback } from './learning-content.tsx'
import { LearningPanel } from './learning-panel.tsx'
import { LearningRewards, RewardEntry } from './learning-rewards.tsx'
import { LearningProfile, activityLabel, statusLabel } from './learning-profile.tsx'
import { supportsLocalPractice } from '../practice/eligibility.ts'
import { CadenceEntry } from './cadence-entry.tsx'
import type { CadenceActions } from './cadence-panel.tsx'
const LazyCadencePanel = lazy(() => import('./cadence-panel.tsx').then(mod => ({ default: mod.CadencePanel })))
const LazyPracticeRunner = lazy(() => import('./practice-runner.tsx').then(mod => ({ default: mod.PracticeRunner })))
const LazyVocabularyPanel = lazy(() => import('./vocabulary-panel.tsx').then(mod => ({ default: mod.VocabularyPanel })))
const LazyChineseWordbookPanel = lazy(() => import('./chinese-wordbook-panel.tsx').then(mod => ({ default: mod.ChineseWordbookPanel })))
const LazyMathNotebookPanel = lazy(() => import('./math-notebook-panel.tsx').then(mod => ({ default: mod.MathNotebookPanel })))
import { readListeningResume } from './listening-resume.ts'
import { readRecitationResume } from './recitation-resume.ts'
import { requestKnowledgeSection } from './knowledge-intent.ts'
import { clearWorkbenchRouteIntent, readWorkbenchRouteIntent, subscribeWorkbenchRouteIntent } from './workbench-intent.ts'
import { nextResume, type CompanionActionKind } from './companion/companion-guide.ts'
import { CompanionStage } from './companion/CompanionStage.tsx'
import {
  clearCompanionContext,
  publishCompanionContext,
  readCompanionPrefs,
  reportCompanionSignal,
  subscribeCompanionBus,
  type CompanionPlacement,
  type CompanionLiveContext,
} from './companion/companion-bus.ts'
import { tutoringPrompt } from './prompts.ts'
import type { TtsReply, TtsRequest } from '../tts/config.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

const homeAnswersSchema = z.object({ cached: z.boolean().optional(), answers: z.array(z.object({ id: z.string(), question: z.string(), answer: z.union([z.string(), z.array(z.string())]), grade: z.number().nullable(), feedback: z.string() })) })
type HomeClassroomAnswers = z.infer<typeof homeAnswersSchema>['answers']

function contentValue(value: StudentJsonValue | undefined): value is StudentJsonValue & LearningContent {
  return !!value && typeof value === 'object' && 'catalog' in value && 'learnerId' in value && 'termId' in value
}
type Props = { openDesk?: () => void; t: Translate; openExams?: () => void; openReadingLibrary?: () => void; openExamAttempt?(sessionId: import('../types.ts').StudentSessionId, attemptId: string): void; cadenceActions?: CadenceActions | undefined; synthesizeSpeech?: (sessionId: import('../types.ts').StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>; exportExplainerMp4?: (sessionId: import('../types.ts').StudentSessionId, request: import('../video/schema.ts').RenderExplainerMp4Request, signal: AbortSignal) => Promise<import('../video/schema.ts').RenderExplainerMp4Reply>; rewardCommand(sessionId: import('../types.ts').StudentSessionId, command: import('../rewards/schema.ts').RewardCommand): Promise<import('../rewards/schema.ts').RewardResult> } & Playback & PropsRuntime<'student.desk'>
type Route = 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words' | 'practice' | 'cadence'
const statuses = { planned: 'courseDraft', unknown: 'openmaicUnknown', generating: 'openmaicGenerating', ready: 'openmaicReady', failed: 'openmaicFailed' } as const
/** Session identity resets local navigation and drafts before another learner is rendered. */
export function LearningSidebar(props: Props) { return <Workbench key={props.sessionId} {...props} /> }
function Workbench(props: Props) {
  const { sessionId, visible, useResource, t } = props
  const [route, setRoute] = useState<Route>('home'), [history, setHistory] = useState<Route[]>([])
  const [practiceSelection, setPracticeSelection] = useState<import('../tutoring/schema.ts').TutoringSelection | undefined>(undefined)
  const [cadencePeriod, setCadencePeriod] = useState<import('../types.ts').CadencePeriod | undefined>(undefined)
  const [rewardEntry, setRewardEntry] = useState(0)
  const [recordsEntry, setRecordsEntry] = useState(0)
  const [rewardOpened, setRewardOpened] = useState(false), [rewardPage, setRewardPage] = useState(0), [evidenceId, setEvidenceId] = useState('')
  const [libraryOpened, setLibraryOpened] = useState(false), [profileOpened, setProfileOpened] = useState(false), [wordsOpened, setWordsOpened] = useState(false)
  const [wordbookTab, setWordbookTab] = useState<'english' | 'chinese' | 'math'>(props.vocabulary ? 'english' : props.chineseWordbook ? 'chinese' : 'math')
  const [courseId, setCourseId] = useState(''), [evidenceCourseId, setEvidenceCourseId] = useState(''), [topicId, setTopicId] = useState(''), [page, setPage] = useState(0), [refresh, setRefresh] = useState(0)
  const [busy, setBusy] = useState(false), [error, setError] = useState(''), [courseMessage, setCourseMessage] = useState(''), [homeResults, setHomeResults] = useState<Record<string, HomeClassroomAnswers>>({}), [companionPlacement, setCompanionPlacement] = useState<CompanionPlacement>(() => readCompanionPrefs().placement), lock = useRef(false), request = useRef<{ key: string; id: string } | undefined>(undefined), routeRef = useRef<Route>(route)
  routeRef.current = route
  const courseResource = useResource<'student'>(visible ? studentResourceAddress(sessionId, { kind: 'learning-content' }) : '')
  const raw = courseResource.value?.data
  const data: LearningContent | undefined = contentValue(raw) ? raw : undefined
  const [filters, setFilters] = useState<Pick<import('../profile/service.ts').ProfileQuery, 'source' | 'outcome' | 'unassessedOnly'>>({})
  const scope = evidenceId ? { evidenceId } : topicId ? { topicId } : evidenceCourseId ? { courseId: evidenceCourseId } : filters
  const profileResource = useResource<'student-profile'>(visible ? profileAddress(sessionId, route === 'profile' ? { weekly: true, offset: page * 30, ...scope } : { rewardOffset: rewardPage * 20 }, refresh) : '')
  const [cachedProfile, setCachedProfile] = useState<import('../profile/schema.ts').LearningProfileView | undefined>(undefined)
  useEffect(() => { if (profileResource.value) setCachedProfile(profileResource.value) }, [profileResource.value])
  const profile = profileResource.value ?? cachedProfile
  const available = courseResource.status === 'live' && !!data && !data.catalog.error
  const profileAvailable = profileResource.status === 'live' && !!profile
  const lessons = data?.catalog.lessons.filter(row => row.learnerId === data.learnerId && row.termId === data.termId) ?? []
  const course = lessons.find(row => row.id === profile?.profile.lastCourseId) ?? lessons.find(row => row.status === 'ready') ?? lessons[0]
  const topic = profile && recommendedTopic(profile.topics, profile.profile.fields)
  const progressTopic = !topic && profile ? progressSuggestedTopic(profile.topics, profile.profile.fields) : undefined
  const inProgressExams = profile?.examSummary?.inProgress ?? []
  const awaitingExams = profile?.examSummary?.awaitingReview ?? []
  const primaryExam = inProgressExams[0]
  const recentActivities = profile?.recentActivities?.slice(0, 3) ?? []
  const summary = profile?.sessionSummary
  const courseNeedsResultSync = !!course && course.status === 'ready' && (profile?.profile.courseOpenedAt?.[course.id] ?? 0) > (profile?.profile.courseSyncedAt?.[course.id] ?? 0) && !homeResults[course.id]
  const needsOnboardingCheck = visible && route === 'home' && !lessons.length && !topic
  const catalogResource = useResource<'student-knowledge'>(needsOnboardingCheck ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '')
  const readyBooks = catalogResource.value?.kind === 'catalog' ? catalogResource.value.books.filter(item => item.book.enabled !== false && item.indexState === 'current') : undefined
  const showOnboarding = needsOnboardingCheck && readyBooks !== undefined && readyBooks.length === 0
  useResumeUpdates()
  const resumeListening = readListeningResume(sessionId, props.workspace)
  const resumeRecitation = readRecitationResume(sessionId, props.workspace)
  const resume = props.startTutoring ? nextResume(sessionId, resumeListening, resumeRecitation) : undefined
  const [resumeFailed, setResumeFailed] = useState(false)
  const [inlineAction, setInlineAction] = useState<CompanionActionKind>()
  const embedded = visible && route === 'home' && (companionPlacement === 'sidebar' || companionPlacement === 'auto')
  const targetKey = JSON.stringify([sessionId, props.workspace, primaryExam?.attemptId, resume, topic?.id, topic?.selection, course?.id])
  const working = props.running || props.pending
  function openManageBooks() { requestKnowledgeSection('manage'); props.openKnowledge() }
  function openMistakesSection() { requestKnowledgeSection('mistakes'); props.openKnowledge() }
  function navigate(next: Route) {
    setError('')
    const current = routeRef.current
    if (next === 'home') setHistory([])
    else if (next !== current) setHistory(previous => [...previous, current])
    if (next === 'rewards') setRewardOpened(true)
    if (next === 'library') setLibraryOpened(true)
    if (next === 'profile') setProfileOpened(true)
    if (next === 'words') setWordsOpened(true)
    routeRef.current = next
    setRoute(next)
  }
  useEffect(() => {
    const sync = () => {
      const intent = readWorkbenchRouteIntent()
      if (!intent) return
      clearWorkbenchRouteIntent(intent)
      if (intent.route === 'profile') { setEvidenceId(''); setTopicId(''); setEvidenceCourseId(''); setPage(0) }
      if (intent.route === 'rewards') setRewardEntry(value => value + 1)
      if (intent.route === 'practice') {
        setPracticeSelection(intent.selection)
        navigate('practice')
        return
      }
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
    lock.current = true; setBusy(true); setError(''); setResumeFailed(false)
    try { await action() } catch (reason) { setError(reason instanceof Error ? reason.message : t('menuUnavailable')) }
    finally { lock.current = false; setBusy(false) }
  }
  async function launchSelection(sid: import('../types.ts').StudentSessionId, selection: import('../tutoring/schema.ts').TutoringSelection, requestId: string) {
    if (props.practice && supportsLocalPractice(selection)) {
      setPracticeSelection(selection)
      navigate('practice')
      return
    }
    if (!props.startTutoring) throw new Error(t('wbSourceChanged'))
    await props.startTutoring(sid, selection, requestId)
  }
  async function escalateToTutor(selection: import('../tutoring/schema.ts').TutoringSelection) {
    if (!props.startTutoring) throw new Error(t('wbSourceChanged'))
    await props.startTutoring(sessionId, selection, crypto.randomUUID())
    setPracticeSelection(undefined)
    navigate('home')
  }
  async function practice(selected: LearningTopic, newLesson = false) {
    if (!selected.selection || (!props.startTutoring && !props.practice)) throw new Error(t('wbSourceChanged'))
    const selection = !newLesson && selected.selection.kind === 'passage' ? { ...selected.selection, practice: { ...(selected.conceptId ? { conceptId: selected.conceptId } : {}) } } : selected.selection
    if (props.practice && supportsLocalPractice(selection)) {
      setPracticeSelection(selection)
      navigate('practice')
      return
    }
    const key = JSON.stringify(selection)
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    await props.startTutoring!(sessionId, selection, request.current.id)
    request.current = undefined; props.notify(t('wbSent'), true)
  }
  async function startResumeListening() {
    if (!resumeListening || (!props.startTutoring && !props.practice) || !resumeListening.indexSha256) return
    if (JSON.stringify(readListeningResume(sessionId, props.workspace)) !== JSON.stringify(resumeListening)) throw new Error(t('compChanged'))
    const selection = { resumeRevision: resumeListening.revision, kind: 'audio' as const, bookId: resumeListening.bookId, lessonId: resumeListening.lessonId, indexSha256: resumeListening.indexSha256, audioId: resumeListening.audioId, sha256: resumeListening.sha256 }
    if (props.practice) {
      setPracticeSelection(selection)
      navigate('practice')
      return
    }
    const key = JSON.stringify(selection)
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    await props.startTutoring!(sessionId, selection, request.current.id)
    request.current = undefined; props.notify(t('wbSent'), true)
  }
  async function startResumeRecitation() {
    if (!resumeRecitation || (!props.startTutoring && !props.practice)) return
    if (JSON.stringify(readRecitationResume(sessionId, props.workspace)) !== JSON.stringify(resumeRecitation)) throw new Error(t('compChanged'))
    const selection = { resumeContentSha256: resumeRecitation.contentSha256, kind: 'recitation' as const, bookId: resumeRecitation.bookId, lessonId: resumeRecitation.lessonId, indexSha256: resumeRecitation.indexSha256 }
    if (props.practice) {
      setPracticeSelection(selection)
      navigate('practice')
      return
    }
    const key = JSON.stringify(selection)
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    await props.startTutoring!(sessionId, selection, request.current.id)
    request.current = undefined; props.notify(t('wbSent'), true)
  }
  async function openPrimaryCourse() {
    if (!course) return
    if (course.status !== 'ready') { await props.prepareLesson(sessionId, course.id, course.status === 'failed' && course.retryable === true); return }
    const opened = await props.openLesson(sessionId, course.id)
    if (opened.status !== 'opened') throw new Error(t('classroomUnavailable'))
    props.notify(t('menuPlaying'), true); setRefresh(value => value + 1)
  }
  function handleCompanionAction(kind: CompanionActionKind, shownKey?: string) {
    if (lock.current || working) return
    if (shownKey !== targetKey) { props.notify(t('compChanged'), false); return }
    if (!visible && (kind === 'rewards' || kind === 'library')) props.openDesk?.()
    if (kind === 'onboarding') { openManageBooks(); return }
    if (kind === 'exam') {
      if (primaryExam && props.openExamAttempt) { props.openExamAttempt(primaryExam.sourceSessionId, primaryExam.attemptId); return }
      props.openExams?.(); return
    }
    if (kind === 'rewards') { setRewardEntry(value => value + 1); navigate('rewards'); return }
    if (kind === 'listening' || kind === 'recitation') {
      void run(async () => {
        const current = nextResume(sessionId, readListeningResume(sessionId, props.workspace), readRecitationResume(sessionId, props.workspace))
        try {
          if (kind !== current?.kind || JSON.stringify(resume) !== JSON.stringify(current)) throw new Error(t('compChanged'))
          await (kind === 'listening' ? startResumeListening() : startResumeRecitation())
        } catch (reason) {
          if (!visible) props.openDesk?.()
          setResumeFailed(true)
          throw reason
        }
      })
      return
    }
    if (kind === 'practice' && topic) { void run(() => practice(topic)); return }
    if (kind === 'course' && course) { void run(openPrimaryCourse); return }
    navigate('library')
  }
  const companionActionRef = useRef(handleCompanionAction)
  companionActionRef.current = handleCompanionAction
  const companionSynthRef = useRef(props.synthesizeSpeech)
  companionSynthRef.current = props.synthesizeSpeech

  useEffect(() => {
    const sync = () => setCompanionPlacement(readCompanionPrefs().placement)
    sync()
    return subscribeCompanionBus(sync)
  }, [])

  const companion: CompanionLiveContext = {
    sessionId, visible, embedded, working, busy, targetKey,
    rewardTheme: profile?.rewards.settings.theme,
    pendingRewards: profile?.rewards.pendingTotal ?? 0,
    showOnboarding,
    inProgressExamTitle: primaryExam?.title,
    resumeTitle: resume?.value.title,
    resumeListeningSentence: resume?.kind === 'listening' ? resume.value.index + 1 : undefined,
    resumeRecitationSentence: resume?.kind === 'recitation' ? resume.value.index + 1 : undefined,
    recommendedTopicTitle: topic?.selection && props.startTutoring && profileAvailable ? topic.title : undefined,
    readyCourseTitle: available && course?.status === 'ready' ? course.title : undefined,
    synthesize: companionSynthRef.current ? (req, signal) => companionSynthRef.current!(sessionId, req, signal) : undefined,
    onAction: (kind, key) => companionActionRef.current(kind, key),
  }
  useEffect(() => {
    publishCompanionContext(companion)
  }, [sessionId, visible, embedded, working, busy, targetKey, companion.rewardTheme, companion.pendingRewards,
    showOnboarding, companion.inProgressExamTitle, companion.recommendedTopicTitle, companion.readyCourseTitle])

  useEffect(() => () => clearCompanionContext(sessionId), [sessionId])

  return <section className={css.sidebar} aria-label={t('wbTitle')}>
    {visible && !embedded && <div data-companion-slot="" style={{ display: 'contents' }} />}
    {route !== 'home' && <header className={css.header}><Button size="sm" variant="ghost" onClick={() => navigate('home')}>{t('wbHome')}</Button>{route !== 'library' && route !== 'rewards' && <Button size="sm" variant="ghost" onClick={back}>{t('wbBack')}</Button>}</header>}
    {error && <div className={css.notice} role="alert">{error}
      {resumeFailed && <Button size="sm" variant="ghost" onClick={() => navigate('library')}>{t('wbLibrary')}</Button>}
    </div>}
    {route === 'home' && <div className={css.stack} data-study-home="">
      <div className={css.between}><div><h2>{profile?.profile.fields.name || t('wbLearner')}</h2><small>{profile?.profile.fields.grade}</small></div><Button size="sm" variant="ghost" onClick={() => { setEvidenceId(''); setTopicId(''); setEvidenceCourseId(''); setPage(0); navigate('profile') }}>{t('wbProfile')}</Button></div>
      {embedded && <CompanionStage {...companion} onInlineAction={setInlineAction} t={t} />}
      {showOnboarding && <article className={css.onboardingCard} aria-label={t('wbStartTitle')}>
        <h3>{t('wbStartTitle')}</h3>
        <p>{t('wbStartHelp')}</p>
        <ol className={css.onboardingSteps}><li>{t('wbStartStep1')}</li><li>{t('wbStartStep2')}</li><li>{t('wbStartStep3')}</li></ol>
        {inlineAction !== 'onboarding' && <Button variant="primary" size="sm" onClick={openManageBooks}>{t('wbStartImport')}</Button>}
      </article>}
      {summary && summary.total > 0 && <article className={css.card} aria-label={t('wbSessionSummaryTitle')}>
        <div className={css.between}>
          <strong>{t('wbSessionSummaryTitle')}</strong>
          <Button size="sm" variant="ghost" onClick={() => { setEvidenceId(''); setTopicId(''); setEvidenceCourseId(''); setPage(0); setFilters({}); setRecordsEntry(value => value + 1); navigate('profile') }}>{t('wbRecords')}</Button>
        </div>
        <small>{t('wbSessionSummaryStats')
          .replace('{total}', String(summary.total))
          .replace('{ind}', String(summary.independent))
          .replace('{ast}', String(summary.assisted))
          .replace('{weak}', String(summary.incorrect))
          .replace('{pending}', String(summary.pending))}</small>
      </article>}
      {(inProgressExams.length > 0 || awaitingExams.length > 0) && <section className={css.section} aria-label={t('wbExamTodoTitle')}>
        <header className={css.between}><h3>{t('wbExamTodoTitle')}</h3>{props.openExams && <Button size="sm" variant="ghost" onClick={() => props.openExams?.()}>{t('wbExams')}</Button>}</header>
        {inProgressExams.slice(0, 2).map(item => <article className={css.card} key={item.attemptId}>
          <div className={css.between}><strong>{item.title}</strong><span className={css.badge}>{item.code}</span></div>
          {(inlineAction !== 'exam' || item !== primaryExam) && props.openExamAttempt && <Button size="sm" variant="primary" onClick={() => props.openExamAttempt!(item.sourceSessionId, item.attemptId)}>{t('wbExamContinue')}</Button>}
        </article>)}
        {awaitingExams.slice(0, 2).map(item => <article className={css.card} key={item.attemptId}>
          <div className={css.between}><strong>{item.title}</strong><span className={css.badge}>{t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview')}</span></div>
          {props.openExamAttempt && <Button size="sm" variant="outline" onClick={() => props.openExamAttempt!(item.sourceSessionId, item.attemptId)}>{t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview')}</Button>}
        </article>)}
      </section>}
      {profile && <RewardEntry data={profile.rewards} open={() => { setRewardEntry(value => value + 1); navigate('rewards') }} t={t} />}
      {profile?.cadence && <CadenceEntry data={profile.cadence} open={period => { setCadencePeriod(period); navigate('cadence') }} t={t} />}
      <section className={css.section}><header className={css.between}><h3>{t('wbTarget')}</h3><small>{t('wbFromProfile')}</small></header>
        {topic ? <article className={css.card}>{topic.lessonTitle !== topic.title && <small>{topic.lessonTitle}</small>}<div className={css.between}><h2>{topic.title}</h2>{topic.activityKind && <span className={css.badge}>{activityLabel(topic.activityKind, t)}</span>}</div><span className={css.badge}>{statusLabel(topic.status, t)}</span><p>{t(topic.audioOnlyUnknown ? 'wbReasonAudioOnly' : topic.status === 'weak' ? 'wbReasonWeak' : topic.status === 'assisted' ? 'wbReasonAssisted' : topic.status === 'review' ? 'wbReasonReview' : 'wbReasonUncertain')}</p>
          {topic.prerequisites && topic.prerequisites.length > 0 && <div className={css.section}>
            <small>{t('wbPrereqTitle')}：{topic.prerequisites.map(pre => `${pre.title}（${statusLabel(pre.status, t)}）`).join(' · ')}</small>
            {topic.prerequisites.filter(pre => pre.selectable).slice(0, 1).map(pre => {
              const prereqTopic = profile?.topics.find(item => item.id === pre.topicId)
              return prereqTopic ? <Button key={pre.topicId} size="sm" variant="ghost" disabled={!profileAvailable || busy || working} onClick={() => void run(() => practice(prereqTopic))}>{t('wbPrereqPractice')}：{pre.title}</Button> : null
            })}
          </div>}
          <div className={css.between}>{inlineAction !== 'practice' && <Button variant="outline" disabled={!profileAvailable || busy || working} onClick={() => void run(() => practice(topic))}>{t('wbPractice')}</Button>}<Button size="sm" variant="ghost" onClick={() => { setEvidenceId(''); setTopicId(topic.id); setEvidenceCourseId(''); setPage(0); navigate('profile') }}>{t('wbEvidence')} · {topic.evidenceCount}</Button></div>
        </article> : progressTopic ? <article className={css.card}>
          <small>{t('wbProgressSuggestionTitle')}</small>
          <h2>{progressTopic.title}</h2>
          <p>{t('wbProgressSuggestionHelp')}</p>
          <Button variant="outline" disabled={!profileAvailable || busy || working} onClick={() => void run(() => practice(progressTopic, true))}>{t('wbStartLessonAction')}</Button>
        </article> : profile && <p className={css.notice}>{t('wbNoRecommendation')}</p>}
      </section>
      <section className={css.section}><header className={css.between}><h3>{t('wbContinue')}</h3><Button size="sm" variant="ghost" onClick={() => { setCourseId(''); navigate('courses') }}>{t('wbCourses')} · {lessons.length}</Button></header>
        {course ? <article className={css.continueCard}><div className={css.between}><small>{t('contentCourses')}{course.subject ? ' · ' + t(course.subject) : ''}</small><span className={css.badge}>{t(statuses[course.status])}</span></div><h2>{course.title}</h2>
          {course.audioTitles?.length ? <small>{t('wbCourseAudio').replace('{n}', String(course.audioTitles.length))}</small> : null}
          {courseNeedsResultSync && <p className={css.notice} role="status">{t('wbCourseResultsPending')}</p>}
          {course.error && <p role="alert">{course.error}</p>}{course.warning && <p role="status">{course.warning}</p>}
          <div className={css.filters}>
            {inlineAction !== 'course' && <Button variant="primary" disabled={!available || busy || course.status === 'failed' && course.retryable === false} onClick={() => void run(async () => {
              if (course.status !== 'ready') { await props.prepareLesson(sessionId, course.id, course.status === 'failed' && course.retryable === true); return }
              const opened = await props.openLesson(sessionId, course.id)
              if (opened.status !== 'opened') throw new Error(t('classroomUnavailable'))
              props.notify(t('menuPlaying'), true); setRefresh(value => value + 1)
            })}><IconPlayOutlineRegular />{t(course.status === 'ready' ? 'wbResume' : course.status === 'generating' ? 'openmaicQuery' : course.status === 'failed' && course.retryable ? 'contentRetryStep' : 'contentPrepare')}</Button>}
            {course.status === 'ready' && props.readResult && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => {
              setCourseMessage('')
              const value = await props.readResult!(sessionId, course.id)
              const { answers, cached } = homeAnswersSchema.parse(value)
              setHomeResults(previous => ({ ...previous, [course.id]: answers }))
              if (cached) setCourseMessage(t('contentCached'))
            })}>{t('contentAnswers')}</Button>}
            {course.status === 'ready' && <Button size="sm" variant="ghost" disabled={!available || busy} onClick={() => props.draftTutoring(sessionId, tutoringPrompt(t, course))}>{t('tutorCourseAction')}</Button>}
          </div>
          {course.status === 'ready' && props.readResult && !homeResults[course.id] && !courseNeedsResultSync && <small>{t('wbCourseResultsHint')}</small>}
          {courseMessage && <p role="status">{courseMessage}</p>}
          {homeResults[course.id] && <div className={css.section}>
            <Button size="sm" variant="ghost" onClick={() => { setEvidenceId(''); setTopicId(''); setEvidenceCourseId(course.id); setPage(0); navigate('profile') }}>{t('wbEvidence')}</Button>
            {homeResults[course.id]!.length === 0 && <p>{t('contentNoResults')}</p>}
            {homeResults[course.id]!.map(answer => <div className={css.evidence} key={answer.id}><p>{answer.question}</p><small>{t('contentAnswer')}: {Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer}</small><small>{t('contentScore')}: {answer.grade ?? t('contentPending')}{answer.feedback && ' · ' + answer.feedback}</small><Button variant="outline" size="sm" disabled={!available || busy} onClick={() => props.draftTutoring(sessionId, tutoringPrompt(t, course, answer))}>{t('tutorQuestionAction')}</Button></div>)}
          </div>}
        </article> : data && <p className={css.notice}>{t('wbNoCourse')}</p>}
        {recentActivities.length > 0 && <div className={css.section}>
          <small>{t('wbRecentActivities')}</small>
          {recentActivities.map(item => <div className={css.between} key={item.id}>
            <small>{item.title}</small>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => props.profileActions.openSession(item.sessionId))}>{t('wbOpenSession')}</Button>
          </div>)}
        </div>}
        {!data && courseResource.status !== 'failed' && courseResource.status !== 'live' && <div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>}
      </section>
      {inlineAction !== 'library' && <section className={css.section}><h3>{t('wbSelf')}</h3>
        {inlineAction !== 'listening' && resumeListening && props.startTutoring && resumeListening.indexSha256 && <Button variant="outline" className={css.choice} disabled={busy || working} onClick={() => void run(startResumeListening)}><strong>{t('listeningResume').replace('{n}', String(resumeListening.index + 1))}</strong>{resumeListening.title && <small>{resumeListening.title}</small>}</Button>}
        {inlineAction !== 'recitation' && resumeRecitation && props.startTutoring && <Button variant="outline" className={css.choice} disabled={busy || working} onClick={() => void run(startResumeRecitation)}><strong>{t('reciteResume').replace('{n}', String(resumeRecitation.index + 1))}</strong>{resumeRecitation.title && <small>{resumeRecitation.title}</small>}</Button>}
        <Button variant="outline" className={css.choice} onClick={() => navigate('library')}><span><IconLayersOutlineRegular /> {t('wbLibrary')}</span><small>{t('wbMaterials')}</small></Button>
      </section>}
      <section className={css.section}><h3>{t('wbExploreSection')}</h3>
        {(props.vocabulary || props.chineseWordbook || props.mathNotebook) && <Button variant="outline" className={css.choice} onClick={() => navigate('words')}><strong>{(() => {
          const count = [props.vocabulary, props.chineseWordbook, props.mathNotebook].filter(Boolean).length
          if (count > 1) return t('wordbookUnifiedTitle')
          if (props.mathNotebook) return t('mathNoteTitle')
          if (props.chineseWordbook) return t('zhWordsTitle')
          return t('wordsTitle')
        })()}</strong><small>{(() => {
          const enCount = profile?.english?.vocabulary ?? 0
          const zhCount = profile?.chinese?.wordbook ?? 0
          const mathCount = profile?.math?.notebook ?? 0
          const count = [props.vocabulary, props.chineseWordbook, props.mathNotebook].filter(Boolean).length
          if (count > 1) {
            const parts = [
              props.vocabulary && enCount ? t('wordsCount').replace('{n}', String(enCount)) : '',
              props.chineseWordbook && zhCount ? t('zhWordsCount').replace('{n}', String(zhCount)) : '',
              props.mathNotebook && mathCount ? t('mathNoteCount').replace('{n}', String(mathCount)) : '',
            ].filter(Boolean)
            return parts.length ? parts.join(' · ') : t('wordbookUnifiedHelp')
          }
          if (props.mathNotebook) return mathCount ? t('mathNoteCount').replace('{n}', String(mathCount)) : t('mathNoteEmpty')
          if (props.chineseWordbook) return zhCount ? t('zhWordsCount').replace('{n}', String(zhCount)) : t('zhWordsEmpty')
          return enCount ? t('wordsCount').replace('{n}', String(enCount)) : t('wordsHomeHelp')
        })()}</small></Button>}
        <Button variant="outline" className={css.choice} onClick={() => props.openExams?.()}><strong>{t('wbExams')}</strong><small>{t('wbExamsHelp')}</small></Button>
      </section>
    </div>}
    {route === 'courses' && <><h2>{t('wbCourses')}</h2><LearningContentView {...props} data={data && courseId ? { ...data, catalog: { ...data.catalog, lessons: lessons.filter(row => row.id === courseId) } } : data} available={available} working={working} showEvidence={id => {
      setEvidenceId(''); setTopicId(''); setEvidenceCourseId(id); setPage(0); navigate('profile')
    }} /></>}
    {route === 'cadence' && profile?.cadence && <Suspense fallback={<div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>}><LazyCadencePanel
      key={cadencePeriod ?? profile.cadence.recommendedPeriod}
      sessionId={sessionId}
      data={profile.cadence}
      learnerGrade={profile.profile.fields.grade}
      {...(cadencePeriod ? { initialPeriod: cadencePeriod } : {})}
      {...(props.cadenceActions ? { actions: props.cadenceActions } : {})}
      onPractice={selection => launchSelection(sessionId, selection, crypto.randomUUID())}
      {...(props.openKnowledgeLesson ? { onOpenLesson: (bookId, lessonId) => props.openKnowledgeLesson!(sessionId, bookId, lessonId) } : {})}
      {...(props.openReadingLibrary ? { onOpenReadingLibrary: props.openReadingLibrary } : {})}
      onOpenNotebooks={tab => { if (tab) setWordbookTab(tab); navigate('words') }}
      onDraftTutor={prompt => props.draftTutoring(sessionId, prompt)}
      onRefresh={() => setRefresh(value => value + 1)}
      notify={props.notify}
      t={t}
      busy={busy || working}
    /></Suspense>}
    {route === 'practice' && props.practice && practiceSelection && <Suspense fallback={<div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>}><LazyPracticeRunner
      sessionId={sessionId}
      workspace={props.workspace}
      selection={practiceSelection}
      actions={props.practice}
      escalateToTutor={escalateToTutor}
      synthesizeSpeech={props.synthesizeSpeech}
      openKnowledgeLesson={props.openKnowledgeLesson}
      onDone={() => { setPracticeSelection(undefined); navigate('home') }}
      onRecorded={() => setRefresh(value => value + 1)}
      notify={props.notify}
      rewardTheme={profile?.rewards.settings.theme}
      onOpenRewards={() => { setRewardEntry(value => value + 1); navigate('rewards') }}
      t={t}
    /></Suspense>}
    {libraryOpened && (props.startTutoring || props.practice) && <div hidden={route !== 'library'}><LearningPanel {...props} visible={visible && route === 'library'} working={working} startTutoring={launchSelection} done={() => { if (routeRef.current === 'library') navigate('home') }} openCourse={showCourse} /></div>}
    {profileOpened && <div hidden={route !== 'profile'}><LearningProfile {...props} recordsEntry={recordsEntry} setFilters={setFilters} data={profile} available={profileAvailable} actions={props.profileActions} topicId={topicId} courseId={evidenceCourseId} evidenceId={evidenceId} selectTopic={id => { setEvidenceId(''); setTopicId(id); setEvidenceCourseId('') }} page={page} setPage={setPage} practice={practice} openCourse={showCourse} openMistakes={openMistakesSection} openManageBooks={openManageBooks} openRewards={() => { setRewardEntry(value => value + 1); navigate('rewards') }} /></div>}
    {rewardOpened && <div hidden={route !== 'rewards'}><LearningRewards entry={rewardEntry} data={profile?.rewards} available={profileAvailable} visible={visible && route === 'rewards'} {...(props.synthesizeSpeech ? { synthesizeSpeech: (request: TtsRequest, signal: AbortSignal) => props.synthesizeSpeech!(sessionId, request, signal) } : {})} onLaunchSubject={subject => {
      const hasNotebook = subject === 'math' ? Boolean(props.mathNotebook) : subject === 'chinese' ? Boolean(props.chineseWordbook) : Boolean(props.vocabulary)
      if (hasNotebook) { setWordbookTab(subject); navigate('words'); return }
      if (profile?.cadence) { navigate('cadence'); return }
      navigate('library')
    }} command={async input => {
      const result = await props.rewardCommand(sessionId, input)
      if (input.action === 'claim' && result.added) reportCompanionSignal(sessionId, 'celebrating')
      return result
    }} evidence={id => { setEvidenceId(id); setTopicId(''); setEvidenceCourseId(''); setPage(0); navigate('profile') }} home={() => navigate('home')} refresh={() => setRefresh(value => value + 1)} page={rewardPage} setPage={setRewardPage} notify={props.notify} t={t} /></div>}
    {wordsOpened && (props.vocabulary || props.chineseWordbook || props.mathNotebook) && <div hidden={route !== 'words'} className={css.stack}>
      {(() => {
        const tabs: Array<{ value: 'english' | 'chinese' | 'math'; label: string }> = [
          ...(props.vocabulary ? [{ value: 'english' as const, label: t('wordbookTabEnglish') }] : []),
          ...(props.chineseWordbook ? [{ value: 'chinese' as const, label: t('wordbookTabChinese') }] : []),
          ...(props.mathNotebook ? [{ value: 'math' as const, label: t('wordbookTabMath') }] : []),
        ]
        const activeTab = tabs.some(item => item.value === wordbookTab) ? wordbookTab : tabs[0]!.value
        return <>
          {tabs.length > 1 && <SegmentedControl id="workbench-wordbook-tabs" label={t('wordbookUnifiedTitle')} value={activeTab} onChange={setWordbookTab} options={tabs} />}
          {props.vocabulary && activeTab === 'english' && <Suspense fallback={<div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>}><LazyVocabularyPanel states={profile?.english?.vocabularyStates} learnerGrade={profile?.profile.fields.grade} synthesizeSpeech={props.synthesizeSpeech} useResource={useResource} sessionId={sessionId} visible={visible} active={route === 'words' && activeTab === 'english'} actions={props.vocabulary} {...(props.startTutoring || props.practice ? { startTutoring: launchSelection } : {})} {...(props.openKnowledgeLesson ? { openKnowledgeLesson: props.openKnowledgeLesson } : {})} notify={props.notify} t={t} /></Suspense>}
          {props.chineseWordbook && activeTab === 'chinese' && <Suspense fallback={<div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>}><LazyChineseWordbookPanel states={profile?.chinese?.wordbookStates} learnerGrade={profile?.profile.fields.grade} synthesizeSpeech={props.synthesizeSpeech} useResource={useResource} sessionId={sessionId} visible={visible} active={route === 'words' && activeTab === 'chinese'} actions={props.chineseWordbook} {...(props.startTutoring || props.practice ? { startTutoring: launchSelection } : {})} {...(props.openKnowledgeLesson ? { openKnowledgeLesson: props.openKnowledgeLesson } : {})} {...(props.openExams ? { openExams: props.openExams } : {})} notify={props.notify} t={t} /></Suspense>}
          {props.mathNotebook && activeTab === 'math' && <Suspense fallback={<div className={css.loading} aria-busy="true" aria-label={t('menuLoading')}><span /></div>}><LazyMathNotebookPanel states={profile?.math?.notebookStates} useResource={useResource} sessionId={sessionId} visible={visible} active={route === 'words' && activeTab === 'math'} actions={props.mathNotebook} {...(props.startTutoring || props.practice ? { startTutoring: launchSelection } : {})} {...(props.openKnowledgeLesson ? { openKnowledgeLesson: props.openKnowledgeLesson } : {})} notify={props.notify} t={t} /></Suspense>}
        </>
      })()}
    </div>}
    {working && <p className={css.notice} role="status">{t('contentPreparing')}</p>}
    {courseResource.failure && <p role="alert">{courseResource.failure.message}</p>}
    {!data && courseResource.status === 'live' && <p role="alert">{t(courseResource.value?.status === 'missing' ? 'setupFirst' : 'contentInvalid')}</p>}
    {profileResource.failure && <p role="alert">{profileResource.failure.message}<Button size="sm" variant="ghost" onClick={() => setRefresh(value => value + 1)}>{t('wbRefresh')}</Button></p>}
    {profile?.partial && <p role="status">{t('recentPartial')}</p>}
  </section>
}
