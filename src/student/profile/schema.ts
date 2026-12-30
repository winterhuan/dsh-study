/** Personal observations remain separate from source-backed learning evidence. */
import { z } from 'zod'
import type { KnowledgePoint } from '../knowledge/point.ts'
import { tutoringSelectionSchema, type TutoringSelection } from '../tutoring/schema.ts'
import type { RewardView } from '../rewards/schema.ts'
import type { StudentSessionId } from '../types.ts'

export const profileFieldsSchema = z.object({
  name: z.string().trim().max(40), grade: z.string().trim().max(40),
  progress: z.string().trim().max(500), goal: z.string().trim().max(500),
}).strict()
export const personalProfileSchema = z.object({
  revision: z.number().int().nonnegative(), fields: profileFieldsSchema,
  notes: z.array(z.object({ id: z.string(), text: z.string(), at: z.number() })),
  lastCourseId: z.string().nullable(),
  courseProgress: z.record(z.string(), z.enum(['active', 'done'])).optional(),
  currentLessons: z.record(z.string(), z.string()).optional(),
  completedLessons: z.record(z.string(), z.number()).optional(),
  courseOpenedAt: z.record(z.string(), z.number()).optional(),
  courseSyncedAt: z.record(z.string(), z.number()).optional(),
})
/** Explicit learner details and observations, isolated by workspace owner. */
export type PersonalProfile = z.infer<typeof personalProfileSchema>
export const profileCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('course-progress'), revision: z.number().int().nonnegative(), id: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u), state: z.enum(['active', 'done', 'clear']) }).strict(),
  z.object({ action: z.literal('lesson-progress'), revision: z.number().int().nonnegative(), id: z.string().min(1).max(512), subject: z.string().min(1).max(80), state: z.enum(['active', 'done', 'clear']) }).strict(),
  z.object({ action: z.literal('save'), revision: z.number().int().nonnegative(), fields: profileFieldsSchema }).strict(),
  z.object({ action: z.literal('note'), id: z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/u), text: z.string().trim().min(1).max(1000) }).strict(),
])
/** Revision-checked fields or an idempotent parent observation. */
export type ProfileCommand = z.infer<typeof profileCommandSchema>
export const learningOwnerSchema = z.object({ learnerId: z.string(), termId: z.string() })
export const attemptMaterialSchema = z.object({ owner: learningOwnerSchema, title: z.string().max(160).optional(), selection: tutoringSelectionSchema })
export const assessmentSchema = z.object({
  attemptId: z.string().min(1).max(160), outcome: z.enum(['correct', 'incorrect', 'unknown']),
  hint: z.enum(['independent', 'assisted', 'unknown']), reason: z.string().trim().min(1).max(2000),
  conceptId: z.string().min(1).max(160).optional(),
  targetId: z.string().min(1).max(160).optional(),
}).strict()
/** Immutable tutor judgment bound to an existing native answer. */
export type LearningAssessment = z.infer<typeof assessmentSchema>
/** Original submission and its known assessment; missing times and help stay unknown. */
export interface LearningEvidence {
  answerId?: string; questionId?: string; attemptId?: string; activity?: string; subject?: string
  workspaceRecord?: boolean; judgment?: string; correction?: string; consolidation?: string
  knowledgePoints?: KnowledgePoint[]
  knowledgePointIds?: string[]
  mistakeRef?: { mistakeId: string; revision: number; mode: 'redo' | 'variant' }
  id: string; at: number | null; sessionId: StudentSessionId; title: string
  question: string; answer: string; feedback: string; recording: boolean
  source: 'conversation' | 'classroom' | 'exam' | 'school' | 'standalone' | 'workbook' | 'practice'; outcome: LearningAssessment['outcome']; hint: LearningAssessment['hint']
  assessed?: boolean; targetId?: string
  selection?: TutoringSelection; conceptId?: string; courseMaterial?: { bookId: string; unit: string }; courseId?: string; grade?: number | null; examAttempt?: { attemptId: string; questionId: string; versionId: string; paperId: string; code: string; maxPoints: number }; exam?: { attemptId: string; questionId: string; versionId: string; paperId: string; bookId: string; pageId?: string; contentSha256?: string; wordbookEntryId?: string; code: string; maxPoints: number; conceptId: string; lessonId: string; indexSha256: string; conceptTitle: string }
}
/** Specialized conversational activity stream distinct from generic lesson Q&A. */
export type LearningActivityKind = 'listening' | 'recitation' | 'roleplay' | 'writing' | 'vocabulary' | 'chinese-wordbook' | 'math-notebook'
/** Descriptive evidence state rather than a mastery percentage. */
export type LearningStatus = 'unknown' | 'weak' | 'assisted' | 'uncertain' | 'progress' | 'stable' | 'review'
/** One related prerequisite concept from the reviewed textbook graph and its descriptive status. */
export interface LearningPrerequisite {
  topicId: string
  title: string
  lessonTitle: string
  status: LearningStatus
  selectable: boolean
}
/** A lesson, activity or knowledge point and its practice source. */
export interface LearningTopic {
  knowledgePoint?: KnowledgePoint
  id: string; title: string; lessonTitle: string; subject: string; status: LearningStatus
  evidenceCount: number; latestAt: number | null; selection: TutoringSelection | null; conceptId?: string
  activityKind?: LearningActivityKind; audioOnlyUnknown?: boolean
  textbook?: { unit?:string; title: string; order: number; remaining: number; courses: string[] }
  prerequisites?: LearningPrerequisite[]
}
/** One recent authorized conversational learning entry for cross-session continuity. */
export interface RecentLearningActivity {
  id: string
  sessionId: StudentSessionId
  at: number
  title: string
  hasAttempt: boolean
  assessed?: boolean
  selection?: TutoringSelection
}
/** One pending Study exam attempt surfaced on the workbench or parent overview. */
export interface ExamPendingSummary {
  attemptId: string
  code: string
  title: string
  subject: string
  mode: 'online' | 'paper'
  state: 'in-progress' | 'awaiting-pages' | 'submitted' | 'review'
  sourceSessionId: StudentSessionId
  startedAt: number
}
/** Read-only summary of active and awaiting-review Study exams. */
export interface ExamOverviewSummary {
  inProgress: ExamPendingSummary[]
  awaitingReview: ExamPendingSummary[]
}
/** One demonstration recording missing a reviewed sentence transcript. */
export interface PendingAudioSummary {
  bookId: string
  bookTitle: string
  lessonId: string
  lessonTitle: string
  audioId: string
  title: string
  state: 'none' | 'draft' | 'stale'
}
/** Consolidated deterministic read-only parent todo counts and jump targets. */
export interface ParentOverviewSummary {
  awaitingExams: number
  openMistakeBatches: number
  unconfirmedMistakes: number
  pendingTextbookPages: number
  pendingAudioTranscripts: number
  unassessedAttempts: number
  pendingAudio: PendingAudioSummary[]
}
import type { ChineseWordCategory } from '../chinese-wordbook/schema.ts'
import type { MathNotebookCategory } from '../math-notebook/schema.ts'
import type { ChineseErrorTag, EnglishErrorTag, MathErrorTag } from '../mistakes/schema.ts'
import type { WritingPortfolioEntry } from '../tutoring/writing-archive.ts'

