/** Deterministic daily, weekly and monthly spaced-review derivation from Study learning evidence, mistakes and workbooks. */
import type { KnowledgeBook } from '../knowledge/schema.ts'
import { cadenceSources, type CadenceMistake } from './sources.ts'
import type { Capture } from '../mistakes/schema.ts'
import type { LearningEvidence, LearningStatus, LearningTopic } from '../profile/schema.ts'
import { evidenceForTopic } from '../profile/derive.ts'
import { placedLessons } from '../workbooks/scope.ts'
import { inWorkbookLesson, type Workbook, type WorkbookPage } from '../workbooks/schema.ts'
import type {
  CadenceCheckIn, CadenceLessonItem, CadenceLessonSource, CadenceMistakeItem,
  CadencePeriod, CadencePeriodSummary, CadenceView, EnglishTouch, ReadingEntry, RetentionStage,
} from './schema.ts'
import { deriveCadenceDisciplines } from './disciplines.ts'

const DAY_MS = 86_400_000
const STAGE_INTERVAL_DAYS: Record<RetentionStage, number> = { new: 0, daily: 1, weekly: 7, monthly: 30 }
const STATUS_RANK: Record<LearningStatus, number> = { weak: 0, assisted: 1, review: 2, uncertain: 3, unknown: 4, progress: 5, stable: 6 }

/** Calendar window bounds in local time for deterministic daily, weekly and monthly grouping. */
export interface CalendarWindow { period: CadencePeriod; windowKey: string; fromDate: string; toDate: string; startMs: number; endMs: number }

const pad2 = (n: number) => String(n).padStart(2, '0')
const lessonKey = (bookId: string, lessonId: string) => `${bookId}:${lessonId}`
const pushMap = <K, V>(map: Map<K, V[]>, key: K, value: V) => { const list = map.get(key); if (list) list.push(value); else map.set(key, [value]) }
const compareCadenceOrder = (a: { reviewedInWindow: boolean; status: LearningStatus }, b: { reviewedInWindow: boolean; status: LearningStatus }, fallback: number) =>
  (a.reviewedInWindow !== b.reviewedInWindow ? (a.reviewedInWindow ? 1 : -1) : 0) || (STATUS_RANK[a.status] - STATUS_RANK[b.status]) || fallback

