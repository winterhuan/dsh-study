/** Learner/Parent mode top chrome, overlay back bar, primary learner tabs, and practice draft bars. */
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { LearnerTab, OverlayFrame, WorkbenchNavAction, WorkbenchNavState } from '../workbench-nav.ts'
import { Badge } from '../design-system/components/Badge.tsx'
import { cx } from '../design-system/components/cx.ts'
import type { Translate } from '../locales.ts'
import css from '../workbench.module.css'

export interface WorkbenchHeaderProps {
  nav: WorkbenchNavState
  overlay: OverlayFrame | undefined
  isParent: boolean
  isPracticeTop: boolean
  learnerName: string | undefined
  learnerGrade: string | undefined
  notebookTabLabel: string
  pendingRewardsCount: number
  error: string
  resumeFailed: boolean
  onClearError: () => void
  dispatch: (action: WorkbenchNavAction) => void
  t: Translate
}

/** Unified header shell separating Learner focus navigation from Parent review mode. */
export function WorkbenchHeader({
  nav,
  overlay,
  isParent,
  isPracticeTop,
  learnerName,
  learnerGrade,
  notebookTabLabel,
  pendingRewardsCount,
  error,
  resumeFailed,
  onClearError,
  dispatch,
  t,
}: WorkbenchHeaderProps) {
  const primaryTabs: ReadonlyArray<{ tab: LearnerTab; label: string; badge?: number }> = [
    { tab: 'today', label: t('wbTabToday') },
    { tab: 'notebooks', label: notebookTabLabel },
    { tab: 'rewards', label: t('wbTabRewards'), ...(pendingRewardsCount > 0 ? { badge: pendingRewardsCount } : {}) },
  ]

  const act = (action: WorkbenchNavAction) => {
    onClearError()
    dispatch(action)
  }

  return (
    <>
      {!isParent ? (
        <header className={css.topBar}>
          <div className={css.identityRow}>
            <h2>{learnerName || t('wbLearner')}</h2>
            {learnerGrade && <small className={css.gradePill}>{learnerGrade}</small>}
          </div>
          <Button
            size="sm"
            variant="ghost"
            aria-label={t('wbProfile')}
            onClick={() => act({ type: 'ENTER_PARENT', scope: null })}
          >
            {t('wbParentEntry')}
          </Button>
        </header>
      ) : (
        <header className={cx(css.topBar, css.topBarParent)} data-study-parent-header="">
          <div className={css.identityRow}>
            <Badge tone="parent" size="sm">{t('wbParentMode')}</Badge>
            <h2>{learnerName || t('wbLearner')}</h2>
          </div>
          <div className={css.filters}>
            <Button size="sm" variant="ghost" onClick={() => act({ type: 'POP_BACK' })}>
              {t('wbBack')}
            </Button>
            <Button size="sm" variant="outline" onClick={() => act({ type: 'EXIT_PARENT' })}>
              {t('wbExitParent')}
            </Button>
          </div>
        </header>
      )}

      {!isParent && overlay && (
        <header className={css.header}>
          <Button size="sm" variant="ghost" onClick={() => act({ type: 'POP_BACK' })}>
            {t('wbBack')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => act({ type: 'GO_TODAY' })}>
            {t('wbHome')}
          </Button>
        </header>
      )}

      {!isParent && !overlay && (
        <nav className={css.primaryTabs} aria-label={t('wbNavLabel')}>
          {primaryTabs.map(item => (
            <button
              key={item.tab}
              type="button"
              className={cx(css.primaryTab, nav.learnerTab === item.tab && css.primaryTabActive)}
              aria-current={nav.learnerTab === item.tab ? 'page' : undefined}
              onClick={() => act({ type: 'SWITCH_LEARNER_TAB', tab: item.tab })}
            >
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
            <Button size="sm" variant="primary" onClick={() => dispatch({ type: 'RESUME_PRACTICE' })}>
              {t('wbDraftResume')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => dispatch({ type: 'FINISH_PRACTICE' })}>
              {t('wbDraftDiscard')}
            </Button>
          </div>
        </div>
      )}

      {nav.pendingPracticeSwitch && (
        <div
          className={cx(css.draftBar, css.draftBarWarn)}
          role="alertdialog"
          aria-label={t('wbPracticeSwitchTitle')}
        >
          <div className={css.section}>
            <strong>{t('wbPracticeSwitchTitle')}</strong>
            <small>{t('wbPracticeSwitchBody')}</small>
            <div className={css.filters}>
              <Button
                size="sm"
                variant="primary"
                onClick={() => dispatch({ type: 'CONFIRM_PRACTICE_SWITCH', choice: 'keep' })}
              >
                {t('wbPracticeSwitchKeep')}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => dispatch({ type: 'CONFIRM_PRACTICE_SWITCH', choice: 'replace' })}
              >
                {t('wbPracticeSwitchConfirm')}
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => dispatch({ type: 'CONFIRM_PRACTICE_SWITCH', choice: 'cancel' })}
              >
                {t('wbPracticeSwitchCancel')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className={css.notice} role="alert">
          {error}
          {resumeFailed && (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => dispatch({ type: 'PUSH_OVERLAY', frame: { kind: 'library' } })}
            >
              {t('wbLibrary')}
            </Button>
          )}
        </div>
      )}
    </>
  )
}
