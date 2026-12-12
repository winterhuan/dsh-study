/** Study-owned paper versions and attempts; official OpenMAIC results stay separate. */
import { z } from 'zod'
import { textbookId } from '../textbooks/schema.ts'

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u)
const hash = z.string().regex(/^[a-f0-9]{64}$/u)
const text = z.string().trim().min(1).max(4000)
const conceptSchema = z.object({
  bookId: textbookId,
  indexSha256: hash,
  lessonId: textbookId,
  conceptId: textbookId,
  conceptTitle: text,
  pageId: textbookId.optional(),
  contentSha256: hash.optional(),
}).strict()
export type ExamConcept = z.infer<typeof conceptSchema>

export const answerRulesSchema = z.object({
  caseSensitive: z.boolean().default(false),
  ignoreSpaces: z.boolean().default(true),
  ignorePunctuation: z.boolean().default(false),
  ignoreHyphen: z.boolean().default(false),
  contractionInsensitive: z.boolean().default(false),
}).strict()
export type AnswerRules = z.infer<typeof answerRulesSchema>

export const examAudioPromptSchema = z.object({
  kind: z.enum(['recording', 'tts']), audioId: textbookId.optional(), sha256: hash.optional(),
  startSeconds: z.number().nonnegative().optional(), endSeconds: z.number().nonnegative().optional(),
  text: z.string().trim().min(1).max(1200).optional(), showText: z.boolean().default(false),
}).strict().superRefine((audio, ctx) => {
  if (audio.kind === 'recording' && (!audio.audioId || !audio.sha256)) ctx.addIssue({ code: 'custom', message: '课本录音须绑定音频 ID 和摘要' })
  if (audio.kind === 'tts' && !audio.text) ctx.addIssue({ code: 'custom', message: '朗读文本不能为空' })
  if (audio.startSeconds !== undefined && audio.endSeconds !== undefined && audio.endSeconds <= audio.startSeconds) ctx.addIssue({ code: 'custom', message: '听力片段结束时间必须大于开始时间' })
})
export const examQuestionAudioSchema = z.object({
  bookId: textbookId, audioId: textbookId, sha256: hash, title: z.string().trim().min(1).max(200),
  segmentStart: z.number().nonnegative().optional(), segmentEnd: z.number().positive().optional(),
}).strict().superRefine((audio, ctx) => {
  if (audio.segmentEnd !== undefined && audio.segmentStart !== undefined && audio.segmentEnd <= audio.segmentStart) ctx.addIssue({ code: 'custom', message: '听力片段结束时间必须大于开始时间' })
})
export const examQuestionSchema = z.object({
  id,
  kind: z.enum(['single-choice', 'true-false', 'fill', 'calculation']),
  prompt: text,
  options: z.array(text).max(12).default([]),
  maxPoints: z.number().positive().max(1000),
  acceptedAnswers: z.array(text).min(1).max(20),
  hint: z.string().trim().max(2000).default(''),
  normalizeSpaces: z.boolean().default(true),
  caseSensitive: z.boolean().default(false),
  answerRules: answerRulesSchema.optional(),
  audio: examQuestionAudioSchema.optional(),
  audioPrompt: examAudioPromptSchema.optional(),
  rubric: text,
  concepts: z.array(conceptSchema).min(1).max(1),
}).strict().superRefine((question, ctx) => {
  if (question.kind === 'single-choice' && question.options.length < 2) ctx.addIssue({ code: 'custom', message: '单选题至少需要两个选项' })
  if (question.kind !== 'single-choice' && question.options.length) ctx.addIssue({ code: 'custom', message: '只有单选题可以包含选项' })
  if (question.kind === 'single-choice' && question.acceptedAnswers.some(answer => !question.options.includes(answer))) ctx.addIssue({ code: 'custom', message: '单选题标准答案必须来自选项' })
  if (new Set(question.concepts.map(item => JSON.stringify(item))).size !== question.concepts.length) ctx.addIssue({ code: 'custom', message: '同一道题不能重复关联知识点' })
})
/** One paper question with scoring rules and references to reviewed textbook concepts. */
export type ExamQuestion = z.infer<typeof examQuestionSchema>

