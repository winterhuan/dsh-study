/** Streamlined Today learner view inside the right-hand Study Workbench. */
import type { ReactNode } from 'react'
import { Button, IconLayersOutlineRegular, IconPlayOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { StudentSessionId, CadenceMistakeItem, CadencePeriod } from '../../types.ts'
import type { LearningContent } from '../../openmaic.ts'
import type { LearningProfileView, LearningTopic } from '../../profile/schema.ts'
import type { todayLessons } from '../../profile/today.ts'
type TodayPlan = ReturnType<typeof todayLessons>
import type { ListeningResume } from '../listening-resume.ts'
import type { RecitationResume } from '../recitation-resume.ts'
import type { CompanionActionKind } from '../companion/companion-guide.ts'
import type { CompanionLiveContext } from '../companion/companion-bus.ts'
import { CompanionStage } from '../companion/CompanionStage.tsx'
import { COURSE_STATUS_KEYS, classroomAnswersSchema, openOrPrepareCourse, type ClassroomAnswers, type Playback } from '../learning-content.tsx'
import { activityLabel, statusLabel } from '../learning-profile.tsx'
import { CadenceStrip } from '../cadence-entry.tsx'
import { requestKnowledgeLesson } from '../knowledge-intent.ts'
import { tutoringPrompt } from '../prompts.ts'
import type { WorkbenchNavAction } from '../workbench-nav.ts'
import { Badge, normalizeSubjectKey, subjectBadgeTone, type BadgeTone } from '../design-system/components/Badge.tsx'
import { cx } from '../design-system/components/cx.ts'
import type { Translate } from '../locales.ts'
import css from '../workbench.module.css'

type CourseRow = LearningContent['catalog']['lessons'][number]

function statusTone(status: LearningTopic['status']): BadgeTone {
  if (status === 'weak') return 'danger'
  if (status === 'assisted' || status === 'review' || status === 'uncertain') return 'warn'
  if (status === 'progress') return 'accent'
  if (status === 'stable') return 'success'
  return 'neutral'
}

export interface TodayViewProps {
  sessionId: StudentSessionId
  embedded: boolean
  companion: CompanionLiveContext
  inlineAction: CompanionActionKind | undefined
  onInlineAction: (action: CompanionActionKind | undefined) => void
  showOnboarding: boolean
  openManageBooks: () => void
  inProgressExams: NonNullable<LearningProfileView['examSummary']>['inProgress']
  primaryExam: NonNullable<LearningProfileView['examSummary']>['inProgress'][number] | undefined
  openExams?: (() => void) | undefined
  openExamAttempt?: ((sessionId: StudentSessionId, attemptId: string) => void) | undefined
  openReadingLibrary?: (() => void) | undefined
  resume: { kind: 'listening' | 'recitation' } | undefined
  resumeListening: ListeningResume | undefined
  resumeRecitation: RecitationResume | undefined
  course: CourseRow | undefined
  courseNeedsResultSync: boolean
  pendingCourses: readonly CourseRow[]
  preparingCourses: readonly CourseRow[]
  lessons: readonly CourseRow[]
  plan: TodayPlan['plan']
  workbooks: TodayPlan['workbooks']
  reviews: readonly CadenceMistakeItem[]
  topic: LearningTopic | undefined
  recentActivities: NonNullable<LearningProfileView['recentActivities']>
  profile: LearningProfileView | undefined
  data: LearningContent | undefined
  courseResourceStatus: string
  loadingFallback: ReactNode
  available: boolean
  profileAvailable: boolean
  busy: boolean
  working: boolean
  courseMessage: string
  homeResults: Record<string, ClassroomAnswers>
  playback: Playback
  onSetCourseMessage: (message: string) => void
  onSetHomeResults: (updater: (previous: Record<string, ClassroomAnswers>) => Record<string, ClassroomAnswers>) => void
  onRefresh: () => void
  run: (action: () => Promise<void>) => Promise<void>
  startResume: (kind: 'listening' | 'recitation') => Promise<void>
  openPrimaryCourse: () => Promise<void>
  courseProgress: (id: string, state: 'done' | 'clear') => Promise<void>
  showCourse: (id: string) => void
  practice: (selected: LearningTopic, newLesson?: boolean) => Promise<void>
  dispatch: (action: WorkbenchNavAction) => void
  t: Translate
}

/** Learner-first Today workspace with calm paper cards and unified subject accents. */
export function TodayView({
  sessionId,
  embedded,
  companion,
  inlineAction,
  onInlineAction,
  showOnboarding,
  openManageBooks,
  inProgressExams,
  primaryExam,
  openExams,
  openExamAttempt,
  openReadingLibrary,
  resume,
  resumeListening,
  resumeRecitation,
  course,
  courseNeedsResultSync,
  pendingCourses,
  preparingCourses,
  lessons,
  plan,
  workbooks,
  reviews,
  topic,
  recentActivities,
  profile,
  data,
  courseResourceStatus,
  loadingFallback,
  available,
  profileAvailable,
  busy,
  working,
  courseMessage,
  homeResults,
  playback,
  onSetCourseMessage,
  onSetHomeResults,
  onRefresh,
  run,
  startResume,
  openPrimaryCourse,
  courseProgress,
  showCourse,
  practice,
  dispatch,
  t,
}: TodayViewProps) {
  const showContinueSection = Boolean(
    course
    || (resume && inlineAction !== resume.kind)
    || (resumeListening?.indexSha256 && resumeRecitation && playback.startTutoring),
  )

  return (
    <div className={css.stack} data-study-home="">
      {embedded && <CompanionStage {...companion} onInlineAction={onInlineAction} t={t} />}

      {showOnboarding && (
        <article className={css.onboardingCard} aria-label={t('wbStartTitle')}>
          <h3>{t('wbStartTitle')}</h3>
          <p>{t('wbStartHelp')}</p>
          <ol className={css.onboardingSteps}>
            <li>{t('wbStartStep1')}</li>
            <li>{t('wbStartStep2')}</li>
            <li>{t('wbStartStep3')}</li>
          </ol>
          {inlineAction !== 'onboarding' && (
            <Button variant="primary" size="sm" onClick={openManageBooks}>
              {t('wbStartImport')}
            </Button>
          )}
        </article>
      )}

      {inProgressExams.length > 0 && (
        <section className={css.section} aria-label={t('wbExamTodoTitle')}>
          <header className={css.between}>
            <h3>{t('wbExamTodoTitle')}</h3>
            {openExams && (
              <Button size="sm" variant="ghost" onClick={() => openExams()}>
                {t('wbExams')}
              </Button>
            )}
          </header>
          {inProgressExams.slice(0, 2).map(item => (
            <article className={css.card} key={item.attemptId}>
              <div className={css.between}>
                <strong>{item.title}</strong>
                <Badge tone="accent" size="sm">{item.code}</Badge>
              </div>
              {(inlineAction !== 'exam' || item !== primaryExam) && openExamAttempt && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() => openExamAttempt(item.sourceSessionId, item.attemptId)}
                >
                  {t('wbExamContinue')}
                </Button>
              )}
            </article>
          ))}
        </section>
      )}

      {showContinueSection && (
        <section className={css.section}>
          <h3>{t('wbContinue')}</h3>
          {inlineAction !== 'listening' && resumeListening && playback.startTutoring && resumeListening.indexSha256 && (
            <Button
              variant="outline"
              className={css.choice}
              disabled={busy || working}
              onClick={() => void run(() => startResume('listening'))}
            >
              <strong>{t('listeningResume').replace('{n}', String(resumeListening.index + 1))}</strong>
              {resumeListening.title && <small>{resumeListening.title}</small>}
            </Button>
          )}
          {inlineAction !== 'recitation' && resumeRecitation && playback.startTutoring && (
            <Button
              variant="outline"
              className={css.choice}
              disabled={busy || working}
              onClick={() => void run(() => startResume('recitation'))}
            >
              <strong>{t('reciteResume').replace('{n}', String(resumeRecitation.index + 1))}</strong>
              {resumeRecitation.title && <small>{resumeRecitation.title}</small>}
            </Button>
          )}
          {course && (
            <article
              className={cx(css.continueCard, course.subject && css.subjectCard)}
              data-subject={course.subject ? normalizeSubjectKey(course.subject) : undefined}
            >
              <div className={css.between}>
                <small>
                  {t('contentCourses')}
                  {course.subject ? ` · ${t(course.subject)}` : ''}
                </small>
                <div className={css.filters}>
                  {course.subject && (
                    <Badge tone={subjectBadgeTone(course.subject)} size="sm">
                      {t(course.subject)}
                    </Badge>
                  )}
                  <Badge tone="accent" size="sm">{t('wbActive')}</Badge>
                </div>
              </div>
              <h2>{course.title}</h2>
              {course.audioTitles?.length ? (
                <small>{t('wbCourseAudio').replace('{n}', String(course.audioTitles.length))}</small>
              ) : null}
              {courseNeedsResultSync && (
                <p className={css.notice} role="status">{t('wbCourseResultsPending')}</p>
              )}
              {course.error && <p role="alert">{course.error}</p>}
              {course.warning && <p role="status">{course.warning}</p>}
              <div className={css.filters}>
                {inlineAction !== 'course' && (
                  <Button
                    variant="primary"
                    disabled={!available || busy}
                    onClick={() => void run(openPrimaryCourse)}
                  >
                    <IconPlayOutlineRegular />
                    {t('wbResume')}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!profileAvailable || busy}
                  onClick={() => void run(() => courseProgress(course.id, 'done'))}
                >
                  {t('wbCourseDone')}
                </Button>
                {playback.readResult && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={busy}
                    onClick={() => void run(async () => {
                      onSetCourseMessage('')
                      const { answers, cached } = classroomAnswersSchema.parse(
                        await playback.readResult!(sessionId, course.id),
                      )
                      onSetHomeResults(previous => ({ ...previous, [course.id]: answers }))
                      if (cached) onSetCourseMessage(t('contentCached'))
                    })}
                  >
                    {t('contentAnswers')}
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={!available || busy}
                  onClick={() => playback.draftTutoring(sessionId, tutoringPrompt(t, course))}
                >
                  {t('tutorCourseAction')}
                </Button>
              </div>
              {playback.readResult && !homeResults[course.id] && !courseNeedsResultSync && (
                <small>{t('wbCourseResultsHint')}</small>
              )}
              {courseMessage && <p role="status">{courseMessage}</p>}
              {homeResults[course.id] && (
                <div className={css.section}>
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'course', id: course.id } })}
                  >
                    {t('wbEvidence')}
                  </Button>
                  {homeResults[course.id]!.length === 0 && <p>{t('contentNoResults')}</p>}
                  {homeResults[course.id]!.map(answer => (
                    <div className={css.evidence} key={answer.id}>
                      <p>{answer.question}</p>
                      <small>
                        {t('contentAnswer')}: {Array.isArray(answer.answer) ? answer.answer.join(', ') : answer.answer}
                      </small>
                      <small>
                        {t('contentScore')}: {answer.grade ?? t('contentPending')}
                        {answer.feedback && ` · ${answer.feedback}`}
                      </small>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!available || busy}
                        onClick={() => playback.draftTutoring(sessionId, tutoringPrompt(t, course, answer))}
                      >
                        {t('tutorQuestionAction')}
                      </Button>
                    </div>
                  ))}
                </div>
              )}
            </article>
          )}
        </section>
      )}

      {Boolean(pendingCourses.length || preparingCourses.length) && (
        <section className={css.section}>
          <h3>{t('contentCourses')}</h3>
          {[...pendingCourses, ...preparingCourses].map(item => (
            <article
              key={item.id}
              className={cx(css.card, item.subject && css.subjectCard)}
              data-subject={item.subject ? normalizeSubjectKey(item.subject) : undefined}
            >
              <div className={css.between}>
                <strong>{item.title}</strong>
                <Badge
                  tone={item.status === 'failed' ? 'danger' : item.status === 'generating' ? 'accent' : 'neutral'}
                  size="sm"
                >
                  {t(item.status === 'ready' ? 'wbUnmarked' : COURSE_STATUS_KEYS[item.status])}
                </Badge>
              </div>
              {item.error && <p role="alert">{item.error}</p>}
              {item.warning && <p role="status">{item.warning}</p>}
              {item.status === 'unknown' || (item.status === 'failed' && !item.retryable) ? (
                <Button size="sm" variant="outline" onClick={() => showCourse(item.id)}>
                  {t('wbCourses')}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant={item.status === 'ready' ? 'primary' : 'outline'}
                  disabled={!available || busy}
                  onClick={() => void run(async () => {
                    if (await openOrPrepareCourse(item, playback, sessionId, t)) onRefresh()
                  })}
                >
                  {t(
                    item.status === 'ready'
                      ? 'wbStartCourse'
                      : item.status === 'failed'
                        ? 'contentRetryStep'
                        : 'openmaicQuery',
                  )}
                </Button>
              )}
            </article>
          ))}
        </section>
      )}

      {plan.length > 0 && (
        <section className={css.section}>
          <h3>{t('wbPlanTitle')}</h3>
          {plan.map(({ lesson, reason }) => {
            const subj = normalizeSubjectKey(lesson.subject)
            return (
              <article
                className={cx(css.card, subj !== 'other' && css.subjectCard)}
                data-subject={subj}
                key={lesson.id}
              >
                <div className={css.between}>
                  <small>
                    {lesson.textbook?.title} ·{' '}
                    {t(reason === 'assigned' ? 'wbAssigned' : reason === 'school' ? 'wbProgressSuggestionTitle' : 'wbNextLesson')}
                  </small>
                  {subj !== 'other' && (
                    <Badge tone={subjectBadgeTone(lesson.subject)} size="sm">
                      {t(subj)}
                    </Badge>
                  )}
                </div>
                <h2>{lesson.title}</h2>
                <div className={css.filters}>
                  <Button
                    variant="outline"
                    disabled={!profileAvailable || busy || working}
                    onClick={() => void run(() => practice(lesson, true))}
                  >
                    {t('wbStartLessonAction')}
                  </Button>
                  {lesson.selection?.kind === 'passage' && playback.openKnowledgeLesson && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        if (lesson.selection?.kind === 'passage') {
                          playback.openKnowledgeLesson?.(sessionId, lesson.selection.bookId, lesson.selection.lessonId)
                        }
                      }}
                    >
                      {t('wbMaterials')}
                    </Button>
                  )}
                  {lesson.textbook && profile && (
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={!profileAvailable || busy}
                      onClick={() => void run(async () => {
                        await playback.profileActions.update(sessionId, {
                          action: 'lesson-progress',
                          revision: profile.profile.revision,
                          id: lesson.id,
                          subject: lesson.subject,
                          state: 'done',
                        })
                        onRefresh()
                        playback.notify(t('wbSaved'), true)
                      })}
                    >
                      {t('wbLessonDone')}
                    </Button>
                  )}
                </div>
              </article>
            )
          })}
        </section>
      )}

      {workbooks.length > 0 && (
        <section className={css.section}>
          <h3>{t('wbSyncPractice')}</h3>
          {workbooks.map(row => (
            <Button
              key={row.id}
              className={css.choice}
              variant="outline"
              onClick={() => {
                if (row.selection?.kind !== 'passage') return
                requestKnowledgeLesson(sessionId, row.selection.bookId, row.selection.lessonId, undefined, true)
                playback.openKnowledge()
              }}
            >
              <strong>{row.title}</strong>
              <small>{t('wbSyncRemaining').replace('{n}', String(row.textbook?.remaining))}</small>
            </Button>
          ))}
        </section>
      )}

      {reviews.length > 0 && (
        <section className={css.section}>
          <h3>{t('wbDueMistakes').replace('{n}', String(reviews.length))}</h3>
          <Button
            variant="outline"
            onClick={() => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'cadence', period: 'daily' } })}
          >
            {t('cadDaily')}
          </Button>
        </section>
      )}

      {topic && (
        <section className={css.section}>
          <header className={css.between}>
            <h3>{t('wbTarget')}</h3>
            <small>{t('wbFromProfile')}</small>
          </header>
          <article
            className={cx(css.card, normalizeSubjectKey(topic.subject) !== 'other' && css.subjectCard)}
            data-subject={normalizeSubjectKey(topic.subject)}
          >
            {topic.lessonTitle !== topic.title && <small>{topic.lessonTitle}</small>}
            <div className={css.between}>
              <h2>{topic.title}</h2>
              {topic.activityKind && (
                <Badge tone="neutral" size="sm">{activityLabel(topic.activityKind, t)}</Badge>
              )}
            </div>
            <div className={css.filters}>
              {normalizeSubjectKey(topic.subject) !== 'other' && (
                <Badge tone={subjectBadgeTone(topic.subject)} size="sm">
                  {t(normalizeSubjectKey(topic.subject) as 'chinese' | 'math' | 'english')}
                </Badge>
              )}
              <Badge tone={statusTone(topic.status)} size="sm">{statusLabel(topic.status, t)}</Badge>
            </div>
            <p>
              {t(
                topic.audioOnlyUnknown
                  ? 'wbReasonAudioOnly'
                  : topic.status === 'weak'
                    ? 'wbReasonWeak'
                    : topic.status === 'assisted'
                      ? 'wbReasonAssisted'
                      : topic.status === 'review'
                        ? 'wbReasonReview'
                        : 'wbReasonUncertain',
              )}
            </p>
            {topic.prerequisites && topic.prerequisites.length > 0 && (
              <div className={css.section}>
                <small>
                  {t('wbPrereqTitle')}：
                  {topic.prerequisites.map(pre => `${pre.title}（${statusLabel(pre.status, t)}）`).join(' · ')}
                </small>
                {topic.prerequisites
                  .filter(pre => pre.selectable)
                  .slice(0, 1)
                  .map(pre => {
                    const prereqTopic = profile?.topics.find(item => item.id === pre.topicId)
                    return prereqTopic ? (
                      <Button
                        key={pre.topicId}
                        size="sm"
                        variant="ghost"
                        disabled={!profileAvailable || busy || working}
                        onClick={() => void run(() => practice(prereqTopic))}
                      >
                        {t('wbPrereqPractice')}：{pre.title}
                      </Button>
                    ) : null
                  })}
              </div>
            )}
            <div className={css.between}>
              {inlineAction !== 'practice' && (
                <Button
                  variant="outline"
                  disabled={!profileAvailable || busy || working}
                  onClick={() => void run(() => practice(topic))}
                >
                  {t('wbPractice')}
                </Button>
              )}
              <Button
                size="sm"
                variant="ghost"
                onClick={() => dispatch({ type: 'ENTER_PARENT', scope: { kind: 'topic', id: topic.id } })}
              >
                {t('wbEvidence')} · {topic.evidenceCount}
              </Button>
            </div>
          </article>
        </section>
      )}

      <section className={css.section}>
        <Button
          size="sm"
          variant="ghost"
          onClick={() => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'courses' } })}
        >
          {t('wbCourses')} · {lessons.length}
        </Button>
        {recentActivities.length > 0 && (
          <div className={css.section}>
            <small>{t('wbRecentActivities')}</small>
            {recentActivities.map(item => (
              <div className={css.between} key={item.id}>
                <small>{item.title}</small>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  onClick={() => void run(() => playback.profileActions.openSession(item.sessionId))}
                >
                  {t('wbOpenSession')}
                </Button>
              </div>
            ))}
          </div>
        )}
        {!data && courseResourceStatus !== 'failed' && courseResourceStatus !== 'live' && loadingFallback}
      </section>

      {profile?.cadence && (
        <CadenceStrip
          data={profile.cadence}
          open={(period: CadencePeriod) => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'cadence', period } })}
          t={t}
        />
      )}

      <section className={css.section}>
        <h3>{t('wbSelf')}</h3>
        <div className={css.exploreGrid}>
          {inlineAction !== 'library' && (
            <Button
              variant="outline"
              className={css.choice}
              onClick={() => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'library' } })}
            >
              <span>
                <IconLayersOutlineRegular /> {t('wbLibrary')}
              </span>
              <small>{t('wbMaterials')}</small>
            </Button>
          )}
          {openExams && (
            <Button variant="outline" className={css.choice} onClick={() => openExams()}>
              <strong>{t('wbExams')}</strong>
              <small>{t('wbExamsHelp')}</small>
            </Button>
          )}
          {openReadingLibrary && (
            <Button variant="outline" className={css.choice} onClick={() => openReadingLibrary()}>
              <strong>{t('wbReadingShort')}</strong>
              <small>{t('cadChineseOpenLibrary')}</small>
            </Button>
          )}
        </div>
      </section>
    </div>
  )
}
