/** Daily, weekly and monthly spaced-review cadence models derived from Study learning records. */
import { z } from 'zod'
import type { TutoringSelection } from '../tutoring/schema.ts'
import type { LearningStatus } from '../profile/schema.ts'

const windowKeyStr = z.string().regex(/^(?:\d{4}-\d{2}-\d{2}|\d{4}-W\d{2}|\d{4}-\d{2})$/u)

/** Review cycle tier: same-evening daily, weekend weekly, or month-end monthly. */
export const cadencePeriodSchema = z.enum(['daily', 'weekly', 'monthly'])
/** Review cycle tier identifier. */
export type CadencePeriod = z.infer<typeof cadencePeriodSchema>

/** Three-tier retention ladder corresponding to 1-day, 7-day and 30-day review intervals. */
export const retentionStageSchema = z.enum(['new', 'daily', 'weekly', 'monthly'])
/** Three-tier retention ladder stage. */
export type RetentionStage = z.infer<typeof retentionStageSchema>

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

/** Validated mutations for marking review items done inside a daily/weekly/monthly window. */
export const cadenceCommandSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('complete-item'),
    period: cadencePeriodSchema,
    windowKey: windowKeyStr,
    itemKind: z.enum(['lesson', 'mistake']),
    itemKey: z.string().trim().min(1).max(320),
    done: z.boolean(),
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
  availablePaperQuestions: { math: number; chinese: number; english: number }
}

/** Complete read-only cadence projection returned inside LearningProfileView. */
export interface CadenceView {
  todayKey: string
  weekKey: string
  monthKey: string
  recommendedPeriod: CadencePeriod
  periods: Record<CadencePeriod, CadencePeriodSummary>
}
