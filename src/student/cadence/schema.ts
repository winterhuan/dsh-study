/** Daily, weekly and monthly spaced-review cadence models with discipline-specific tracking (Math depth, English daily streak, Chinese reading volume). */
import { z } from 'zod'
import type { TutoringSelection } from '../tutoring/schema.ts'
import type { LearningStatus } from '../profile/schema.ts'
import type { ReadingGenre, ShelfBook } from '../reading/schema.ts'

const idStr = z.string().regex(/^[a-zA-Z0-9_:-]{1,120}$/u)
const dateStr = z.string().date()
const windowKeyStr = z.string().regex(/^(?:\d{4}-\d{2}-\d{2}|\d{4}-W\d{2}|\d{4}-\d{2})$/u)

/** Review cycle tier: same-evening daily, weekend weekly, or month-end monthly. */
export const cadencePeriodSchema = z.enum(['daily', 'weekly', 'monthly'])
/** Review cycle tier identifier. */
export type CadencePeriod = z.infer<typeof cadencePeriodSchema>

/** Three-tier retention ladder corresponding to 1-day, 7-day and 30-day review intervals. */
export const retentionStageSchema = z.enum(['new', 'daily', 'weekly', 'monthly'])
/** Three-tier retention ladder stage. */
export type RetentionStage = z.infer<typeof retentionStageSchema>

/** Four-step math mastery progression: uncorrected -> redone original -> variant mastered -> spaced rechecked. */
export const mathMasteryStageSchema = z.enum(['uncorrected', 'redone', 'mastered', 'rechecked'])
/** Four-step math mistake mastery stage. */
export type MathMasteryStage = z.infer<typeof mathMasteryStageSchema>

/** Category of a logged Chinese reading item. */
export const readingCategorySchema = z.enum(['workbook', 'book', 'story', 'poem', 'science'])
/** Chinese reading material category. */
export type ReadingCategory = z.infer<typeof readingCategorySchema>

/** Persisted per-window review check-in state and generated review paper references. */
export const cadenceCheckInSchema = z.object({
  period: cadencePeriodSchema,
  windowKey: windowKeyStr,
  completedLessonKeys: z.array(z.string().max(320)).max(200),
  completedMistakeIds: z.array(z.string().max(160)).max(200),
  examVersionIds: z.array(z.string().max(160)).max(50),
  updatedAt: z.number().int().positive(),
}).strict()
/** Persisted per-window review check-in record. */
export type CadenceCheckIn = z.infer<typeof cadenceCheckInSchema>

/** One persisted Chinese reading accumulation entry (from workbook passages, pasted passages, or extracurricular books). */
export const readingEntrySchema = z.object({
  id: idStr,
  date: dateStr,
  title: z.string().trim().min(1).max(200),
  category: readingCategorySchema,
  chars: z.number().int().min(0).max(500_000),
  pages: z.number().int().min(0).max(5000),
  sourceKey: z.string().max(240).optional(),
  content: z.string().max(8000).optional(),
  note: z.string().trim().max(500).default(''),
  at: z.number().int().positive(),
}).strict()
/** Persisted Chinese reading entry. */
export type ReadingEntry = z.infer<typeof readingEntrySchema>

/** One persisted daily English touch record (e.g. casual listening/playlist check-in). */
export const englishTouchSchema = z.object({
  date: dateStr,
  kind: z.enum(['listening', 'reading', 'vocab']),
  note: z.string().trim().max(200).default(''),
  at: z.number().int().positive(),
}).strict()
/** Persisted daily English continuity touch record. */
export type EnglishTouch = z.infer<typeof englishTouchSchema>

/** Validated mutations for cadence review completion, English daily continuity, and Chinese reading accumulation. */
export const cadenceCommandSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('complete-item'),
    period: cadencePeriodSchema,
    windowKey: windowKeyStr,
    itemKind: z.enum(['lesson', 'mistake']),
    itemKey: z.string().trim().min(1).max(320),
    done: z.boolean(),
  }).strict(),
  z.object({
    action: z.literal('english-touch'),
    date: dateStr,
    kind: z.enum(['listening', 'reading', 'vocab']).default('listening'),
    note: z.string().trim().max(200).optional(),
  }).strict(),
  z.object({
    action: z.literal('log-reading'),
    date: dateStr,
    title: z.string().trim().min(1).max(200),
    category: readingCategorySchema,
    chars: z.number().int().min(0).max(500_000).optional(),
    pages: z.number().int().min(0).max(5000).optional(),
    sourceKey: z.string().trim().min(1).max(240).optional(),
    content: z.string().trim().max(8000).optional(),
    note: z.string().trim().max(500).optional(),
  }).strict(),
  z.object({
    action: z.literal('remove-reading'),
    id: idStr,
  }).strict(),
])
/** Authorized cadence mutation command. */
export type CadenceCommand = z.infer<typeof cadenceCommandSchema>