/** Format a local Date as YYYY-MM-DD. */
export function localDateKey(ms: number): string {
  const d = new Date(ms)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** Compute ISO week key (YYYY-Www) using local calendar date. */
export function isoWeekKey(ms: number): string {
  const d = new Date(ms), copy = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  copy.setDate(copy.getDate() + 4 - (copy.getDay() || 7))
  const weekNo = Math.ceil((((copy.getTime() - new Date(copy.getFullYear(), 0, 1).getTime()) / DAY_MS) + 1) / 7)
  return `${copy.getFullYear()}-W${pad2(weekNo)}`
}

/** Compute the local calendar windows for daily, weekly (Mon-Sun) and monthly (1st-last day). */
export function calendarWindows(now: number): Record<CadencePeriod, CalendarWindow> {
  const base = new Date(now), y = base.getFullYear(), m = base.getMonth(), d = base.getDate()
  const dayStart = new Date(y, m, d, 0, 0, 0, 0), dayEnd = new Date(y, m, d, 23, 59, 59, 999), todayKey = localDateKey(dayStart.getTime())
  const weekStart = new Date(y, m, d - ((dayStart.getDay() || 7) - 1), 0, 0, 0, 0)
  const weekEnd = new Date(weekStart.getFullYear(), weekStart.getMonth(), weekStart.getDate() + 6, 23, 59, 59, 999)
  const monthStart = new Date(y, m, 1, 0, 0, 0, 0), monthEnd = new Date(y, m + 1, 0, 23, 59, 59, 999)
  return {
    daily: { period: 'daily', windowKey: todayKey, fromDate: todayKey, toDate: todayKey, startMs: dayStart.getTime(), endMs: dayEnd.getTime() },
    weekly: { period: 'weekly', windowKey: isoWeekKey(dayStart.getTime()), fromDate: localDateKey(weekStart.getTime()), toDate: localDateKey(weekEnd.getTime()), startMs: weekStart.getTime(), endMs: weekEnd.getTime() },
    monthly: { period: 'monthly', windowKey: `${y}-${pad2(m + 1)}`, fromDate: localDateKey(monthStart.getTime()), toDate: localDateKey(monthEnd.getTime()), startMs: monthStart.getTime(), endMs: monthEnd.getTime() },
  }
}

/** Recommend monthly review during the final 3 days of a month, weekly on Sat/Sun, otherwise daily. */
export function recommendCadencePeriod(now: number): CadencePeriod {
  const d = new Date(now)
  if (d.getDate() >= new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate() - 2) return 'monthly'
  const day = d.getDay()
  return day === 0 || day === 6 ? 'weekly' : 'daily'
}

/** Derive the three-tier retention stage (new -> daily 1d -> weekly 7d -> monthly 30d) and due status from evidence. */
export function deriveRetention(rows: readonly LearningEvidence[], now: number): { stage: RetentionStage; due: boolean; latestIndependentCorrectAt: number | null } {
  const dated = rows.filter(r => r.at !== null && r.at <= now).sort((a, b) => b.at! - a.at!)
  const latest = dated[0]
  if (!latest) return { stage: 'new', due: false, latestIndependentCorrectAt: null }
  if (latest.outcome !== 'correct' || latest.hint !== 'independent') return { stage: 'new', due: true, latestIndependentCorrectAt: null }
  const latestAt = latest.at!, streak: LearningEvidence[] = []
  for (const row of dated) { if (row.outcome === 'correct' && row.hint === 'independent') streak.push(row); else break }
  const distinctQuestions = new Set(streak.map(r => r.question.trim()).filter(Boolean)).size
  const spanDays = (latestAt - streak.at(-1)!.at!) / DAY_MS
  const stage: RetentionStage = distinctQuestions >= 3 && spanDays >= 7 ? 'monthly' : distinctQuestions >= 2 && spanDays >= 1 ? 'weekly' : 'daily'
  return { stage, due: (now - latestAt) / DAY_MS >= STAGE_INTERVAL_DAYS[stage], latestIndependentCorrectAt: latestAt }
}

function evidenceLessonRef(row: LearningEvidence): { bookId: string; lessonId: string } | undefined {
  if (row.exam) return { bookId: row.exam.bookId, lessonId: row.exam.lessonId }
  const sel = row.selection
  return sel && 'bookId' in sel && 'lessonId' in sel ? { bookId: sel.bookId, lessonId: sel.lessonId } : undefined
}

/** Inputs required to derive the complete daily/weekly/monthly cadence view from Study records. */
export interface DeriveCadenceInput {
  now: number; books: readonly KnowledgeBook[]; topics: readonly LearningTopic[]; evidence: readonly LearningEvidence[]
  checkIns: Record<CadencePeriod, CadenceCheckIn>; mistakes: readonly CadenceMistake[]; batches: readonly Capture[]
  workbookQuestionIds?: ReadonlyMap<string,string>
  mistakeStates: Record<string, LearningStatus>; workbooks: readonly Workbook[]; workbookPages: readonly WorkbookPage[]
  notebookDue: { english: number; chinese: number; math: number }; englishTouches?: readonly EnglishTouch[]; readings?: readonly ReadingEntry[]
  shelfBooks?: readonly import('../reading/schema.ts').ShelfBook[]
  libraryPassages?: readonly Pick<import('../reading/schema.ts').ReadingPassage, 'genre' | 'readCount'>[]
}

/** Derive the complete daily/weekly/monthly review plan from verified Study evidence, mistakes and workbooks. */
export function deriveCadenceView(input: DeriveCadenceInput): CadenceView {
  const { now, books, topics, evidence, checkIns, mistakes, batches, mistakeStates, workbooks, workbookPages, notebookDue, englishTouches = [], readings = [], shelfBooks = [], libraryPassages = [] } = input
  const windows = calendarWindows(now)
  const bookById = new Map(books.filter(b => b.book.enabled !== false && b.indexState === 'current' && b.index).map(b => [b.book.id, b]))
  const topicByLesson = new Map<string, LearningTopic>()
  for (const topic of topics) {
    if (!topic.conceptId && !topic.activityKind && topic.selection?.kind === 'passage') topicByLesson.set(lessonKey(topic.selection.bookId, topic.selection.lessonId), topic)
  }

  const revisions = new Map(mistakes.map(item => [item.question.id, new Set([item.revision, ...item.equivalentRevisions ?? []])]))
  const evidenceByLesson = new Map<string, LearningEvidence[]>(), evidenceByMistake = new Map<string, LearningEvidence[]>()
  for (const row of evidence) {
    const ref = evidenceLessonRef(row)
    if (ref) pushMap(evidenceByLesson, lessonKey(ref.bookId, ref.lessonId), row)
    const source = row.selection
    const refMistake = row.mistakeRef ?? (source?.kind === 'mistake' ? source : source?.kind === 'mistakes' ? source.questions.find(item => item.mistakeId === row.targetId) : undefined)
    if (refMistake && revisions.get(refMistake.mistakeId)?.has(refMistake.revision)) pushMap(evidenceByMistake, refMistake.mistakeId, row)
  }

  const wbBookById = new Map(workbooks.filter(w => !w.archived).map(w => [w.id, w]))
  const wbReadyPagesByLesson = new Map<string, number>()
  for (const page of workbookPages) {
    const wb = page.archived ? undefined : wbBookById.get(page.workbookId)
    if (!wb || !books.some(b => b.book.id === wb.bookId && b.indexState === 'current' && b.index?.review.candidateSha256 === page.indexHash)) continue
    for (const lessonId of placedLessons(page)) {
      const count = page.questions.filter((_,i) => inWorkbookLesson(page,i,lessonId)).length
      if (page.questions.length && !count) continue
      const k = lessonKey(wb.bookId, lessonId)
      if (page.state === 'ready' || page.state === 'draft') wbReadyPagesByLesson.set(k, (wbReadyPagesByLesson.get(k) ?? 0) + 1)
    }
  }

  const batchById = new Map(batches.map(b => [b.id, b])), confirmedMistakes = mistakes.filter(m => m.question.confirmed)
  const { disciplines, mathStageByMistakeId } = deriveCadenceDisciplines({
    now, books, evidence, mistakes, batches, evidenceByMistake, workbooks, workbookPages,
    englishTouches, readings, shelfBooks, libraryPassages, dueVocabCount: notebookDue.english,
  })

  function buildPeriod(period: CadencePeriod): CadencePeriodSummary {
    const win = windows[period], checkIn = checkIns[period]
    const manualLessons = new Set(checkIn.completedLessonKeys), manualMistakes = new Set(checkIn.completedMistakeIds)
    const lessonMeta = new Map<string, { bookId: string; lessonId: string; sources: Set<CadenceLessonSource> }>()
    const addLesson = (bookId: string, lessonId: string, source: CadenceLessonSource) => {
      const book = bookById.get(bookId)
      if (!book?.index?.lessons.some(l => l.id === lessonId && !l.supplemental)) return
      const k = lessonKey(bookId, lessonId)
      const entry = lessonMeta.get(k) ?? { bookId, lessonId, sources: new Set<CadenceLessonSource>() }
      entry.sources.add(source); lessonMeta.set(k, entry)
    }
    for (const row of evidence) {
      if (row.at !== null && row.at >= win.startMs && row.at <= win.endMs) {
        const ref = evidenceLessonRef(row)
        if (ref) addLesson(ref.bookId, ref.lessonId, 'evidence')
      }
    }
    for (const [k, topic] of topicByLesson) {
      const rows = evidenceByLesson.get(k) ?? []
      if (!rows.length || topic.selection?.kind !== 'passage') continue
      const retention = deriveRetention(rows, now)
      const isDue = period === 'daily'
        ? retention.due && (retention.stage === 'new' || retention.stage === 'daily')
        : period === 'weekly'
          ? (retention.due && retention.stage !== 'monthly') || topic.status === 'weak' || topic.status === 'assisted'
          : retention.due || topic.status === 'weak' || topic.status === 'assisted' || topic.status === 'review'
      if (isDue) addLesson(topic.selection.bookId, topic.selection.lessonId, 'due')
    }

    const lessons: CadenceLessonItem[] = [...lessonMeta.entries()].map(([k, meta]) => {
      const book = bookById.get(meta.bookId)!, lesson = book.index!.lessons.find(l => l.id === meta.lessonId)!, topic = topicByLesson.get(k)
      const rows = evidenceByLesson.get(k) ?? (topic ? evidenceForTopic(topic, [...evidence]) : [])
      const retention = deriveRetention(rows, now), manualDone = manualLessons.has(k)
      const hasIndependent = rows.some(r => r.at !== null && r.at >= win.startMs && r.at <= win.endMs && r.outcome === 'correct' && r.hint === 'independent')
      return {
        key: k, bookId: book.book.id, bookTitle: book.book.title, lessonId: lesson.id, lessonTitle: lesson.title, subject: book.book.subject,
        sources: [...meta.sources], status: topic?.status ?? 'unknown', retentionStage: retention.stage, due: retention.due, evidenceCount: rows.length,
        workbookReadyPages: wbReadyPagesByLesson.get(k) ?? 0, reviewedInWindow: manualDone || hasIndependent, manualDone,
        selection: topic?.selection ?? { kind: 'passage', bookId: book.book.id, lessonId: lesson.id, indexSha256: book.index!.review.candidateSha256 },
      }
    }).sort((a, b) => compareCadenceOrder(a, b, a.lessonTitle.localeCompare(b.lessonTitle))).slice(0, 20)

    const periodLessonKeySet = new Set(lessons.map(l => l.key)), mistakeCandidates: CadenceMistakeItem[] = []
    for (const { question, revision, answeredAt } of confirmedMistakes) {
      const batch = batchById.get(question.batchId), rows = evidenceByMistake.get(question.id) ?? []
      const retention = deriveRetention(rows, now), status: LearningStatus = mistakeStates[question.id] ?? 'unknown'
      const linksPeriodLesson = question.links.some(l => l.lessonId && periodLessonKeySet.has(lessonKey(l.bookId, l.lessonId)))
      const originalInWindow = answeredAt != null ? answeredAt >= win.startMs && answeredAt <= win.endMs
        : !!batch?.date && batch.date >= win.fromDate && batch.date <= win.toDate
      const evidenceInWindow = rows.some(r => r.at !== null && r.at >= win.startMs && r.at <= win.endMs)
      const needsConsolidation = status === 'unknown' || status === 'weak' || status === 'assisted' || status === 'review' || retention.due
      const include = period === 'daily'
        ? retention.due || (linksPeriodLesson && needsConsolidation) || originalInWindow || evidenceInWindow
        : period === 'weekly'
          ? (linksPeriodLesson && needsConsolidation) || originalInWindow || evidenceInWindow || status === 'weak' || status === 'review'
          : linksPeriodLesson || originalInWindow || evidenceInWindow || needsConsolidation
      if (!include) continue
      const manualDone = manualMistakes.has(question.id), mathStage = mathStageByMistakeId.get(question.id)
      const practicedCorrectInWindow = rows.some(r => r.at !== null && r.at >= win.startMs && r.at <= win.endMs && r.outcome === 'correct' && r.hint === 'independent')
      mistakeCandidates.push({
        mistakeId: question.id, revision, subject: batch?.subject ?? 'other', sourceTitle: batch?.title ?? '', number: question.number,
        stemExcerpt: question.stem.replace(/\s+/gu, ' ').trim().slice(0, 120), status, retentionStage: retention.stage,
        reviewedInWindow: manualDone || practicedCorrectInWindow, manualDone, ...(mathStage ? { mathStage } : {}),
      })
    }

    const mistakesList = mistakeCandidates.sort((a, b) => compareCadenceOrder(a, b, a.mistakeId.localeCompare(b.mistakeId))).slice(0, 12)
    const paperMistakeIds = mistakeCandidates.map(item => item.mistakeId)
    const availablePaperQuestions = { math: 0, chinese: 0, english: 0 }
    for (const subj of ['math', 'chinese', 'english'] as const) {
      const book = [...bookById.values()].find(b => b.book.subject === subj)
      if (book) availablePaperQuestions[subj] = cadenceSources(book, lessons, paperMistakeIds, input).count
    }
    return {
      period, windowKey: win.windowKey, fromDate: win.fromDate, toDate: win.toDate, lessons, mistakes: mistakesList, notebookDue,
      totalItems: lessons.length + mistakesList.length,
      doneItems: lessons.filter(l => l.reviewedInWindow).length + mistakesList.filter(l => l.reviewedInWindow).length,
      examVersionIds: checkIn.examVersionIds, paperMistakeIds, availablePaperQuestions,
    }
  }

  return {
    todayKey: windows.daily.windowKey, weekKey: windows.weekly.windowKey, monthKey: windows.monthly.windowKey,
    recommendedPeriod: recommendCadencePeriod(now),
    periods: { daily: buildPeriod('daily'), weekly: buildPeriod('weekly'), monthly: buildPeriod('monthly') },
    disciplines,
  }
}
