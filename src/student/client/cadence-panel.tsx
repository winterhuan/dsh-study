/** Daily evening, weekend weekly and month-end spaced-review panel with Math depth, English streak, and Chinese reading volume. */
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
  EnglishTouch,
  ExamVersionReceipt,
  MathMasteryItem,
  MathMasteryStage,
  MistakeExamRequest,
  ReadingCategory,
  ReadingEntry,
  ReadingGenre,
  RetentionStage,
  StudentSessionId,
  TutoringSelection,
} from '../types.ts'
import { READING_GENRES } from '../reading/schema.ts'
import { buildBookChatPrompt, buildGenreReadingPrompt, categoryToGenre } from '../reading/parse.ts'
import type { Translate } from './locales.ts'
import { statusLabel } from './learning-profile.tsx'
import css from './workbench.module.css'

/** Remote actions owned by the Student sidebar for cadence check-ins, reading logs, and paper creation. */
export interface CadenceActions {
  command(sessionId: StudentSessionId, command: CadenceCommand): Promise<{ checkIn?: CadenceCheckIn; englishTouch?: EnglishTouch; reading?: ReadingEntry; removed?: boolean }>
  createPaper(sessionId: StudentSessionId, request: CadencePaperRequest): Promise<ExamVersionReceipt>
  createMathVariantPaper?(sessionId: StudentSessionId, request: MistakeExamRequest): Promise<ExamVersionReceipt>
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

const MATH_STAGE_KEYS: Record<MathMasteryStage, Parameters<Translate>[0]> = {
  uncorrected: 'cadMathUncorrected',
  redone: 'cadMathRedone',
  mastered: 'cadMathMastered',
  rechecked: 'cadMathRechecked',
}

const READING_CAT_KEYS: Record<ReadingCategory, Parameters<Translate>[0]> = {
  book: 'cadChineseCatBook',
  story: 'cadChineseCatStory',
  science: 'cadChineseCatScience',
  poem: 'cadChineseCatPoem',
  workbook: 'cadChineseCatWorkbook',
}

const READING_GENRE_KEYS: Record<ReadingGenre, Parameters<Translate>[0]> = {
  story: 'cadChineseGenreStory',
  science: 'cadChineseGenreScience',
  fable: 'cadChineseGenreFable',
  poem: 'cadChineseGenrePoem',
  info: 'cadChineseGenreInfo',
}

const SOURCE_KEYS = {
  evidence: 'cadSourceEvidence',
  due: 'cadSourceDue',
} as const

function percentOf(done: number, total: number): number {
  return total > 0 ? Math.round((done / total) * 100) : 0
}

/** Full daily/weekly/monthly spaced-review panel with discipline trackers (Math depth, English daily streak, Chinese reading volume). */
export function CadencePanel({ sessionId, data, learnerGrade, initialPeriod, actions, onPractice, onOpenLesson, onOpenReadingLibrary, onOpenNotebooks, onDraftTutor, onRefresh, notify, t, busy: parentBusy }: {
  sessionId: StudentSessionId
  data: CadenceView
  learnerGrade?: string
  initialPeriod?: CadencePeriod
  actions?: CadenceActions
  onPractice(selection: TutoringSelection): Promise<void>
  onOpenLesson?(bookId: string, lessonId: string): void
  onOpenReadingLibrary?(): void
  onOpenNotebooks?(tab?: 'english' | 'chinese' | 'math'): void
  onDraftTutor?(prompt: string): void
  onRefresh(): void
  notify(message: string, success: boolean): void
  t: Translate
  busy: boolean
}) {
  const [period, setPeriod] = useState<CadencePeriod>(initialPeriod ?? data.recommendedPeriod)
  const [working, setWorking] = useState(false)
  const [error, setError] = useState('')
  const [readTitle, setReadTitle] = useState('')
  const [readCategory, setReadCategory] = useState<ReadingCategory>('book')
  const [readPages, setReadPages] = useState('')
  const [readChars, setReadChars] = useState('')
  const [readContent, setReadContent] = useState('')
  const [readNote, setReadNote] = useState('')

  const current = data.periods[period]
  const pct = percentOf(current.doneItems, current.totalItems)
  const disabled = working || parentBusy
  const { math, english, chinese } = data.disciplines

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

  async function handleCreateMathVariantPaper() {
    if (!actions?.createMathVariantPaper || !math.focusItems.length) return
    await runAction(async () => {
      await actions.createMathVariantPaper!(sessionId, {
        requestId: crypto.randomUUID(),
        paperId: crypto.randomUUID(),
        title: `${t('cadMathVariantPaper')} · ${data.todayKey}`,
        mode: 'variant',
        firstMode: 'online',
        rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
        mistakeIds: math.focusItems.slice(0, 6).map(item => item.mistakeId),
        pointsPerQuestion: 10,
      })
      notify(t('cadMathVariantCreated'), true)
    })
  }

  async function handleEnglishTouch() {
    if (!actions) return
    await runAction(async () => {
      await actions.command(sessionId, {
        action: 'english-touch',
        date: data.todayKey,
        kind: 'listening',
      })
      notify(t('cadEnglishTouchSaved'), true)
    })
  }

  async function handleMarkPassageRead(passage: { sourceKey: string; title: string; chars: number }) {
    if (!actions) return
    await runAction(async () => {
      await actions.command(sessionId, {
        action: 'log-reading',
        date: data.todayKey,
        title: passage.title,
        category: 'workbook',
        chars: passage.chars,
        pages: 1,
        sourceKey: passage.sourceKey,
      })
      notify(t('cadChineseReadingSaved'), true)
    })
  }

  async function handleAddReading() {
    if (!actions || !readTitle.trim()) return
    const pagesNum = readPages.trim() ? Math.max(0, Math.min(5000, Math.floor(Number(readPages)))) : 0
    const charsNum = readChars.trim() ? Math.max(0, Math.min(500_000, Math.floor(Number(readChars)))) : undefined
    await runAction(async () => {
      await actions.command(sessionId, {
        action: 'log-reading',
        date: data.todayKey,
        title: readTitle.trim(),
        category: readCategory,
        ...(charsNum !== undefined && Number.isFinite(charsNum) ? { chars: charsNum } : {}),
        ...(Number.isFinite(pagesNum) && pagesNum > 0 ? { pages: pagesNum } : {}),
        ...(readContent.trim() ? { content: readContent.trim() } : {}),
        ...(readNote.trim() ? { note: readNote.trim() } : {}),
      })
      setReadTitle('')
      setReadPages('')
      setReadChars('')
      setReadContent('')
      setReadNote('')
      notify(t('cadChineseReadingSaved'), true)
    })
  }

  async function handleRemoveReading(id: string) {
    if (!actions) return
    await runAction(async () => {
      await actions.command(sessionId, { action: 'remove-reading', id })
      notify(t('cadChineseReadingRemoved'), true)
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

    {/* English: Daily continuity ("勤") */}
    <article className={css.card} aria-label={t('cadEnglishTitle')}>
      <div className={css.between}>
        <h3>{t('cadEnglishTitle')}</h3>
        <span className={`${css.badge} ${english.todayDone ? css.badgeSuccess : (english.gapDays ?? 0) >= 2 ? css.badgeError : css.badgeInfo}`}>
          {english.todayDone
            ? t('cadEnglishTodayDone').replace('{n}', String(english.streakDays))
            : english.gapDays !== null && english.gapDays >= 2
              ? t('cadEnglishGapWarn').replace('{n}', String(english.gapDays))
              : english.streakDays > 0
                ? t('cadEnglishTodayTodo').replace('{n}', String(english.streakDays))
                : t('cadEnglishNever')}
        </span>
      </div>
      <small>{t('cadEnglishSubtitle')}</small>
      <div className={css.streakRow} aria-label={t('cadEnglishTitle')}>
        {english.recentDays.map(dot => <div key={dot.date} className={css.streakDay}>
          <span className={css.streakDot} data-done={dot.done ? 'true' : 'false'} />
          <small>{dot.date.slice(5)}</small>
        </div>)}
      </div>
      <div className={css.filters}>
        {actions && !english.todayDone && <Button size="sm" variant="primary" disabled={disabled} onClick={() => void handleEnglishTouch()}>{t('cadEnglishTouchBtn')}</Button>}
        {english.dueVocabCount > 0 && onOpenNotebooks && <Button size="sm" variant="outline" disabled={disabled} onClick={() => onOpenNotebooks('english')}>{t('cadEnglishGoVocab').replace('{n}', String(english.dueVocabCount))}</Button>}
        {english.recommendedLesson && onOpenLesson && <Button size="sm" variant="outline" disabled={disabled} onClick={() => onOpenLesson(english.recommendedLesson!.bookId, english.recommendedLesson!.lessonId)}>{t('cadEnglishGoLesson').replace('{title}', english.recommendedLesson.title)}</Button>}
      </div>
    </article>

    {/* Math: Depth & transfer-variant mastery ("透") */}
    <article className={css.card} aria-label={t('cadMathTitle')}>
      <div className={css.between}>
        <h3>{t('cadMathTitle')}</h3>
        {actions?.createMathVariantPaper && math.focusItems.length > 0 && <Button size="sm" variant="outline" disabled={disabled} onClick={() => void handleCreateMathVariantPaper()}>{t('cadMathVariantPaper')}</Button>}
      </div>
      <small>{t('cadMathSubtitle')}</small>
      <div className={css.statGrid}>
        <div className={css.statTile}><strong>{math.uncorrected}</strong><small>{t('cadMathUncorrected')}</small></div>
        <div className={css.statTile}><strong>{math.redoneAwaitingVariant}</strong><small>{t('cadMathRedone')}</small></div>
        <div className={css.statTile}><strong>{math.mastered + math.rechecked}</strong><small>{t('cadMathMastered')}</small></div>
      </div>
      {!math.focusItems.length ? <small>{t('cadMathAllClear')}</small> : math.focusItems.slice(0, 4).map((item: MathMasteryItem) => <div key={item.mistakeId} className={css.topicCard} data-tone={item.stage === 'redone' ? 'warn' : 'error'}>
        <div className={css.between}>
          <small>{item.sourceTitle}{item.number ? ` · ${item.number}` : ''}</small>
          <span className={`${css.badge} ${item.stage === 'redone' ? css.badgeWarn : css.badgeError}`}>{t(MATH_STAGE_KEYS[item.stage])}</span>
        </div>
        <p>{item.stemExcerpt}</p>
        <div className={css.filters}>
          <Button size="sm" variant="outline" disabled={disabled} onClick={() => void runAction(() => onPractice({ kind: 'mistake', mistakeId: item.mistakeId, revision: item.revision }))}>{t('cadMathRedoAndVariant')}</Button>
        </div>
      </div>)}
    </article>

    {/* Chinese: Reading volume accumulation & expansion ("堆") */}
    <article className={css.card} aria-label={t('cadChineseTitle')}>
      <div className={css.between}>
        <h3>{t('cadChineseTitle')}</h3>
        <span className={`${css.badge} ${chinese.todayCount > 0 ? css.badgeSuccess : css.badgeInfo}`}>{t('cadChinesePill').replace('{n}', String(chinese.monthCount))}</span>
      </div>
      <small>{t('cadChineseSubtitle')}</small>
      <small>{t('cadChineseStats')
        .replace('{wk}', String(chinese.weekCount))
        .replace('{wkChars}', String(chinese.weekChars))
        .replace('{mo}', String(chinese.monthCount))
        .replace('{total}', String(chinese.totalCount))
        .replace('{totalChars}', String(chinese.totalChars))}</small>
      {chinese.workbookPassageTotal > 0 && <small>{t('cadChineseWbProgress').replace('{read}', String(chinese.workbookPassageRead)).replace('{total}', String(chinese.workbookPassageTotal))}</small>}
      <small>{t('cadChineseShelfStats')
        .replace('{reading}', String(chinese.booksReading ?? 0))
        .replace('{finished}', String(chinese.booksFinished ?? 0))
        .replace('{priv}', String(chinese.libraryPassageCount ?? 0))}</small>

      <div className={css.section}>
        <small>{t('cadChineseGenreBalance').replace('{genre}', t(READING_GENRE_KEYS[chinese.leastReadGenre ?? 'science']))}</small>
        <div className={css.filters}>
          {READING_GENRES.map(genre => (
            <span key={genre} className={`${css.badge} ${genre === (chinese.leastReadGenre ?? 'science') ? css.badgeWarn : ''}`}>
              {t(READING_GENRE_KEYS[genre])} {chinese.genreCounts?.[genre] ?? 0}
            </span>
          ))}
        </div>
      </div>

      {(chinese.activeBooks ?? []).length > 0 && <div className={css.section}>
        {(chinese.activeBooks ?? []).slice(0, 2).map(book => <div key={book.id} className={css.between}>
          <span>{book.title} · <small>{t('cadChineseBookProgress').replace('{cur}', String(book.currentPage)).replace('{total}', String(book.totalPages))}</small></span>
          {onDraftTutor && <Button size="sm" variant="ghost" disabled={disabled} onClick={() => onDraftTutor(buildBookChatPrompt(book.title, book.genre, learnerGrade, { currentPage: book.currentPage, totalPages: book.totalPages }))}>{t('cadChineseBookChat')}</Button>}
        </div>)}
      </div>}

      {chinese.recommendedPassages.length > 0 && <div className={css.section}>
        <strong>{t('cadChineseTodayPick')}</strong>
        {chinese.recommendedPassages.slice(0, 3).map(passage => <details key={passage.sourceKey} className={css.readingFold}>
          <summary>{t('cadChinesePassageMeta').replace('{title}', passage.title).replace('{n}', String(passage.chars))}</summary>
          <div className={css.readingFoldBody}>
            <small>{t('cadChinesePassageSource').replace('{lesson}', passage.lessonTitle).replace('{page}', String(passage.pageNumber))}</small>
            <p>{passage.content}</p>
            <div className={css.filters}>
              {actions && <Button size="sm" variant="primary" disabled={disabled} onClick={() => void handleMarkPassageRead(passage)}>{t('cadChineseMarkRead')}</Button>}
              {onDraftTutor && <Button size="sm" variant="outline" disabled={disabled} onClick={() => onDraftTutor(buildBookChatPrompt(passage.title, categoryToGenre('workbook', passage.title), learnerGrade))}>{t('cadChineseDiscuss')}</Button>}
            </div>
          </div>
        </details>)}
      </div>}

      <div className={css.filters}>
        {onOpenReadingLibrary && <Button size="sm" variant="primary" disabled={disabled} onClick={onOpenReadingLibrary}>{t('cadChineseOpenLibrary')}</Button>}
        {onDraftTutor && <Button size="sm" variant="outline" disabled={disabled} onClick={() => onDraftTutor(buildGenreReadingPrompt(chinese.leastReadGenre, learnerGrade))}>{t('cadChineseGenreMissingBtn').replace('{genre}', t(READING_GENRE_KEYS[chinese.leastReadGenre]))}</Button>}
      </div>

      {actions && <details className={css.readingFold}>
        <summary>{t('cadChineseAddSummary')}</summary>
        <div className={css.readingFoldBody}>
          <div className={css.form}>
            <label>{t('cadChineseAddTitle')}
              <input className={css.input} maxLength={200} placeholder={t('cadChineseAddTitlePh')} value={readTitle} onChange={e => setReadTitle(e.target.value)} />
            </label>
            <label>{t('cadChineseAddCategory')}
              <select value={readCategory} onChange={e => setReadCategory(e.target.value as ReadingCategory)}>
                {(['book', 'story', 'science', 'poem'] as const).map(cat => <option key={cat} value={cat}>{t(READING_CAT_KEYS[cat])}</option>)}
              </select>
            </label>
            <div className={css.filters}>
              <label>{t('cadChineseAddPages')}
                <input className={css.input} type="number" min={0} max={5000} value={readPages} onChange={e => setReadPages(e.target.value)} />
              </label>
              <label>{t('cadChineseAddChars')}
                <input className={css.input} type="number" min={0} max={500000} value={readChars} onChange={e => setReadChars(e.target.value)} />
              </label>
            </div>
            <label>{t('cadChineseAddContent')}
              <textarea rows={3} maxLength={8000} placeholder={t('cadChineseAddContentPh')} value={readContent} onChange={e => setReadContent(e.target.value)} />
            </label>
            <label>{t('cadChineseAddNote')}
              <input className={css.input} maxLength={500} value={readNote} onChange={e => setReadNote(e.target.value)} />
            </label>
            <div>
              <Button size="sm" variant="primary" disabled={disabled || !readTitle.trim()} onClick={() => void handleAddReading()}>{t('cadChineseAddSubmit')}</Button>
            </div>
          </div>
        </div>
      </details>}

      {chinese.recentReadings.length > 0 && <div className={css.section}>
        <small>{t('cadChineseRecent')}</small>
        {chinese.recentReadings.slice(0, 5).map(entry => <div key={entry.id} className={css.between}>
          <small>{entry.date} · {entry.title}{entry.chars > 0 ? ` (${entry.chars})` : ''}</small>
          <div className={css.filters}>
            {onDraftTutor && <Button size="sm" variant="ghost" onClick={() => onDraftTutor(t('cadChineseDiscussPrompt').replace('{title}', entry.title))}>{t('cadChineseDiscuss')}</Button>}
            {actions && <Button size="sm" variant="ghost" disabled={disabled} onClick={() => void handleRemoveReading(entry.id)}>{t('cadChineseRemove')}</Button>}
          </div>
        </div>)}
      </div>}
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
            {item.reviewedInWindow ? t('cadReviewedAuto') : item.mathStage ? t(MATH_STAGE_KEYS[item.mathStage]) : statusLabel(item.status, t)}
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
        <Button size="sm" variant="outline" onClick={() => onOpenNotebooks()}>{t('cadNotebooksOpen')}</Button>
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
