/** Deterministic daily, weekly and monthly spaced-review derivation from Study learning evidence, mistakes and workbooks. */
import type { KnowledgeBook } from '../knowledge/schema.ts'
import type { Capture, Mistake } from '../mistakes/schema.ts'
import type { LearningEvidence, LearningStatus, LearningTopic } from '../profile/schema.ts'
import { evidenceForTopic } from '../profile/derive.ts'
import type { Workbook, WorkbookPage } from '../workbooks/schema.ts'
import type {
  CadenceCheckIn,
  CadenceLessonItem,
  CadenceLessonSource,
  CadenceMistakeItem,
  CadencePeriod,
  CadencePeriodSummary,
  CadenceView,
  EnglishTouch,
  ReadingEntry,
  RetentionStage,
} from './schema.ts'
import { deriveCadenceDisciplines } from './disciplines.ts'

const DAY_MS = 86_400_000
const STAGE_INTERVAL_DAYS: Record<RetentionStage, number> = {
  new: 0,
  daily: 1,
  weekly: 7,
  monthly: 30,
}

/** Calendar window bounds in local time for deterministic daily, weekly and monthly grouping. */
export interface CalendarWindow {
  period: CadencePeriod
  windowKey: string
  fromDate: string
  toDate: string
  startMs: number
  endMs: number
}

const pad2 = (n: number) => String(n).padStart(2, '0')

/** Format a local Date as YYYY-MM-DD. */
export function localDateKey(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** Compute ISO week key (YYYY-Www) using local calendar date. */
export function isoWeekKey(ms: number): string {
  const d = new Date(ms)
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const day = copy.getDay() || 7
  copy.setDate(copy.getDate() + 4 - day)
  const yearStart = new Date(copy.getFullYear(), 0, 1)
  const weekNo = Math.ceil((((copy.getTime() - yearStart.getTime()) / DAY_MS) + 1) / 7)
  return `${copy.getFullYear()}-W${pad2(weekNo)}`
}

/** Compute the local calendar windows for daily, weekly (Mon-Sun) and monthly (1st-last day). */
export function calendarWindows(now: number): Record<CadencePeriod, CalendarWindow> {
  const base = new Date(now)
  const y = base.getFullYear(), m = base.getMonth(), d = base.getDate()

  const dayStart = new Date(y, m, d, 0, 0, 0, 0)
  const dayEnd = new Date(y, m, d, 23, 59, 59, 999)
  const todayKey = localDateKey(dayStart.getTime())

  const weekday = dayStart.getDay() || 7
  const weekStart = new Date(y, m, d - (weekday - 1), 0, 0, 0, 0)
  const weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6, 23, 59, 59, 999)
  const weekKey = isoWeekKey(dayStart.getTime())

  const monthStart = new Date(y, m, 1, 0, 0, 0, 0)
  const monthEnd = new Date(y, m + 1, 0, 23, 59, 59, 999)
  const monthKey = `${y}-${pad2(m + 1)}`

  return {
    daily: { period: 'daily', windowKey: todayKey, fromDate: todayKey, toDate: todayKey, startMs: dayStart.getTime(), endMs: dayEnd.getTime() },
    weekly: { period: 'weekly', windowKey: weekKey, fromDate: localDateKey(weekStart.getTime()), toDate: localDateKey(weekEnd.getTime()), startMs: weekStart.getTime(), endMs: weekEnd.getTime() },
    monthly: { period: 'monthly', windowKey: monthKey, fromDate: localDateKey(monthStart.getTime()), toDate: localDateKey(monthEnd.getTime()), startMs: monthStart.getTime(), endMs: monthEnd.getTime() },
  }
}

/** Recommend monthly review during the final 3 days of a month, weekly on Sat/Sun, otherwise daily. */
export function recommendCadencePeriod(now: number): CadencePeriod {
  const d = new Date(now)
  const lastDayOfMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  if (d.getDate() >= lastDayOfMonth - 2) return 'monthly'
  const day = d.getDay()
  if (day === 0 || day === 6) return 'weekly'
  return 'daily'
}

