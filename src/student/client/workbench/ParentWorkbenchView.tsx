/** Separated Parent perspective container wrapping session summary, exam todos, and LearningProfile. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { StudentSessionId } from '../../types.ts'
import type { LearningProfileView, LearningTopic } from '../../profile/schema.ts'
import type { TtsReply, TtsRequest } from '../../tts/config.ts'
import type { RenderExplainerMp4Reply, RenderExplainerMp4Request } from '../../video/schema.ts'
import { LearningProfile, type ProfileActions } from '../learning-profile.tsx'
import { requestKnowledgeSection } from '../knowledge-intent.ts'
import type { WorkbenchNavAction, WorkbenchNavState } from '../workbench-nav.ts'
import { Badge } from '../design-system/components/Badge.tsx'
import type { Translate } from '../locales.ts'
import css from '../workbench.module.css'

export interface ParentWorkbenchViewProps {
  sessionId: StudentSessionId
  nav: WorkbenchNavState
  profile: LearningProfileView | undefined
  profileAvailable: boolean
  topicId: string
  evidenceCourseId: string
  evidenceId: string
  profileActions: ProfileActions
  openKnowledge: () => void
  openKnowledgeLesson?: ((sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string) => void) | undefined
  openExams?: (() => void) | undefined
  openExamAttempt?: ((sessionId: StudentSessionId, attemptId: string) => void) | undefined
  openMistakes: () => void
  openManageBooks: () => void
  synthesizeSpeech?: ((sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined
  exportExplainerMp4?: ((sessionId: StudentSessionId, request: RenderExplainerMp4Request, signal: AbortSignal) => Promise<RenderExplainerMp4Reply>) | undefined
  practice: (topic: LearningTopic) => Promise<void>
  showCourse: (id: string) => void
  notify: (message: string, success: boolean) => void
  dispatch: (action: WorkbenchNavAction) => void
  t: Translate
}

/** Parent-mode dossier surface with warm amber visual separation and quick review queues. */
export function ParentWorkbenchView({
  sessionId,
  nav,
  profile,
  profileAvailable,
  topicId,
  evidenceCourseId,
  evidenceId,
  profileActions,
  openKnowledge,
  openKnowledgeLesson,
  openExams,
  openExamAttempt,
  openMistakes,
  openManageBooks,
  synthesizeSpeech,
  exportExplainerMp4,
  practice,
  showCourse,
  notify,
  dispatch,
  t,
}: ParentWorkbenchViewProps) {
  const summary = profile?.sessionSummary
  const awaitingExams = profile?.examSummary?.awaitingReview ?? []

  return (
    <div className={css.stack} data-study-parent-view="">
      <p className={css.parentBanner}>{t('wbParentBanner')}</p>

      {summary && summary.total > 0 && (
        <article className={css.card} aria-label={t('wbSessionSummaryTitle')}>
          <div className={css.between}>
            <strong>{t('wbSessionSummaryTitle')}</strong>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => dispatch({ type: 'ENTER_PARENT', scope: null, focusRecords: true })}
            >
              {t('wbRecords')}
            </Button>
          </div>
          <small className="study-tabular">
            {t('wbSessionSummaryStats')
              .replace('{total}', String(summary.total))
              .replace('{ind}', String(summary.independent))
              .replace('{ast}', String(summary.assisted))
              .replace('{weak}', String(summary.incorrect))
              .replace('{pending}', String(summary.pending))}
          </small>
        </article>
      )}

      {awaitingExams.length > 0 && (
        <section className={css.section} aria-label={t('wbExamTodoTitle')}>
          <header className={css.between}>
            <h3>{t('wbExamTodoTitle')}</h3>
            {openExams && (
              <Button size="sm" variant="ghost" onClick={() => openExams()}>
                {t('wbExams')}
              </Button>
            )}
          </header>
          {awaitingExams.slice(0, 2).map(item => (
            <article className={css.card} key={item.attemptId}>
              <div className={css.between}>
                <strong>{item.title}</strong>
                <Badge tone={item.state === 'awaiting-pages' ? 'warn' : 'parent'} size="sm">
                  {t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview')}
                </Badge>
              </div>
              {openExamAttempt && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => openExamAttempt(item.sourceSessionId, item.attemptId)}
                >
                  {t(item.state === 'awaiting-pages' ? 'wbExamAwaitingPages' : 'wbExamReview')}
                </Button>
              )}
            </article>
          ))}
        </section>
      )}

      <LearningProfile
        sessionId={sessionId}
        recordsEntry={nav.recordsEntry}
        setFilters={filters => dispatch({ type: 'SET_EVIDENCE_FILTERS', filters })}
        data={profile}
        available={profileAvailable}
        actions={profileActions}
        topicId={topicId}
        courseId={evidenceCourseId}
        evidenceId={evidenceId}
        selectTopic={id => dispatch({ type: 'SET_EVIDENCE_SCOPE', scope: id ? { kind: 'topic', id } : null })}
        page={nav.evidencePage}
        setPage={nextPage => dispatch({ type: 'SET_EVIDENCE_PAGE', page: nextPage })}
        openBank={target => {
          requestKnowledgeSection('bank', { sessionId, ...target })
          openKnowledge()
        }}
        practice={practice}
        openCourse={showCourse}
        {...(openExams ? { openExams } : {})}
        {...(openExamAttempt ? { openExamAttempt } : {})}
        openMistakes={openMistakes}
        openManageBooks={openManageBooks}
        {...(openKnowledgeLesson ? { openKnowledgeLesson } : {})}
        openRewards={() => dispatch({ type: 'SWITCH_LEARNER_TAB', tab: 'rewards' })}
        synthesizeSpeech={synthesizeSpeech}
        exportExplainerMp4={exportExplainerMp4}
        notify={notify}
        t={t}
      />
    </div>
  )
}