/** Descriptive English totals; they never represent mastery or study time. */
export interface EnglishLearningSummary {
  listeningAttempts: number
  listeningLessons: number
  vocabulary: number
  vocabularyStates?: Record<string, LearningStatus>
  practiceAttempts?: number
  practiceLessons?: number
  roleplayAttempts?: number
  vocabularyAttempts?: number
  mistakeTags?: Partial<Record<EnglishErrorTag, number>>
  writingPortfolio?: WritingPortfolioEntry[]
}
/** Descriptive Chinese totals; they never represent mastery, recitation grades or essay scores. */
export interface ChineseLearningSummary {
  readingAttempts: number
  readingLessons: number
  wordbook: number
  wordbookByCategory: Record<ChineseWordCategory, number>
  wordbookStates?: Record<string, LearningStatus>
  mistakeTags: Partial<Record<ChineseErrorTag, number>>
  writingPortfolio?: WritingPortfolioEntry[]
}
/** Descriptive Math totals; they never represent mastery, calculation speed or aptitude scores. */
export interface MathLearningSummary {
  practiceAttempts: number
  practiceLessons: number
  notebook: number
  notebookByCategory: Record<MathNotebookCategory, number>
  notebookStates?: Record<string, LearningStatus>
  mistakeTags: Partial<Record<MathErrorTag, number>>
}
/** Authorized topic summary and one page of original answer evidence. */
export interface LearningProfileView {
  history?: { total:number; correct:number; wrong:number; partial:number; corrected:number; consolidated:number;
    recent:number; recentCorrect:number; previous:number; previousCorrect:number; latestAt:number|null }
  profile: PersonalProfile; topics: LearningTopic[]; evidence: LearningEvidence[]
  total: number; offset: number; partial: boolean; rewards: RewardView; weekly?: import('./review.ts').WeeklyReview
  english?: EnglishLearningSummary
  chinese?: ChineseLearningSummary
  math?: MathLearningSummary
  recentActivities?: RecentLearningActivity[]
  examSummary?: ExamOverviewSummary
  mistakeStates?: Record<string, LearningStatus>
  parentOverview?: ParentOverviewSummary
  unassessedCount?: number
  allEvidenceTotal?: number
  sessionSummary?: { total: number; independent: number; assisted: number; incorrect: number; pending: number }
  cadence?: import('../cadence/schema.ts').CadenceView
}