/** Derive the three-tier retention stage (new -> daily 1d -> weekly 7d -> monthly 30d) and due status from evidence. */
export function deriveRetention(rows: readonly LearningEvidence[], now: number): { stage: RetentionStage; due: boolean; latestIndependentCorrectAt: number | null } {
  const dated = rows.filter(r => r.at !== null && r.at <= now).sort((a, b) => b.at! - a.at!)
  const latest = dated[0]
  if (!latest) return { stage: 'new', due: false, latestIndependentCorrectAt: null }
  if (latest.outcome !== 'correct' || latest.hint !== 'independent') {
    return { stage: 'new', due: true, latestIndependentCorrectAt: null }
  }
  const latestAt = latest.at!
  const streak: LearningEvidence[] = []
  for (const row of dated) {
    if (row.outcome === 'correct' && row.hint === 'independent') streak.push(row)
    else break
  }
  const distinctQuestions = new Set(streak.map(r => r.question.trim()).filter(Boolean)).size
  const oldestStreakAt = streak[streak.length - 1]!.at!
  const spanDays = (latestAt - oldestStreakAt) / DAY_MS

  let stage: RetentionStage
  if (distinctQuestions >= 3 && spanDays >= 7) stage = 'monthly'
  else if (distinctQuestions >= 2 && spanDays >= 1) stage = 'weekly'
  else stage = 'daily'

  const elapsedDays = (now - latestAt) / DAY_MS
  const due = elapsedDays >= STAGE_INTERVAL_DAYS[stage]
  return { stage, due, latestIndependentCorrectAt: latestAt }
}

function lessonKey(bookId: string, lessonId: string): string {
  return `${bookId}:${lessonId}`
}

function evidenceLessonRef(row: LearningEvidence): { bookId: string; lessonId: string } | undefined {
  if (row.exam) return { bookId: row.exam.bookId, lessonId: row.exam.lessonId }
  const sel = row.selection
  if (sel && 'bookId' in sel && 'lessonId' in sel) return { bookId: sel.bookId, lessonId: sel.lessonId }
  return undefined
}

function statusPriority(status: LearningStatus): number {
  const rank: Record<LearningStatus, number> = { weak: 0, assisted: 1, review: 2, uncertain: 3, unknown: 4, progress: 5, stable: 6 }
  return rank[status]
}

/** Inputs required to derive the complete daily/weekly/monthly cadence view from Study records. */
export interface DeriveCadenceInput {
  now: number
  books: readonly KnowledgeBook[]
  topics: readonly LearningTopic[]
  evidence: readonly LearningEvidence[]
  checkIns: Record<CadencePeriod, CadenceCheckIn>
  mistakes: readonly { question: Mistake; revision: number }[]
  batches: readonly Capture[]
  mistakeStates: Record<string, LearningStatus>
  workbooks: readonly Workbook[]
  workbookPages: readonly WorkbookPage[]
  notebookDue: { english: number; chinese: number; math: number }
  englishTouches?: readonly EnglishTouch[]
  readings?: readonly ReadingEntry[]
  shelfBooks?: readonly import('../reading/schema.ts').ShelfBook[]
  libraryPassages?: readonly Pick<import('../reading/schema.ts').ReadingPassage, 'genre' | 'readCount'>[]
}