export const examRulesSchema = z.object({
  kind: z.enum(['quiz', 'exam']),
  feedback: z.enum(['per-question', 'after-submit']),
  timeLimitMinutes: z.number().int().min(0).max(600).nullable(),
  hintsAllowed: z.boolean(),
}).strict().superRefine((rules, ctx) => {
  if (rules.kind === 'exam' && (rules.hintsAllowed || rules.feedback !== 'after-submit')) ctx.addIssue({ code: 'custom', message: '考试交卷前不能提供提示或逐题反馈' })
})
export type ExamRules = z.infer<typeof examRulesSchema>

export const attemptModeSchema = z.enum(['online', 'paper'])
export const examVersionSchema = z.object({
  paperId: id,
  title: z.string().trim().min(1).max(200),
  subject: z.enum(['chinese', 'math', 'english', 'other']),
  bookId: textbookId,
  firstMode: attemptModeSchema.default('online'),
  scopeTitle: text,
  rules: examRulesSchema,
  questions: z.array(examQuestionSchema).min(1).max(100),
  totalPoints: z.number().positive().max(10000),
}).strict().superRefine((version, ctx) => {
  if (new Set(version.questions.map(question => question.id)).size !== version.questions.length) ctx.addIssue({ code: 'custom', message: '题目 ID 不能重复' })
  if (version.questions.some(question => question.audio && question.audio.bookId !== version.bookId)) ctx.addIssue({ code: 'custom', message: '听力音频必须来自所选教材' })
  const total = version.questions.reduce((sum, question) => sum + question.maxPoints, 0)
  if (Math.abs(total - version.totalPoints) > 0.001) ctx.addIssue({ code: 'custom', message: '总分必须等于逐题分值之和' })
  if (version.questions.some(question => question.concepts.some(concept => concept.bookId !== version.bookId))) ctx.addIssue({ code: 'custom', message: '题目知识点必须来自所选教材' })
})
/** Complete content snapshot saved as a draft or sealed Study paper version. */
export type ExamVersion = z.infer<typeof examVersionSchema>

export const answerInputSchema = z.object({
  questionId: id,
  response: z.string().max(8000),
  hintCount: z.number().int().min(0).default(0),
  updatedAt: z.number().int().nonnegative(),
}).strict()
export type ExamAnswerInput = z.infer<typeof answerInputSchema>

export const answerStatusSchema = z.enum(['correct', 'incorrect', 'partial', 'blank', 'unreadable', 'pending'])
export const reviewedAnswerSchema = z.object({
  questionId: id,
  response: z.string().max(8000),
  status: answerStatusSchema,
  score: z.number().min(0).max(1000).nullable(),
  reason: z.string().trim().max(2000),
}).strict()
/** One transcribed or online response with its current review status and score. */
export type ReviewedAnswer = z.infer<typeof reviewedAnswerSchema>

export const examPhotoSchema = z.object({
  id,
  attemptId: id,
  pageNumber: z.number().int().positive().max(100),
  sha256: hash,
  mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  state: z.enum(['received', 'selected', 'rejected']),
  createdAt: z.number().int().nonnegative(),
}).strict()
/** Retained source image metadata for one page of a paper attempt. */
export type ExamPhoto = z.infer<typeof examPhotoSchema>

/** Summary of a paper's latest version and most recent attempt. */
export interface ExamPaperCard {
  id: string
  title: string
  subject: ExamVersion['subject']
  bookId: string
  versionId: string
  versionNumber: number
  sealed: boolean
  state: 'draft' | 'in-progress' | 'awaiting-pages' | 'submitted' | 'review' | 'confirmed'
  questionCount: number
  totalPoints: number
  latestAttemptId?: string
  createdAt: number
}
/** Current answers, review state, photos and result for one online or paper attempt. */
export interface ExamAttemptView {
  id: string
  code: string
  paperId: string
  versionId: string
  versionNumber: number
  title: string
  subject: ExamVersion['subject']
  scopeTitle: string
  mode: z.infer<typeof attemptModeSchema>
  state: 'in-progress' | 'awaiting-pages' | 'submitted' | 'review' | 'confirmed'
  startedAt: number
  expectedPageCount: number
  submittedAt?: number
  actualDate?: string
  durationMinutes?: number
  answers: ExamAnswerInput[]
  review: ReviewedAnswer[]
  photos: ExamPhoto[]
  result?: { score: number; totalPoints: number; confirmedAt: number; reviewerSessionId: string }
  feedback?: ReviewedAnswer[]
  rowRevision: number
}

