/** One right sidebar composes learner-first focus tabs, unified overlays, and a separated parent view. */
import { lazy, Suspense, useEffect, useReducer, useRef, useState } from 'react'
import { Button, IconLayersOutlineRegular, IconPlayOutlineRegular, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import type { StudentJsonValue, StudentSessionId } from '../types.ts'
import type { LearningContent } from '../openmaic.ts'
import type { LearningProfileView, LearningTopic } from '../profile/schema.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'
import { todayLessons } from '../profile/today.ts'
import { recommendedTopic } from '../profile/derive.ts'
import { knowledgeAddress, studentResourceAddress } from './resource.ts'
import { profileAddress } from './profile-resource.ts'
import { useResumeUpdates } from './resume-storage.ts'
import { LearningContentView, COURSE_STATUS_KEYS, classroomAnswersSchema, openOrPrepareCourse, type ClassroomAnswers, type Playback } from './learning-content.tsx'
import { LearningPanel } from './learning-panel.tsx'
import { LearningRewards } from './learning-rewards.tsx'
import { LearningProfile, activityLabel, statusLabel } from './learning-profile.tsx'
import { supportsLocalPractice } from '../practice/eligibility.ts'
import { CadenceStrip } from './cadence-entry.tsx'
import type { CadenceActions } from './cadence-panel.tsx'
import { readListeningResume } from './listening-resume.ts'
import { readRecitationResume } from './recitation-resume.ts'
import { requestKnowledgeLesson, requestKnowledgeSection } from './knowledge-intent.ts'
import { clearWorkbenchRouteIntent, readWorkbenchRouteIntent, subscribeWorkbenchRouteIntent } from './workbench-intent.ts'
import { createInitialWorkbenchNavState, currentOverlayFrame, isRewardsSurfaceActive, mapRouteIntentToAction, workbenchNavReducer, type LearnerTab, type WordbookTab } from './workbench-nav.ts'
import { nextResume, type CompanionActionKind } from './companion/companion-guide.ts'
import { CompanionStage } from './companion/CompanionStage.tsx'
import { clearCompanionContext, publishCompanionContext, readCompanionPrefs, reportCompanionSignal, subscribeCompanionBus, type CompanionLiveContext, type CompanionPlacement } from './companion/companion-bus.ts'
import { tutoringPrompt } from './prompts.ts'
import type { TtsReply, TtsRequest } from '../tts/config.ts'
import type { Translate } from './locales.ts'
import css from './workbench.module.css'

const LazyCadencePanel = lazy(() => import('./cadence-panel.tsx').then(mod => ({ default: mod.CadencePanel })))
const LazyPracticeRunner = lazy(() => import('./practice-runner.tsx').then(mod => ({ default: mod.PracticeRunner })))
const LazyVocabularyPanel = lazy(() => import('./vocabulary-panel.tsx').then(mod => ({ default: mod.VocabularyPanel })))
const LazyChineseWordbookPanel = lazy(() => import('./chinese-wordbook-panel.tsx').then(mod => ({ default: mod.ChineseWordbookPanel })))
const LazyMathNotebookPanel = lazy(() => import('./math-notebook-panel.tsx').then(mod => ({ default: mod.MathNotebookPanel })))

function contentValue(value: StudentJsonValue | undefined): value is StudentJsonValue & LearningContent {
  return !!value && typeof value === 'object' && 'catalog' in value && 'learnerId' in value && 'termId' in value
}
type Props = { openDesk?: () => void; t: Translate; openExams?: () => void; openReadingLibrary?: () => void; openExamAttempt?(sessionId: StudentSessionId, attemptId: string): void; cadenceActions?: CadenceActions | undefined; synthesizeSpeech?: (sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>; exportExplainerMp4?: (sessionId: StudentSessionId, request: import('../video/schema.ts').RenderExplainerMp4Request, signal: AbortSignal) => Promise<import('../video/schema.ts').RenderExplainerMp4Reply>; rewardCommand(sessionId: StudentSessionId, command: import('../rewards/schema.ts').RewardCommand): Promise<import('../rewards/schema.ts').RewardResult> } & Playback & PropsRuntime<'student.desk'>

function LoadingBar({ label }: { label: string }) {
  return <div className={css.loading} aria-busy="true" aria-label={label}><span /></div>
}

/** Session identity resets local navigation and drafts before another learner is rendered. */
export function LearningSidebar(props: Props) { return <Workbench key={props.sessionId} {...props} /> }

function Workbench(props: Props) {
  const { sessionId, visible, useResource, t } = props
  const defaultWordbookTab: WordbookTab = props.vocabulary ? 'english' : props.chineseWordbook ? 'chinese' : 'math'
  const [nav, dispatch] = useReducer(workbenchNavReducer, defaultWordbookTab, createInitialWorkbenchNavState)
  const [libraryOpened, setLibraryOpened] = useState(false), [wordsOpened, setWordsOpened] = useState(false)
  const [refresh, setRefresh] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState(''), [courseMessage, setCourseMessage] = useState('')
  const [homeResults, setHomeResults] = useState<Record<string, ClassroomAnswers>>({})
  const [companionPlacement, setCompanionPlacement] = useState<CompanionPlacement>(() => readCompanionPrefs().placement)
  const lock = useRef(false), request = useRef<{ key: string; id: string } | undefined>(undefined)

  const overlay = currentOverlayFrame(nav)
  const isParent = nav.mode === 'parent'
  const isToday = !isParent && !overlay && nav.learnerTab === 'today'
  const isNotebooks = !isParent && !overlay && nav.learnerTab === 'notebooks'
  const isRewards = isRewardsSurfaceActive(nav)
  const isPracticeTop = !isParent && overlay?.kind === 'practice'
  const isLibraryTop = !isParent && overlay?.kind === 'library'
  const isCoursesTop = !isParent && overlay?.kind === 'courses'
  const isCadenceTop = !isParent && overlay?.kind === 'cadence'
  const overlayRef = useRef(overlay)
  overlayRef.current = overlay

  useEffect(() => {
    if (isLibraryTop) setLibraryOpened(true)
    if (isNotebooks) setWordsOpened(true)
  }, [isLibraryTop, isNotebooks])

  const courseResource = useResource<'student'>(visible ? studentResourceAddress(sessionId, { kind: 'learning-content' }) : '')
  const raw = courseResource.value?.data
  const data: LearningContent | undefined = contentValue(raw) ? raw : undefined
  const topicId = nav.evidenceScope?.kind === 'topic' ? nav.evidenceScope.id : ''
  const evidenceCourseId = nav.evidenceScope?.kind === 'course' ? nav.evidenceScope.id : ''
  const evidenceId = nav.evidenceScope?.kind === 'evidence' ? nav.evidenceScope.id : ''
  const scope = evidenceId ? { evidenceId } : topicId ? { topicId } : evidenceCourseId ? { courseId: evidenceCourseId } : nav.evidenceFilters
  const profileQuery = isParent ? { weekly: true, offset: nav.evidencePage * 30, ...scope } : { rewardOffset: nav.rewardPage * 20 }
  const profileKey = profileAddress(sessionId, profileQuery)
  const profileResource = useResource<'student-profile'>(visible ? profileAddress(sessionId, profileQuery, refresh) : '')
  const [cachedProfile, setCachedProfile] = useState<{ key: string; value: LearningProfileView }>()
  useEffect(() => {
    if (profileResource.value) setCachedProfile({ key: profileKey, value: profileResource.value })
  }, [profileKey, profileResource.value])
  const profile = profileResource.value ?? (cachedProfile?.key === profileKey ? cachedProfile.value : undefined)
  const available = courseResource.status === 'live' && !!data && !data.catalog.error
  const profileAvailable = profileResource.status === 'live' && !!profile
  const lessons = data?.catalog.lessons.filter(row => row.learnerId === data.learnerId && row.termId === data.termId) ?? []
  const activeCourses = lessons.filter(row => row.status === 'ready' && profile?.profile.courseProgress?.[row.id] === 'active')
  const course = activeCourses.sort((a, b) => (profile?.profile.courseOpenedAt?.[b.id] ?? 0) - (profile?.profile.courseOpenedAt?.[a.id] ?? 0))[0]
  const pendingCourses = profile ? lessons.filter(row => row.status === 'ready' && !profile.profile.courseProgress?.[row.id])
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)) : []
  const preparingCourses = lessons.filter(row => row.status === 'generating' || row.status === 'failed' || row.status === 'unknown')
  const topic = profile && recommendedTopic(profile.topics, profile.profile.fields)
  const reviews = profile?.cadence?.periods.daily.mistakes.filter(item => !item.reviewedInWindow) ?? []
  async function courseProgress(id: string, state: 'done' | 'clear') {
    if (!profileAvailable || !profile) throw new Error(t('wbProfileFailed'))
    await props.profileActions.update(sessionId, { action: 'course-progress', id, state, revision: profile.profile.revision })
    setCourseMessage(''); setRefresh(value => value + 1); props.notify(t('wbSaved'), true)
  }
  const inProgressExams = profile?.examSummary?.inProgress ?? []
  const awaitingExams = profile?.examSummary?.awaitingReview ?? []
  const primaryExam = inProgressExams[0]
  const recentActivities = profile?.recentActivities?.slice(0, 3) ?? []
  const summary = profile?.sessionSummary
  const courseNeedsResultSync = !!course && course.status === 'ready' && (profile?.profile.courseOpenedAt?.[course.id] ?? 0) > (profile?.profile.courseSyncedAt?.[course.id] ?? 0) && !homeResults[course.id]
  const needsOnboardingCheck = visible && isToday && !lessons.length && !topic
  const catalogResource = useResource<'student-knowledge'>(needsOnboardingCheck ? knowledgeAddress(sessionId, { kind: 'catalog' }, refresh) : '')
  const readyBooks = catalogResource.value?.kind === 'catalog' ? catalogResource.value.books.filter(item => item.book.enabled !== false && item.indexState === 'current') : undefined
  const showOnboarding = needsOnboardingCheck && readyBooks !== undefined && readyBooks.length === 0
  useResumeUpdates()
  const resumeListening = readListeningResume(sessionId, props.workspace)
  const resumeRecitation = readRecitationResume(sessionId, props.workspace)
  const { plan, workbooks } = profile ? todayLessons(profile, [...(resumeListening ? [resumeListening] : []), ...(resumeRecitation ? [resumeRecitation] : [])]) : { plan: [], workbooks: [] }
  const resume = props.startTutoring ? nextResume(sessionId, resumeListening, resumeRecitation) : undefined
  const [resumeFailed, setResumeFailed] = useState(false), [inlineAction, setInlineAction] = useState<CompanionActionKind>()
  const embedded = visible && isToday && (companionPlacement === 'sidebar' || companionPlacement === 'auto')
  const targetKey = JSON.stringify([sessionId, props.workspace, primaryExam?.attemptId, resume, topic?.id, topic?.selection, course?.id])
  const working = props.running || props.pending
  const loadingFallback = <LoadingBar label={t('menuLoading')} />

  const openManageBooks = () => { requestKnowledgeSection('manage'); props.openKnowledge() }
  const openMistakesSection = () => { requestKnowledgeSection('mistakes'); props.openKnowledge() }

  useEffect(() => {
    const sync = () => {
      const intent = readWorkbenchRouteIntent()
      if (!intent) return
      clearWorkbenchRouteIntent(intent); setError(''); dispatch(mapRouteIntentToAction(intent))
    }
    sync()
    return subscribeWorkbenchRouteIntent(sync)
  }, [])

  function showCourse(id: string) {
    if (lessons.some(row => row.id === id)) { setError(''); dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'courses', courseId: id } }); return }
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

  async function launchSelection(sid: StudentSessionId, selection: TutoringSelection, requestId: string) {
    if (props.practice && supportsLocalPractice(selection)) { setError(''); dispatch({ type: 'OPEN_PRACTICE', selection }); return }
    if (!props.startTutoring) throw new Error(t('wbSourceChanged'))
    await props.startTutoring(sid, selection, requestId)
  }

  async function dispatchPracticeOrTutoring(selection: TutoringSelection, allowLocal: boolean) {
    if (props.practice && allowLocal) { setError(''); dispatch({ type: 'OPEN_PRACTICE', selection }); return }
    const key = JSON.stringify(selection)
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    await props.startTutoring!(sessionId, selection, request.current.id)
    request.current = undefined; props.notify(t('wbSent'), true)
  }

  async function escalateToTutor(selection: TutoringSelection) {
    if (!props.startTutoring) throw new Error(t('wbSourceChanged'))
    await props.startTutoring(sessionId, selection, crypto.randomUUID())
    dispatch({ type: 'FINISH_PRACTICE' }); dispatch({ type: 'GO_TODAY' })
  }

  async function practice(selected: LearningTopic, newLesson = false) {
    if (!selected.selection || (!props.startTutoring && !props.practice)) throw new Error(t('wbSourceChanged'))
    const selection = !newLesson && selected.selection.kind === 'passage' ? { ...selected.selection, practice: { ...(selected.conceptId ? { conceptId: selected.conceptId } : {}) } } : selected.selection
    await dispatchPracticeOrTutoring(selection, supportsLocalPractice(selection))
  }

  async function startResume(kind: 'listening' | 'recitation') {
    if (!props.startTutoring && !props.practice) return
    if (kind === 'listening') {
      if (!resumeListening?.indexSha256) return
      if (JSON.stringify(readListeningResume(sessionId, props.workspace)) !== JSON.stringify(resumeListening)) throw new Error(t('compChanged'))
      await dispatchPracticeOrTutoring({ resumeRevision: resumeListening.revision, kind: 'audio', bookId: resumeListening.bookId, lessonId: resumeListening.lessonId, indexSha256: resumeListening.indexSha256, audioId: resumeListening.audioId, sha256: resumeListening.sha256 }, true)
    } else {
      if (!resumeRecitation) return
      if (JSON.stringify(readRecitationResume(sessionId, props.workspace)) !== JSON.stringify(resumeRecitation)) throw new Error(t('compChanged'))
      await dispatchPracticeOrTutoring({ resumeContentSha256: resumeRecitation.contentSha256, kind: 'recitation', bookId: resumeRecitation.bookId, lessonId: resumeRecitation.lessonId, indexSha256: resumeRecitation.indexSha256 }, true)
    }
  }

  async function openPrimaryCourse() {
    if (course && await openOrPrepareCourse(course, props, sessionId, t)) setRefresh(value => value + 1)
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
    if (kind === 'rewards') { setError(''); dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'rewards' }); return }
    if (kind === 'listening' || kind === 'recitation') {
      void run(async () => {
        const current = nextResume(sessionId, readListeningResume(sessionId, props.workspace), readRecitationResume(sessionId, props.workspace))
        try {
          if (kind !== current?.kind || JSON.stringify(resume) !== JSON.stringify(current)) throw new Error(t('compChanged'))
          await startResume(kind)
        } catch (reason) { if (!visible) props.openDesk?.(); setResumeFailed(true); throw reason }
      })
      return
    }
    if (kind === 'practice' && topic) { void run(() => practice(topic)); return }
    if (kind === 'course' && course) { void run(openPrimaryCourse); return }
    setError(''); dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'library' } })
  }

  const companionActionRef = useRef(handleCompanionAction); companionActionRef.current = handleCompanionAction
  const companionSynthRef = useRef(props.synthesizeSpeech); companionSynthRef.current = props.synthesizeSpeech

  useEffect(() => {
    const sync = () => setCompanionPlacement(readCompanionPrefs().placement)
    sync()
    return subscribeCompanionBus(sync)
  }, [])

  const companion: CompanionLiveContext = {
    sessionId, visible, embedded, working, busy, targetKey,
    rewardTheme: profile?.rewards.settings.theme, pendingRewards: profile?.rewards.pendingTotal ?? 0, showOnboarding,
    inProgressExamTitle: primaryExam?.title, resumeTitle: resume?.value.title,
    resumeListeningSentence: resume?.kind === 'listening' ? resume.value.index + 1 : undefined,
    resumeRecitationSentence: resume?.kind === 'recitation' ? resume.value.index + 1 : undefined,
    recommendedTopicTitle: topic?.selection && props.startTutoring && profileAvailable ? topic.title : undefined,
    readyCourseTitle: available && course?.status === 'ready' ? course.title : undefined,
    synthesize: companionSynthRef.current ? (req, signal) => companionSynthRef.current!(sessionId, req, signal) : undefined,
    onAction: (kind, key) => companionActionRef.current(kind, key),
  }
  useEffect(() => {
    publishCompanionContext(companion)
  }, [sessionId, visible, embedded, working, busy, targetKey, companion.rewardTheme, companion.pendingRewards, showOnboarding, companion.inProgressExamTitle, companion.recommendedTopicTitle, companion.readyCourseTitle])
  useEffect(() => () => clearCompanionContext(sessionId), [sessionId])

  const hasAnyNotebook = Boolean(props.vocabulary || props.chineseWordbook || props.mathNotebook)
  const notebookCount = [props.vocabulary, props.chineseWordbook, props.mathNotebook].filter(Boolean).length
  const notebookTabLabel = notebookCount === 1
    ? t(props.mathNotebook ? 'mathNoteTitle' : props.chineseWordbook ? 'zhWordsTitle' : 'wordsTitle')
    : t('wordbookUnifiedTitle')
  const pendingRewardsCount = profile?.rewards.pendingTotal ?? 0
  const activeCourseFilterId = overlay?.kind === 'courses' ? (overlay.courseId ?? '') : ''
  const primaryTabs: ReadonlyArray<{ tab: LearnerTab; label: string; badge?: number }> = [
    { tab: 'today', label: t('wbTabToday') },
    { tab: 'notebooks', label: notebookTabLabel },
    { tab: 'rewards', label: t('wbTabRewards'), ...(pendingRewardsCount > 0 ? { badge: pendingRewardsCount } : {}) },
  ]

  return <section className={css.sidebar} aria-label={t('wbTitle')}>
    {visible && !embedded && <div data-companion-slot="" style={{ display: 'contents' }} />}

    {!isParent ? (
      <header className={css.topBar}>
        <div className={css.identityRow}>
          <h2>{profile?.profile.fields.name || t('wbLearner')}</h2>
          {profile?.profile.fields.grade && <small>{profile.profile.fields.grade}</small>}
        </div>
        <Button size="sm" variant="ghost" aria-label={t('wbProfile')} onClick={() => { setError(''); dispatch({ type: 'ENTER_PARENT', scope: null }) }}>{t('wbParentEntry')}</Button>
      </header>
    ) : (
      <header className={`${css.topBar} ${css.topBarParent}`}>
        <div className={css.identityRow}>
          <span className={`${css.badge} ${css.badgeWarn}`}>{t('wbParentMode')}</span>
          <h2>{profile?.profile.fields.name || t('wbLearner')}</h2>
        </div>
        <div className={css.filters}>
          <Button size="sm" variant="ghost" onClick={() => { setError(''); dispatch({ type: 'POP_BACK' }) }}>{t('wbBack')}</Button>
          <Button size="sm" variant="outline" onClick={() => { setError(''); dispatch({ type: 'EXIT_PARENT' }) }}>{t('wbExitParent')}</Button>
        </div>
      </header>
    )}

    {!isParent && overlay && (
      <header className={css.header}>
        <Button size="sm" variant="ghost" onClick={() => { setError(''); dispatch({ type: 'POP_BACK' }) }}>{t('wbBack')}</Button>
        <Button size="sm" variant="ghost" onClick={() => { setError(''); dispatch({ type: 'GO_TODAY' }) }}>{t('wbHome')}</Button>
      </header>
    )}

    {!isParent && !overlay && (
      <nav className={css.primaryTabs} aria-label={t('wbNavLabel')}>
        {primaryTabs.map(item => (
          <button key={item.tab} type="button" className={`${css.primaryTab} ${nav.learnerTab === item.tab ? css.primaryTabActive : ''}`} aria-current={nav.learnerTab === item.tab ? 'page' : undefined} onClick={() => { setError(''); dispatch({ type: 'SWITCH_LEARNER_TAB', tab: item.tab }) }}>
            {item.label}
            {item.badge !== undefined && <span className={css.primaryTabBadge}>{item.badge}</span>}
          </button>
        ))}
      </nav>
    )}

    {nav.activePractice && !isPracticeTop && (
      <div className={css.draftBar} role="status">
        <strong>{t('wbDraftPaused')}</strong>
        <div className={css.filters}>
          <Button size="sm" variant="primary" onClick={() => dispatch({ type: 'RESUME_PRACTICE' })}>{t('wbDraftResume')}</Button>
          <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'FINISH_PRACTICE' })}>{t('wbDraftDiscard')}</Button>
        </div>
      </div>
    )}

    {nav.pendingPracticeSwitch && (
      <div className={`${css.draftBar} ${css.draftBarWarn}`} role="alertdialog" aria-label={t('wbPracticeSwitchTitle')}>
        <div className={css.section}>
          <strong>{t('wbPracticeSwitchTitle')}</strong>
          <small>{t('wbPracticeSwitchBody')}</small>
          <div className={css.filters}>
            <Button size="sm" variant="primary" onClick={() => dispatch({ type: 'CONFIRM_PRACTICE_SWITCH', choice: 'keep' })}>{t('wbPracticeSwitchKeep')}</Button>
            <Button size="sm" variant="outline" onClick={() => dispatch({ type: 'CONFIRM_PRACTICE_SWITCH', choice: 'replace' })}>{t('wbPracticeSwitchConfirm')}</Button>
            <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'CONFIRM_PRACTICE_SWITCH', choice: 'cancel' })}>{t('wbPracticeSwitchCancel')}</Button>
          </div>
        </div>
      </div>
    )}

    {error && <div className={css.notice} role="alert">{error}
      {resumeFailed && <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'library' } })}>{t('wbLibrary')}</Button>}
    </div>}

    {isToday && <div className={css.stack} data-study-home="">
      {embedded && <CompanionStage {...companion} onInlineAction={setInlineAction} t={t} />}
      {showOnboarding && <article className={css.onboardingCard} aria-label={t('wbStartTitle')}>
        <h3>{t('wbStartTitle')}</h3><p>{t('wbStartHelp')}</p>
        <ol className={css.onboardingSteps}><li>{t('wbStartStep1')}</li><li>{t('wbStartStep2')}</li><li>{t('wbStartStep3')}</li></ol>
        {inlineAction !== 'onboarding' && <Button variant="primary" size="sm" onClick={openManageBooks}>{t('wbStartImport')}</Button>}
      </article>}

      {inProgressExams.length > 0 && <section className={css.section} aria-label={t('wbExamTodoTitle')}>
        <header className={css.between}><h3>{t('wbExamTodoTitle')}</h3>{props.openExams && <Button size="sm" variant="ghost" onClick={() => props.openExams?.()}>{t('wbExams')}</Button>}</header>
        {inProgressExams.slice(0, 2).map(item => <article className={css.card} key={item.attemptId}>
          <div className={css.between}><strong>{item.title}</strong><span className={css.badge}>{item.code}</span></div>
          {(inlineAction !== 'exam' || item !== primaryExam) && props.openExamAttempt && <Button size="sm" variant="primary" onClick={() => props.openExamAttempt!(item.sourceSessionId, item.attemptId)}>{t('wbExamContinue')}</Button>}
        </article>)}
      </section>}

      {(course || (resume && inlineAction !== resume.kind) || (resumeListening?.indexSha256 && resumeRecitation && props.startTutoring)) && <section className={css.section}><h3>{t('wbContinue')}</h3>
        {inlineAction !== 'listening' && resumeListening && props.startTutoring && resumeListening.indexSha256 && <Button variant="outline" className={css.choice} disabled={busy || working} onClick={() => void run(() => startResume('listening'))}><strong>{t('listeningResume').replace('{n}', String(resumeListening.index + 1))}</strong>{resumeListening.title && <small>{resumeListening.title}</small>}</Button>}
        {inlineAction !== 'recitation' && resumeRecitation && props.startTutoring && <Button variant="outline" className={css.choice} disabled={busy || working} onClick={() => void run(() => startResume('recitation'))}><strong>{t('reciteResume').replace('{n}', String(resumeRecitation.index + 1))}</strong>{resumeRecitation.title && <small>{resumeRecitation.title}</small>}</Button>}
        {course && <article className={css.continueCard}><div className={css.between}><small>{t('contentCourses')}{course.subject ? ' · ' + t(course.subject) : ''}</small><span className={css.badge}>{t('wbActive')}</span></div><h2>{course.title}</h2>
          {course.audioTitles?.length ? <small>{t('wbCourseAudio').replace('{n}', String(course.audioTitles.length))}</small> : null}
          {courseNeedsResultSync && <p className={css.notice} role="status">{t('wbCourseResultsPending')}</p>}
          {course.error && <p role="alert">{course.error}</p>}{course.warning && <p role="status">{course.warning}</p>}
          <div className={css.filters}>
            {inlineAction !== 'course' && <Button variant="primary" disabled={!available || busy} onClick={() => void run(openPrimaryCourse)}><IconPlayOutlineRegular />{t('wbResume')}</Button>}
            <Button size="sm" variant="outline" disabled={!profileAvailable || busy} onClick={() => void run(() => courseProgress(course.id, 'done'))}>{t('wbCourseDone')}</Button>
            {props.readResult && <Button size="sm" variant="outline" disabled={busy} onClick={() => void run(async () => {
              setCourseMessage('')
              const { answers, cached } = classroomAnswersSchema.parse(await props.readResult!(sessionId, course.id))
              setHomeResults(previous => ({ ...previous, [course.id]: answers }))
              if (cached) setCourseMessage(t('contentCached'))
            })}>{t('contentAnswers')}</Button>}
            <Button size="sm" variant="ghost" disabled={!available || busy} onClick={() => props.draftTutoring(sessionId, tutoringPrompt(t, course))}>{t('tutorCourseAction')}</Button>
          </div>
          {props.readResult && !homeResults[course.id] && !courseNeedsResultSync && <small>{t('wbCourseResultsHint')}</small>}
          {courseMessage && <p role="status">{courseMessage}</p>}
          {homeResults[course.id] && <div className={css.section}>
            <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'course', id: course.id } })}>{t('wbEvidence')}</Button>
            {homeResults[course.id]!.length === 0 && <p>{t('contentNoResults')}</p>}
            {homeResults[course.id]!.map(answer => <div className={css.evidence} key={answer.id}><p>{answer.question}</p><small>{t('contentAnswer')}: {Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer}</small><small>{t('contentScore')}: {answer.grade ?? t('contentPending')}{answer.feedback && ' · ' + answer.feedback}</small><Button variant="outline" size="sm" disabled={!available || busy} onClick={() => props.draftTutoring(sessionId, tutoringPrompt(t, course, answer))}>{t('tutorQuestionAction')}</Button></div>)}
          </div>}
        </article>}
      </section>}

      {!!(pendingCourses.length || preparingCourses.length) && <section className={css.section}><h3>{t('contentCourses')}</h3>
        {[...pendingCourses, ...preparingCourses].map(item => <article key={item.id} className={css.card}>
          <div className={css.between}><strong>{item.title}</strong><span className={css.badge}>{t(item.status === 'ready' ? 'wbUnmarked' : COURSE_STATUS_KEYS[item.status])}</span></div>
          {item.error && <p role="alert">{item.error}</p>}{item.warning && <p role="status">{item.warning}</p>}
          {item.status === 'unknown' || (item.status === 'failed' && !item.retryable)
            ? <Button size="sm" variant="outline" onClick={() => showCourse(item.id)}>{t('wbCourses')}</Button>
            : <Button size="sm" variant={item.status === 'ready' ? 'primary' : 'outline'} disabled={!available || busy} onClick={() => void run(async () => {
              if (await openOrPrepareCourse(item, props, sessionId, t)) setRefresh(value => value + 1)
            })}>{t(item.status === 'ready' ? 'wbStartCourse' : item.status === 'failed' ? 'contentRetryStep' : 'openmaicQuery')}</Button>}
        </article>)}
      </section>}

      {!!plan.length && <section className={css.section}><h3>{t('wbPlanTitle')}</h3>
        {plan.map(({ lesson, reason }) => <article className={css.card} key={lesson.id}>
          <small>{lesson.textbook?.title} · {t(reason === 'assigned' ? 'wbAssigned' : reason === 'school' ? 'wbProgressSuggestionTitle' : 'wbNextLesson')}</small>
          <h2>{lesson.title}</h2>
          <div className={css.filters}>
            <Button variant="outline" disabled={!profileAvailable || busy || working} onClick={() => void run(() => practice(lesson, true))}>{t('wbStartLessonAction')}</Button>
            {lesson.selection?.kind === 'passage' && props.openKnowledgeLesson && <Button size="sm" variant="ghost" onClick={() => {
              if (lesson.selection?.kind === 'passage') props.openKnowledgeLesson?.(sessionId, lesson.selection.bookId, lesson.selection.lessonId)
            }}>{t('wbMaterials')}</Button>}
            {lesson.textbook && profile && <Button size="sm" variant="ghost" disabled={!profileAvailable || busy} onClick={() => void run(async () => {
              await props.profileActions.update(sessionId, { action: 'lesson-progress', revision: profile.profile.revision, id: lesson.id, subject: lesson.subject, state: 'done' })
              setRefresh(value => value + 1); props.notify(t('wbSaved'), true)
            })}>{t('wbLessonDone')}</Button>}
          </div>
        </article>)}
      </section>}
      {!!workbooks.length && <section className={css.section}><h3>{t('wbSyncPractice')}</h3>
        {workbooks.map(row => <Button key={row.id} className={css.choice} variant="outline" onClick={() => {
          if (row.selection?.kind !== 'passage') return
          requestKnowledgeLesson(sessionId, row.selection.bookId, row.selection.lessonId, undefined, true)
          props.openKnowledge()
        }}><strong>{row.title}</strong><small>{t('wbSyncRemaining').replace('{n}', String(row.textbook?.remaining))}</small></Button>)}
      </section>}
      {!!reviews.length && <section className={css.section}><h3>{t('wbDueMistakes').replace('{n}', String(reviews.length))}</h3>
        <Button variant="outline" onClick={() => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'cadence', period: 'daily' } })}>{t('cadDaily')}</Button>
      </section>}
      {topic && <section className={css.section}><header className={css.between}><h3>{t('wbTarget')}</h3><small>{t('wbFromProfile')}</small></header>
        <article className={css.card}>{topic.lessonTitle !== topic.title && <small>{topic.lessonTitle}</small>}<div className={css.between}><h2>{topic.title}</h2>{topic.activityKind && <span className={css.badge}>{activityLabel(topic.activityKind, t)}</span>}</div><span className={css.badge}>{statusLabel(topic.status, t)}</span><p>{t(topic.audioOnlyUnknown ? 'wbReasonAudioOnly' : topic.status === 'weak' ? 'wbReasonWeak' : topic.status === 'assisted' ? 'wbReasonAssisted' : topic.status === 'review' ? 'wbReasonReview' : 'wbReasonUncertain')}</p>
          {topic.prerequisites && topic.prerequisites.length > 0 && <div className={css.section}>
            <small>{t('wbPrereqTitle')}：{topic.prerequisites.map(pre => `${pre.title}（${statusLabel(pre.status, t)}）`).join(' · ')}</small>
            {topic.prerequisites.filter(pre => pre.selectable).slice(0, 1).map(pre => {
              const prereqTopic = profile?.topics.find(item => item.id === pre.topicId)
              return prereqTopic ? <Button key={pre.topicId} size="sm" variant="ghost" disabled={!profileAvailable || busy || working} onClick={() => void run(() => practice(prereqTopic))}>{t('wbPrereqPractice')}：{pre.title}</Button> : null
            })}
          </div>}
          <div className={css.between}>{inlineAction !== 'practice' && <Button variant="outline" disabled={!profileAvailable || busy || working} onClick={() => void run(() => practice(topic))}>{t('wbPractice')}</Button>}<Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'topic', id: topic.id } })}>{t('wbEvidence')} · {topic.evidenceCount}</Button></div>
        </article>
      </section>}
      <section className={css.section}>
        <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'courses' } })}>{t('wbCourses')} · {lessons.length}</Button>
        {recentActivities.length > 0 && <div className={css.section}>
          <small>{t('wbRecentActivities')}</small>
          {recentActivities.map(item => <div className={css.between} key={item.id}>
            <small>{item.title}</small>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run(() => props.profileActions.openSession(item.sessionId))}>{t('wbOpenSession')}</Button>
          </div>)}
        </div>}
        {!data && courseResource.status !== 'failed' && courseResource.status !== 'live' && loadingFallback}
      </section>

      {profile?.cadence && <CadenceStrip data={profile.cadence} open={period => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'cadence', period } })} t={t} />}

      <section className={css.section}><h3>{t('wbSelf')}</h3>
        <div className={css.exploreGrid}>
          {inlineAction !== 'library' && <Button variant="outline" className={css.choice} onClick={() => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'library' } })}><span><IconLayersOutlineRegular /> {t('wbLibrary')}</span><small>{t('wbMaterials')}</small></Button>}
          {props.openExams && <Button variant="outline" className={css.choice} onClick={() => props.openExams?.()}><strong>{t('wbExams')}</strong><small>{t('wbExamsHelp')}</small></Button>}
          {props.openReadingLibrary && <Button variant="outline" className={css.choice} onClick={() => props.openReadingLibrary?.()}><strong>{t('wbReadingShort')}</strong><small>{t('cadChineseOpenLibrary')}</small></Button>}
        </div>
      </section>
    </div>}

    {isCoursesTop && <><h2>{t('wbCourses')}</h2><LearningContentView {...props} profile={profile?.profile} onProgress={courseProgress} onOpened={() => setRefresh(value => value + 1)} data={data && activeCourseFilterId ? { ...data, catalog: { ...data.catalog, lessons: lessons.filter(row => row.id === activeCourseFilterId) } } : data} available={available} working={working} showEvidence={id => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'course', id } })} /></>}

    {isCadenceTop && profile?.cadence && <Suspense fallback={loadingFallback}><LazyCadencePanel
      key={nav.cadencePeriod ?? profile.cadence.recommendedPeriod} sessionId={sessionId} data={profile.cadence} learnerGrade={profile.profile.fields.grade}
      {...(nav.cadencePeriod ? { initialPeriod: nav.cadencePeriod } : {})} {...(props.cadenceActions ? { actions: props.cadenceActions } : {})}
      onPractice={selection => launchSelection(sessionId, selection, crypto.randomUUID())}
      {...(props.openKnowledgeLesson ? { onOpenLesson: (bookId, lessonId) => props.openKnowledgeLesson!(sessionId, bookId, lessonId) } : {})}
      {...(props.openReadingLibrary ? { onOpenReadingLibrary: props.openReadingLibrary } : {})}
      onOpenNotebooks={tab => dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'notebooks', ...(tab ? { wordbookTab: tab } : {}) })}
      onDraftTutor={prompt => props.draftTutoring(sessionId, prompt)} onRefresh={() => setRefresh(value => value + 1)} notify={props.notify} t={t} busy={busy || working}
    /></Suspense>}

    {nav.activePractice && props.practice && (
      <div hidden={!isPracticeTop}>
        <Suspense fallback={loadingFallback}>
          <LazyPracticeRunner
            key={nav.activePractice.selectionKey} sessionId={sessionId} workspace={props.workspace} selection={nav.activePractice.selection} actions={props.practice}
            escalateToTutor={escalateToTutor} synthesizeSpeech={props.synthesizeSpeech} openKnowledgeLesson={props.openKnowledgeLesson}
            onDone={() => { dispatch({ type: 'FINISH_PRACTICE' }); dispatch({ type: 'GO_TODAY' }) }}
            onRecorded={() => setRefresh(value => value + 1)} notify={props.notify} rewardTheme={profile?.rewards.settings.theme}
            onOpenRewards={() => dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'rewards' })} t={t}
          />
        </Suspense>
      </div>
    )}

    {libraryOpened && (props.startTutoring || props.practice) && (
      <div hidden={!isLibraryTop}>
        <LearningPanel {...props} visible={visible && isLibraryTop} working={working} startTutoring={launchSelection} done={() => { if (overlayRef.current?.kind === 'library') dispatch({ type: 'GO_TODAY' }) }} openCourse={showCourse} />
      </div>
    )}

    {isParent && (
      <div className={css.stack}>
        <p className={css.notice}>{t('wbParentBanner')}</p>
        {summary && summary.total > 0 && (
          <article className={css.card} aria-label={t('wbSessionSummaryTitle')}>
            <div className={css.between}><strong>{t('wbSessionSummaryTitle')}</strong><Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'ENTER_PARENT', scope: null, focusRecords: true })}>{t('wbRecords')}</Button></div>
            <small>{t('wbSessionSummaryStats').replace('{total}', String(summary.total)).replace('{ind}', String(summary.independent)).replace('{ast}', String(summary.assisted)).replace('{weak}', String(summary.incorrect)).replace('{pending}', String(summary.pending))}</small>
          </article>
        )}
        {awaitingExams.length > 0 && (
          <section className={css.section} aria-label={t('wbExamTodoTitle')}>
            <header className={css.between}><h3>{t('wbExamTodoTitle')}</h3>{props.openExams && <Button size="sm" variant="ghost" onClick={() => props.openExams?.()}>{t('wbExams')}</Button>}</header>
            {awaitingExams.slice(0, 2).map(item => <article className={css.card} key={item.attemptId}>
              <div className={css.between}><strong>{item.title}</strong><span className={css.badge}>{t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview')}</span></div>
              {props.openExamAttempt && <Button size="sm" variant="outline" onClick={() => props.openExamAttempt!(item.sourceSessionId, item.attemptId)}>{t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview')}</Button>}
            </article>)}
          </section>
        )}
        <LearningProfile
          {...props} recordsEntry={nav.recordsEntry} setFilters={filters => dispatch({ type: 'SET_EVIDENCE_FILTERS', filters })}
          data={profile} available={profileAvailable} actions={props.profileActions} topicId={topicId} courseId={evidenceCourseId} evidenceId={evidenceId}
          selectTopic={id => dispatch({ type: 'SET_EVIDENCE_SCOPE', scope: id ? { kind: 'topic', id } : null })}
          page={nav.evidencePage} setPage={nextPage => dispatch({ type: 'SET_EVIDENCE_PAGE', page: nextPage })}
          openBank={target=>{requestKnowledgeSection('bank',{sessionId,...target});props.openKnowledge()}}
          practice={practice} openCourse={showCourse} openMistakes={openMistakesSection} openManageBooks={openManageBooks}
          openRewards={() => dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'rewards' })}
        />
      </div>
    )}

    {isRewards && (
      <LearningRewards
        entry={nav.rewardEntry} data={profile?.rewards} available={profileAvailable} visible={visible && isRewards}
        {...(props.synthesizeSpeech ? { synthesizeSpeech: (req: TtsRequest, signal: AbortSignal) => props.synthesizeSpeech!(sessionId, req, signal) } : {})}
        onLaunchSubject={subject => {
          const hasNotebook = subject === 'math' ? Boolean(props.mathNotebook) : subject === 'chinese' ? Boolean(props.chineseWordbook) : Boolean(props.vocabulary)
          if (hasNotebook) { dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'notebooks', wordbookTab: subject }); return }
          dispatch({ type: 'PUSH_OVERLAY', frame: { kind: profile?.cadence ? 'cadence' : 'library' } })
        }}
        command={async input => {
          const result = await props.rewardCommand(sessionId, input)
          if (input.action === 'claim' && result.added) reportCompanionSignal(sessionId, 'celebrating')
          return result
        }}
        evidence={id => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'evidence', id } })}
        home={() => dispatch({ type: 'GO_TODAY' })} refresh={() => setRefresh(value => value + 1)}
        page={nav.rewardPage} setPage={nextPage => dispatch({ type: 'SET_REWARD_PAGE', page: nextPage })} notify={props.notify} t={t}
      />
    )}

    {wordsOpened && hasAnyNotebook && (
      <div hidden={!isNotebooks} className={css.stack}>
        {(() => {
          const tabs: Array<{ value: WordbookTab; label: string }> = [
            ...(props.vocabulary ? [{ value: 'english' as const, label: t('wordbookTabEnglish') }] : []),
            ...(props.chineseWordbook ? [{ value: 'chinese' as const, label: t('wordbookTabChinese') }] : []),
            ...(props.mathNotebook ? [{ value: 'math' as const, label: t('wordbookTabMath') }] : []),
          ]
          const activeTab = tabs.some(item => item.value === nav.wordbookTab) ? nav.wordbookTab : tabs[0]!.value
          const commonNotebookProps = {
            useResource, sessionId, visible, notify: props.notify, t,
            ...(props.startTutoring || props.practice ? { startTutoring: launchSelection } : {}),
            ...(props.openKnowledgeLesson ? { openKnowledgeLesson: props.openKnowledgeLesson } : {}),
          }
          return <>
            {tabs.length > 1 && <SegmentedControl id="workbench-wordbook-tabs" label={t('wordbookUnifiedTitle')} value={activeTab} onChange={tab => dispatch({ type: 'SET_WORDBOOK_TAB', tab })} options={tabs} />}
            {props.vocabulary && activeTab === 'english' && <Suspense fallback={loadingFallback}><LazyVocabularyPanel {...commonNotebookProps} states={profile?.english?.vocabularyStates} learnerGrade={profile?.profile.fields.grade} synthesizeSpeech={props.synthesizeSpeech} active={isNotebooks && activeTab === 'english'} actions={props.vocabulary} /></Suspense>}
            {props.chineseWordbook && activeTab === 'chinese' && <Suspense fallback={loadingFallback}><LazyChineseWordbookPanel {...commonNotebookProps} states={profile?.chinese?.wordbookStates} learnerGrade={profile?.profile.fields.grade} synthesizeSpeech={props.synthesizeSpeech} active={isNotebooks && activeTab === 'chinese'} actions={props.chineseWordbook} {...(props.openExams ? { openExams: props.openExams } : {})} /></Suspense>}
            {props.mathNotebook && activeTab === 'math' && <Suspense fallback={loadingFallback}><LazyMathNotebookPanel {...commonNotebookProps} states={profile?.math?.notebookStates} active={isNotebooks && activeTab === 'math'} actions={props.mathNotebook} /></Suspense>}
          </>
        })()}
      </div>
    )}

    {isNotebooks && !hasAnyNotebook && <p className={css.notice}>{t('wordbookUnifiedHelp')}</p>}
    {working && <p className={css.notice} role="status">{t('contentPreparing')}</p>}
    {courseResource.failure && <p role="alert">{courseResource.failure.message}</p>}
    {!data && courseResource.status === 'live' && <p role="alert">{t(courseResource.value?.status === 'missing' ? 'setupFirst' : 'contentInvalid')}</p>}
    {profileResource.failure && <p role="alert">{profileResource.failure.message}<Button size="sm" variant="ghost" onClick={() => setRefresh(value => value + 1)}>{t('wbRefresh')}</Button></p>}
    {profile?.partial && <p role="status">{t('recentPartial')}</p>}
  </section>
}