/** Derive the complete daily/weekly/monthly review plan from verified Study evidence, mistakes and workbooks. */
export function deriveCadenceView(input: DeriveCadenceInput): CadenceView {
  const { now, books, topics, evidence, checkIns, mistakes, batches, mistakeStates, workbooks, workbookPages, notebookDue, englishTouches = [], readings = [], shelfBooks = [], libraryPassages = [] } = input
  const windows = calendarWindows(now)
  const recommendedPeriod = recommendCadencePeriod(now)

  const activeBooks = books.filter(b => b.book.enabled !== false && b.indexState === 'current' && b.index)
  const bookById = new Map(activeBooks.map(b => [b.book.id, b]))

  const topicByLesson = new Map<string, LearningTopic>()
  for (const topic of topics) {
    if (topic.conceptId || topic.activityKind || topic.selection?.kind !== 'passage') continue
    topicByLesson.set(lessonKey(topic.selection.bookId, topic.selection.lessonId), topic)
  }

  const evidenceByLesson = new Map<string, LearningEvidence[]>()
  for (const row of evidence) {
    const ref = evidenceLessonRef(row)
    if (!ref) continue
    const k = lessonKey(ref.bookId, ref.lessonId)
    const list = evidenceByLesson.get(k) ?? []
    list.push(row)
    evidenceByLesson.set(k, list)
  }

  const wbBookById = new Map(workbooks.filter(w => !w.archived).map(w => [w.id, w]))
  const wbReadyPagesByLesson = new Map<string, number>()
  const wbQuestionsByLesson = new Map<string, number>()
  for (const page of workbookPages) {
    if (page.archived) continue
    const wb = wbBookById.get(page.workbookId)
    if (!wb) continue
    for (const lessonId of page.lessons) {
      const k = lessonKey(wb.bookId, lessonId)
      if (page.state === 'ready' || page.state === 'draft') {
        wbReadyPagesByLesson.set(k, (wbReadyPagesByLesson.get(k) ?? 0) + 1)
      }
      if (page.questions.length > 0) {
        wbQuestionsByLesson.set(k, (wbQuestionsByLesson.get(k) ?? 0) + page.questions.length)
      }
    }
  }

  const batchById = new Map(batches.map(b => [b.id, b]))
  const confirmedMistakes = mistakes.filter(m => m.question.confirmed)
  const evidenceByMistake = new Map<string, LearningEvidence[]>()
  for (const row of evidence) {
    const sel = row.selection
    if (sel?.kind === 'mistake') {
      const list = evidenceByMistake.get(sel.mistakeId) ?? []
      list.push(row)
      evidenceByMistake.set(sel.mistakeId, list)
    } else if (sel?.kind === 'mistakes' && row.targetId) {
      const list = evidenceByMistake.get(row.targetId) ?? []
      list.push(row)
      evidenceByMistake.set(row.targetId, list)
    }
  }

  const { disciplines, mathStageByMistakeId } = deriveCadenceDisciplines({
    now,
    books,
    evidence,
    mistakes,
    batches,
    evidenceByMistake,
    workbooks,
    workbookPages,
    englishTouches,
    readings,
    shelfBooks,
    libraryPassages,
    dueVocabCount: notebookDue.english,
  })

  function buildPeriod(period: CadencePeriod): CadencePeriodSummary {
    const win = windows[period]
    const checkIn = checkIns[period]
    const manualLessons = new Set(checkIn.completedLessonKeys)
    const manualMistakes = new Set(checkIn.completedMistakeIds)

    const lessonMeta = new Map<string, { bookId: string; lessonId: string; sources: Set<CadenceLessonSource> }>()
    const addLesson = (bookId: string, lessonId: string, source: CadenceLessonSource) => {
      const book = bookById.get(bookId)
      const lesson = book?.index?.lessons.find(l => l.id === lessonId && !l.supplemental)
      if (!book || !lesson) return
      const k = lessonKey(bookId, lessonId)
      const entry = lessonMeta.get(k) ?? { bookId, lessonId, sources: new Set<CadenceLessonSource>() }
      entry.sources.add(source)
      lessonMeta.set(k, entry)
    }

    for (const row of evidence) {
      if (row.at === null || row.at < win.startMs || row.at > win.endMs) continue
      const ref = evidenceLessonRef(row)
      if (ref) addLesson(ref.bookId, ref.lessonId, 'evidence')
    }

    for (const [k, topic] of topicByLesson) {
      const rows = evidenceByLesson.get(k) ?? []
      if (!rows.length) continue
      const retention = deriveRetention(rows, now)
      const ref = topic.selection?.kind === 'passage' ? topic.selection : undefined
      if (!ref) continue
      if (period === 'daily' && retention.due && (retention.stage === 'new' || retention.stage === 'daily')) {
        addLesson(ref.bookId, ref.lessonId, 'due')
      } else if (period === 'weekly' && (retention.due && (retention.stage === 'weekly' || retention.stage === 'daily' || retention.stage === 'new') || topic.status === 'weak' || topic.status === 'assisted')) {
        addLesson(ref.bookId, ref.lessonId, 'due')
      } else if (period === 'monthly' && (retention.due || topic.status === 'weak' || topic.status === 'assisted' || topic.status === 'review')) {
        addLesson(ref.bookId, ref.lessonId, 'due')
      }
    }

    const lessons: CadenceLessonItem[] = [...lessonMeta.entries()].map(([k, meta]) => {
      const book = bookById.get(meta.bookId)!
      const lesson = book.index!.lessons.find(l => l.id === meta.lessonId)!
      const topic = topicByLesson.get(k)
      const rows = evidenceByLesson.get(k) ?? (topic ? evidenceForTopic(topic, [...evidence]) : [])
      const retention = deriveRetention(rows, now)
      const status: LearningStatus = topic?.status ?? 'unknown'
      const manualDone = manualLessons.has(k)
      const hasIndependentReviewInWindow = rows.some(r => {
        if (r.at === null || r.at < win.startMs || r.at > win.endMs) return false
        return r.outcome === 'correct' && r.hint === 'independent'
      })
      const reviewedInWindow = manualDone || hasIndependentReviewInWindow
      return {
        key: k,
        bookId: book.book.id,
        bookTitle: book.book.title,
        lessonId: lesson.id,
        lessonTitle: lesson.title,
        subject: book.book.subject,
        sources: [...meta.sources],
        status,
        retentionStage: retention.stage,
        due: retention.due,
        evidenceCount: rows.length,
        workbookReadyPages: wbReadyPagesByLesson.get(k) ?? 0,
        reviewedInWindow,
        manualDone,
        selection: topic?.selection ?? { kind: 'passage', bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index!.review.candidateSha256 },
      }
    }).sort((a, b) => {
      if (a.reviewedInWindow !== b.reviewedInWindow) return a.reviewedInWindow ? 1 : -1
      const pDiff = statusPriority(a.status) - statusPriority(b.status)
      if (pDiff !== 0) return pDiff
      return a.lessonTitle.localeCompare(b.lessonTitle)
    }).slice(0, 20)

    const periodLessonKeySet = new Set(lessons.map(l => l.key))
    const mistakeCandidates: CadenceMistakeItem[] = []
    for (const { question, revision } of confirmedMistakes) {
      const batch = batchById.get(question.batchId)
      const subject = batch?.subject ?? 'other'
      const rows = evidenceByMistake.get(question.id) ?? []
      const retention = deriveRetention(rows, now)
      const status: LearningStatus = mistakeStates[question.id] ?? 'unknown'
      const linksPeriodLesson = question.links.some(link => link.lessonId && periodLessonKeySet.has(lessonKey(link.bookId, link.lessonId)))
      const batchInWindow = !!batch?.date && batch.date >= win.fromDate && batch.date <= win.toDate
      const evidenceInWindow = rows.some(r => r.at !== null && r.at >= win.startMs && r.at <= win.endMs)
      const needsConsolidation = status === 'unknown' || status === 'weak' || status === 'assisted' || status === 'review' || retention.due

      const include = period === 'daily'
        ? (linksPeriodLesson && needsConsolidation) || batchInWindow || evidenceInWindow
        : period === 'weekly'
          ? (linksPeriodLesson && needsConsolidation) || batchInWindow || evidenceInWindow || (status === 'weak' || status === 'review')
          : (linksPeriodLesson || batchInWindow || evidenceInWindow || needsConsolidation)

      if (!include) continue
      const manualDone = manualMistakes.has(question.id)
      const practicedCorrectInWindow = rows.some(r => r.at !== null && r.at >= win.startMs && r.at <= win.endMs && r.outcome === 'correct' && r.hint === 'independent')
      const mathStage = mathStageByMistakeId.get(question.id)
      mistakeCandidates.push({
        mistakeId: question.id,
        revision,
        subject,
        sourceTitle: batch?.title ?? '',
        number: question.number,
        stemExcerpt: question.stem.replace(/\s+/gu, ' ').trim().slice(0, 120),
        status,
        retentionStage: retention.stage,
        reviewedInWindow: manualDone || practicedCorrectInWindow,
        manualDone,
        ...(mathStage ? { mathStage } : {}),
      })
    }

    const mistakesList = mistakeCandidates.sort((a, b) => {
      if (a.reviewedInWindow !== b.reviewedInWindow) return a.reviewedInWindow ? 1 : -1
      const pDiff = statusPriority(a.status) - statusPriority(b.status)
      if (pDiff !== 0) return pDiff
      return a.mistakeId.localeCompare(b.mistakeId)
    }).slice(0, 12)

    const availablePaperQuestions = { math: 0, chinese: 0, english: 0 }
    for (const subj of ['math', 'chinese', 'english'] as const) {
      const mCount = mistakeCandidates.filter(m => m.subject === subj).length
      const wbCount = lessons.filter(l => l.subject === subj).reduce((sum, l) => sum + (wbQuestionsByLesson.get(l.key) ?? 0), 0)
      availablePaperQuestions[subj] = mCount + wbCount
    }

    const totalItems = lessons.length + mistakesList.length
    const doneItems = lessons.filter(l => l.reviewedInWindow).length + mistakesList.filter(m => m.reviewedInWindow).length

    return {
      period,
      windowKey: win.windowKey,
      fromDate: win.fromDate,
      toDate: win.toDate,
      lessons,
      mistakes: mistakesList,
      notebookDue,
      totalItems,
      doneItems,
      examVersionIds: checkIn.examVersionIds,
      availablePaperQuestions,
    }
  }

  return {
    todayKey: windows.daily.windowKey,
    weekKey: windows.weekly.windowKey,
    monthKey: windows.monthly.windowKey,
    recommendedPeriod,
    periods: {
      daily: buildPeriod('daily'),
      weekly: buildPeriod('weekly'),
      monthly: buildPeriod('monthly'),
    },
    disciplines,
  }
}
