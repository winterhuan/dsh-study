/** Daily evening, weekend weekly and month-end spaced-review panel derived automatically from Study records. */
import { useState } from 'react'
import { Button, SegmentedControl } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type {
  CadenceCheckIn,
  CadenceCommand,
  CadenceLessonItem,
  CadenceMistakeItem,
  CadencePaperRequest,
  CadencePeriod,
  CadenceView,
  ExamVersionReceipt,
  RetentionStage,
  StudentSessionId,
  TutoringSelection,
} from '../types.ts'
import type { Translate } from './locales.ts'
import { statusLabel } from './learning-profile.tsx'
import css from './workbench.module.css'

/** Remote actions owned by the Student sidebar for cadence check-ins and review paper creation. */
export interface CadenceActions {
  command(sessionId: StudentSessionId, command: CadenceCommand): Promise<{ checkIn: CadenceCheckIn }>
  createPaper(sessionId: StudentSessionId, request: CadencePaperRequest): Promise<ExamVersionReceipt>
  openExamVersion?(sessionId: StudentSessionId, versionId: string): void
}

const PERIOD_TITLE_KEYS: Record<CadencePeriod, Parameters<Translate>[0]> = {
  daily: 'cadDaily',
  weekly: 'cadWeekly',
  monthly: 'cadMonthly',
}

const STAGE_KEYS: Record<RetentionStage, Parameters<Translate>[0]> = {
  new: 'cadStageNew',
  daily: 'cadStageDaily',
  weekly: 'cadStageWeekly',
  monthly: 'cadStageMonthly',
}

const SOURCE_KEYS = {
  evidence: 'cadSourceEvidence',
  due: 'cadSourceDue',
} as const

function percentOf(done: number, total: number): number {
  return total > 0 ? Math.round((done / total) * 100) : 0
}