/** Request to deterministically build a zero-LLM review paper for one period and subject. */
export const cadencePaperRequestSchema = z.object({
  period: cadencePeriodSchema,
  windowKey: windowKeyStr,
  subject: z.enum(['math', 'chinese', 'english']),
  requestId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u),
  paperId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u),
  title: z.string().trim().min(1).max(160).optional(),
  firstMode: z.enum(['online', 'paper']).default('online'),
  maxQuestions: z.number().int().min(1).max(20).default(15),
}).strict()
/** Validated request to generate a period review paper. */
export type CadencePaperRequest = z.infer<typeof cadencePaperRequestSchema>

/** Reason a lesson appears in a daily, weekly or monthly review list. */
export type CadenceLessonSource = 'evidence' | 'due'

/** One lesson scheduled for review inside a specific cadence period. */
export interface CadenceLessonItem {
  key: string
  bookId: string
  bookTitle: string
  lessonId: string
  lessonTitle: string
  subject: string
  sources: CadenceLessonSource[]
  status: LearningStatus
  retentionStage: RetentionStage
  due: boolean
  evidenceCount: number
  workbookReadyPages: number
  reviewedInWindow: boolean
  manualDone: boolean
  selection: TutoringSelection | null
}

/** One confirmed mistake scheduled for review inside a specific cadence period. */
export interface CadenceMistakeItem {
  mistakeId: string
  revision: number
  subject: string
  sourceTitle: string
  number: string
  stemExcerpt: string
  status: LearningStatus
  retentionStage: RetentionStage
  reviewedInWindow: boolean
  manualDone: boolean
  mathStage?: MathMasteryStage
}

/** One math mistake tracked through the four-step mastery funnel (redo -> transfer variant -> recheck). */
export interface MathMasteryItem {
  mistakeId: string
  revision: number
  sourceTitle: string
  number: string
  stemExcerpt: string
  stage: MathMasteryStage
  originalPassed: boolean
  variantPassed: boolean
}

/** Math depth summary ("透"): distinguishes original redo from genuine transfer-variant mastery. */
export interface MathMasterySummary {
  totalMistakes: number
  uncorrected: number
  redoneAwaitingVariant: number
  mastered: number
  rechecked: number
  focusItems: MathMasteryItem[]
}

/** One day dot in the 7-day English daily continuity strip. */
export interface EnglishDayDot {
  date: string
  done: boolean
}

/** English daily continuity summary ("勤"): tracks streak, today's floor, and gap warning. */
export interface EnglishStreakSummary {
  todayDone: boolean
  streakDays: number
  gapDays: number | null
  lastActiveDate: string | null
  recentDays: EnglishDayDot[]
  dueVocabCount: number
  recommendedLesson?: { bookId: string; lessonId: string; title: string }
}

/** One unread reading passage surfaced from companion Chinese workbooks for daily reading expansion. */
export interface ChineseReadingPassage {
  sourceKey: string
  title: string
  lessonTitle: string
  pageNumber: number
  chars: number
  excerpt: string
  content: string
}

/** Chinese reading volume summary ("堆"): tracks daily/weekly/monthly/total reading accumulation, bookshelf progress, genre balance, and unread passages. */
export interface ChineseReadingSummary {
  todayCount: number
  weekCount: number
  weekChars: number
  monthCount: number
  monthChars: number
  totalCount: number
  totalChars: number
  totalPages: number
  workbookPassageTotal: number
  workbookPassageRead: number
  booksReading: number
  booksFinished: number
  libraryPassageCount: number
  genreCounts: Record<ReadingGenre, number>
  leastReadGenre: ReadingGenre
  activeBooks: ShelfBook[]
  recommendedPassages: ChineseReadingPassage[]
  recentReadings: ReadingEntry[]
}

/** Three-subject discipline trackers aligned with Math depth, English daily continuity, and Chinese reading volume. */
export interface CadenceDisciplines {
  math: MathMasterySummary
  english: EnglishStreakSummary
  chinese: ChineseReadingSummary
}

/** Aggregated review summary for one cadence period (daily, weekly or monthly). */
export interface CadencePeriodSummary {
  period: CadencePeriod
  windowKey: string
  fromDate: string
  toDate: string
  lessons: CadenceLessonItem[]
  mistakes: CadenceMistakeItem[]
  notebookDue: { english: number; chinese: number; math: number }
  totalItems: number
  doneItems: number
  examVersionIds: string[]
  /** Ordered eligible mistakes, including those beyond the visible list. */
  paperMistakeIds?: string[]
  availablePaperQuestions: { math: number; chinese: number; english: number }
}

/** Complete read-only cadence projection returned inside LearningProfileView. */
export interface CadenceView {
  todayKey: string
  weekKey: string
  monthKey: string
  recommendedPeriod: CadencePeriod
  periods: Record<CadencePeriod, CadencePeriodSummary>
  disciplines: CadenceDisciplines
}