const examQuestionKindSchema = z.enum(['single-choice', 'true-false', 'fill', 'calculation'])
export const examCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }).strict(),
  z.object({ action: z.literal('get-version'), versionId: id }).strict(),
  z.object({ action: z.literal('get-attempt'), attemptId: id }).strict(),
  z.object({ action: z.literal('save-draft'), requestId: id, version: examVersionSchema, versionId: id.optional(), revision: z.number().int().nonnegative().optional() }).strict().refine(c => (c.versionId === undefined) === (c.revision === undefined), 'Draft revision identity must be complete'),
  z.object({ action: z.literal('seal'), requestId: id, paperId: id, versionId: id, revision: z.number().int().nonnegative() }).strict(),
  z.object({ action: z.literal('new-version'), requestId: id, paperId: id, versionId: id }).strict(),
  z.object({ action: z.literal('start'), requestId: id, paperId: id, versionId: id, mode: attemptModeSchema }).strict(),
  z.object({ action: z.literal('answer'), requestId: id, attemptId: id, answer: answerInputSchema }).strict(),
  z.object({ action: z.literal('hint'), requestId: id, attemptId: id, questionId: id }).strict(),
  z.object({ action: z.literal('submit'), requestId: id, attemptId: id }).strict(),
  z.object({ action: z.literal('review'), requestId: id, attemptId: id, revision: z.number().int().positive(), actualDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u).refine(value => !Number.isNaN(Date.parse(value + 'T00:00:00Z'))).nullable().optional(), durationMinutes: z.number().int().min(0).max(600).nullable().optional(), answers: z.array(reviewedAnswerSchema).min(1).max(100) }).strict(),
  z.object({ action: z.literal('confirm'), requestId: id, attemptId: id, revision: z.number().int().positive() }).strict(),
  z.object({ action: z.literal('correct'), requestId: id, attemptId: id, question: reviewedAnswerSchema, revision: z.number().int().positive() }).strict(),
  z.object({ action: z.literal('recognize'), requestId: id, attemptId: id }).strict(),
  z.object({ action: z.literal('select-photo'), requestId: id, attemptId: id, pageNumber: z.number().int().positive().max(100), photoId: id, revision: z.number().int().positive() }).strict(),
])
/** Validated read or mutation request for a paper or attempt in one workspace. */
export type ExamCommand = z.infer<typeof examCommandSchema>

export const examGenerationSchema = z.object({
  requestId: id, paperId: id, title: text, subject: z.enum(['chinese', 'math', 'english', 'other']), bookId: textbookId, firstMode: attemptModeSchema,
  scopeTitle: text, indexSha256: hash, lessonIds: z.array(textbookId).min(1).max(20), conceptIds: z.array(textbookId).min(1).max(100),
  rules: examRulesSchema, questionKinds: z.array(examQuestionKindSchema).min(1).max(4),
  questionCount: z.number().int().min(1).max(50), totalPoints: z.number().positive().max(10000),
}).strict().superRefine((input, ctx) => {
  if (new Set(input.lessonIds).size !== input.lessonIds.length || new Set(input.conceptIds).size !== input.conceptIds.length || new Set(input.questionKinds).size !== input.questionKinds.length) ctx.addIssue({ code: 'custom', message: '试卷范围和题型不能重复' })
})
/** Generation constraints tied to a confirmed textbook index and selected concepts. */
export type ExamGenerationRequest = z.infer<typeof examGenerationSchema>

/** Persisted version identity and revision returned after saving or sealing a paper. */
export interface ExamVersionReceipt { paperId: string; versionId: string; versionNumber: number; sealed: boolean; version: ExamVersion; revision: number }
export interface ExamHintReceipt { attemptId: string; questionId: string; hintCount: number; hint: string }
/** Number of questions placed on each printed exam page. */
export const QUESTIONS_PER_EXAM_PAGE = 3

/** Reply from a paper command: list, version, attempt or recorded hint. */
export type ExamCommandResult =
  | { papers: ExamPaperCard[]; attempts: ExamAttemptView[]; workspaceId?: string }
  | ExamVersionReceipt
  | ExamAttemptView
  | ExamHintReceipt