/** Full daily/weekly/monthly spaced-review panel with practice launchers and instant review paper builder. */
export function CadencePanel({ sessionId, data, initialPeriod, actions, onPractice, onOpenLesson, onOpenNotebooks, onRefresh, notify, t, busy: parentBusy }: {
  sessionId: StudentSessionId
  data: CadenceView
  initialPeriod?: CadencePeriod
  actions?: CadenceActions
  onPractice(selection: TutoringSelection): Promise<void>
  onOpenLesson?(bookId: string, lessonId: string): void
  onOpenNotebooks?(): void
  onRefresh(): void
  notify(message: string, success: boolean): void
  t: Translate
  busy: boolean
}) {
  const [period, setPeriod] = useState<CadencePeriod>(initialPeriod ?? data.recommendedPeriod)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')

  const current = data.periods[period]
  const pct = percentOf(current.doneItems, current.totalItems)
  const disabled = working || parentBusy

  async function runAction(fn: () => Promise<void>) {
    if (working) return
    setWorking(true)
    setError('')
    try {
      await fn()
      onRefresh()
    } catch (reason) {
      const msg = reason instanceof Error ? reason.message : t('menuUnavailable')
      setError(msg)
      notify(msg, false)
    } finally {
      setWorking(false)
    }
  }

  async function handleToggleDone(itemKind: 'lesson' | 'mistake', itemKey: string, done: boolean) {
    if (!actions) return
    await runAction(async () => {
      await actions.command(sessionId, {
        action: 'complete-item',
        period: current.period,
        windowKey: current.windowKey,
        itemKind,
        itemKey,
        done,
      })
    })
  }

  async function handleCreatePaper(subject: 'math' | 'chinese' | 'english') {
    if (!actions) return
    await runAction(async () => {
      await actions.createPaper(sessionId, {
        period: current.period,
        windowKey: current.windowKey,
        subject,
        requestId: crypto.randomUUID(),
        paperId: crypto.randomUUID(),
        firstMode: 'online',
        maxQuestions: 15,
      })
      notify(t('cadPaperCreated'), true)
    })
  }

  const notebookTotal = current.notebookDue.english + current.notebookDue.chinese + current.notebookDue.math

  return <div className={css.stack} aria-label={t('cadTitle')}>
    <header className={css.section}>
      <div className={css.between}>
        <h2>{t('cadTitle')}</h2>
        <span className={css.badge}>{current.fromDate === current.toDate ? current.fromDate : `${current.fromDate} – ${current.toDate}`}</span>
      </div>
      <small>{t('cadSubtitle')}</small>
      <SegmentedControl
        id="cadence-period"
        label={t('cadTitle')}
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'daily', label: t('cadDaily') },
          { value: 'weekly', label: t('cadWeekly') },
          { value: 'monthly', label: t('cadMonthly') },
        ]}
      />
    </header>

    {error && <div className={css.notice} role="alert">{error}</div>}

    <article className={css.card}>
      <div className={css.between}>
        <strong>{t(PERIOD_TITLE_KEYS[period])}</strong>
        <span className={`${css.badge} ${pct === 100 && current.totalItems > 0 ? css.badgeSuccess : css.badgeInfo}`}>
          {t('cadProgress').replace('{done}', String(current.doneItems)).replace('{total}', String(current.totalItems))}
        </span>
      </div>
      <div className={css.cadenceBar} role="progressbar" aria-label={t(PERIOD_TITLE_KEYS[period])} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <span style={{ width: `${pct}%` }} />
      </div>
    </article>

    <section className={css.section} aria-label={t('cadLessonsTitle')}>
      <div className={css.between}>
        <h3>{t('cadLessonsTitle')}</h3>
        <span className={css.badge}>{current.lessons.length}</span>
      </div>
      {!current.lessons.length ? <p className={css.notice}>{t('cadLessonsEmpty')}</p> : current.lessons.map((item: CadenceLessonItem) => <article
        key={item.key}
        className={css.topicCard}
        data-tone={item.reviewedInWindow ? 'success' : item.status === 'weak' ? 'error' : item.due ? 'warn' : 'info'}
      >
        <div className={css.between}>
          <strong>{item.lessonTitle}</strong>
          <span className={`${css.badge} ${item.reviewedInWindow ? css.badgeSuccess : ''}`}>
            {item.reviewedInWindow ? t('cadReviewedAuto') : t(STAGE_KEYS[item.retentionStage])}
          </span>
        </div>
        <small>{item.bookTitle} · {statusLabel(item.status, t)}{item.workbookReadyPages > 0 ? ` · ${t('cadWorkbookReady').replace('{n}', String(item.workbookReadyPages))}` : ''}</small>
        <div className={css.evidenceMeta}>
          {item.sources.map(src => <span key={src} className={css.badge}>{t(SOURCE_KEYS[src])}</span>)}
        </div>
        <div className={css.filters}>
          {item.selection && <Button size="sm" variant="primary" disabled={disabled} onClick={() => void runAction(() => onPractice(item.selection!))}>{t('wbPractice')}</Button>}
          {onOpenLesson && <Button size="sm" variant="outline" disabled={disabled} onClick={() => onOpenLesson(item.bookId, item.lessonId)}>{t('cadOpenLesson')}</Button>}
          {actions && <Button size="sm" variant="ghost" disabled={disabled} onClick={() => void handleToggleDone('lesson', item.key, !item.manualDone)}>
            {t(item.manualDone ? 'cadMarkedDone' : 'cadMarkDone')}
          </Button>}
        </div>
      </article>)}
    </section>

    <section className={css.section} aria-label={t('cadMistakesTitle')}>
      <div className={css.between}>
        <h3>{t('cadMistakesTitle')}</h3>
        <span className={css.badge}>{current.mistakes.length}</span>
      </div>
      {!current.mistakes.length ? <p className={css.muted}>{t('cadMistakesEmpty')}</p> : current.mistakes.map((item: CadenceMistakeItem) => <article
        key={item.mistakeId}
        className={css.topicCard}
        data-tone={item.reviewedInWindow ? 'success' : item.status === 'weak' ? 'error' : 'warn'}
      >
        <div className={css.between}>
          <small>{item.sourceTitle}{item.number ? ` · ${item.number}` : ''}</small>
          <span className={`${css.badge} ${item.reviewedInWindow ? css.badgeSuccess : css.badgeWarn}`}>
            {item.reviewedInWindow ? t('cadReviewedAuto') : statusLabel(item.status, t)}
          </span>
        </div>
        <p>{item.stemExcerpt}</p>
        <div className={css.filters}>
          <Button size="sm" variant="outline" disabled={disabled} onClick={() => void runAction(() => onPractice({ kind: 'mistake', mistakeId: item.mistakeId, revision: item.revision }))}>{t('cadRedoMistake')}</Button>
          {actions && <Button size="sm" variant="ghost" disabled={disabled} onClick={() => void handleToggleDone('mistake', item.mistakeId, !item.manualDone)}>
            {t(item.manualDone ? 'cadMarkedDone' : 'cadMarkDone')}
          </Button>}
        </div>
      </article>)}
    </section>

    {notebookTotal > 0 && onOpenNotebooks && <article className={css.card}>
      <div className={css.between}>
        <strong>{t('cadNotebooksTitle')}</strong>
        <Button size="sm" variant="outline" onClick={onOpenNotebooks}>{t('cadNotebooksOpen')}</Button>
      </div>
      <small>
        {[
          current.notebookDue.english > 0 ? `${t('wordbookTabEnglish')} ${current.notebookDue.english}` : '',
          current.notebookDue.chinese > 0 ? `${t('wordbookTabChinese')} ${current.notebookDue.chinese}` : '',
          current.notebookDue.math > 0 ? `${t('wordbookTabMath')} ${current.notebookDue.math}` : '',
        ].filter(Boolean).join(' · ')}
      </small>
    </article>}

    {actions && <article className={css.card} aria-label={t('cadPaperTitle')}>
      <h3>{t('cadPaperTitle')}</h3>
      <small>{t('cadPaperHelp')}</small>
      <div className={css.filters}>
        {(['math', 'chinese', 'english'] as const).map(subj => {
          const available = current.availablePaperQuestions[subj]
          return <Button
            key={subj}
            size="sm"
            variant="outline"
            disabled={disabled || available === 0}
            onClick={() => void handleCreatePaper(subj)}
          >
            {t('cadPaperCreate').replace('{subject}', t(subj)).replace('{n}', String(available))}
          </Button>
        })}
      </div>
      {current.examVersionIds.length > 0 && actions.openExamVersion && <div className={css.section}>
        <small>{t('cadPaperExisting')}</small>
        <div className={css.filters}>
          {current.examVersionIds.map((vid, idx) => <Button key={vid} size="sm" variant="ghost" onClick={() => actions.openExamVersion!(sessionId, vid)}>
            {t('cadPaperOpen').replace('{n}', String(idx + 1))}
          </Button>)}
        </div>
      </div>}
    </article>}
  </div>
}
