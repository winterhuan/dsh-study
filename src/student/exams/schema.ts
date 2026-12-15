/** Study-owned paper versions and attempts; official OpenMAIC results stay separate. */
import { z } from 'zod'
import { textbookId } from '../textbooks/schema.ts'
import { mathDiagramSchema, type MathDiagram } from './math-diagram.ts'

export { mathDiagramSchema, type MathDiagram }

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
  normalizeMathOperators: z.boolean().optional(),
  normalizeTrailingZeros: z.boolean().optional(),
  normalizeRemainder: z.boolean().optional(),
  equivalentFractionDecimal: z.boolean().optional(),
  normalizeUnitAlias: z.boolean().optional(),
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
/** Supported question kinds, including math-specific and Chinese dictation/recitation/short-answer layouts. */
export const examQuestionKindSchema = z.enum(['single-choice', 'true-false', 'fill', 'calculation', 'mental-math', 'written-calculation', 'word-problem', 'dictation', 'recitation', 'short-answer'])
/** Shared reading passage bound to one or more sub-questions in a paper version. */
export const examPassageSchema = z.object({
  id,
  title: z.string().trim().min(1).max(200),
  content: z.string().trim().min(1).max(8000),
  sourceLessonId: textbookId.optional(),
}).strict()
/** One shared reading passage inside an ExamVersion. */
export type ExamPassage = z.infer<typeof examPassageSchema>
/** Printable Chinese grid or recitation-line answer style sealed with the paper version. */
export const chineseSheetStyleSchema = z.enum(['tianzi', 'pinyin-tianzi', 'recitation-lines'])
/** Printable Chinese sheet style identifier. */
export type ChineseSheetStyle = z.infer<typeof chineseSheetStyleSchema>
/** Optional Chinese dictation/recitation print and wordbook linkage metadata. */
export const chineseSheetMetaSchema = z.object({
  style: chineseSheetStyleSchema,
  pinyin: z.string().trim().max(200).optional(),
  cue: z.string().trim().max(500).optional(),
  gridCount: z.number().int().min(1).max(24).optional(),
  wordbookEntryId: textbookId.optional(),
}).strict()
/** Chinese sheet metadata sealed on one dictation or recitation question. */
export type ChineseSheetMeta = z.infer<typeof chineseSheetMetaSchema>
/** Printable English four-line handwriting or lined answer style sealed with the paper version. */
export const englishSheetStyleSchema = z.enum(['four-line', 'lined'])
/** Printable English sheet style identifier. */
export type EnglishSheetStyle = z.infer<typeof englishSheetStyleSchema>
/** Mode of a deterministic English dictation or spelling sheet question. */
export const englishDictationModeSchema = z.enum(['listen-spell', 'meaning-spell', 'context-cloze'])
/** English dictation mode identifier. */
export type EnglishDictationMode = z.infer<typeof englishDictationModeSchema>
/** Optional English dictation/spelling print and vocabulary linkage metadata. */
export const englishSheetMetaSchema = z.object({
  style: englishSheetStyleSchema,
  mode: englishDictationModeSchema,
  cue: z.string().trim().max(500).optional(),
  lineCount: z.number().int().min(1).max(6).optional(),
  wordbookEntryId: textbookId.optional(),
}).strict()
/** English sheet metadata sealed on one dictation or recitation question. */
export type EnglishSheetMeta = z.infer<typeof englishSheetMetaSchema>
/** One compact sub-item inside a mental-math question group. */
export const mentalMathSubItemSchema = z.object({
  id,
  prompt: z.string().trim().min(1).max(200),
  acceptedAnswers: z.array(z.string().trim().min(1).max(200)).min(1).max(10),
}).strict()
/** One structured partial-credit rubric checkpoint for word problems. */
export const rubricStepSchema = z.object({
  label: z.string().trim().min(1).max(120),
  points: z.number().positive().max(1000),
}).strict()
/** Reference to a verified cropped illustration from an enabled textbook page. */
export const examTextbookAssetSchema = z.object({
  bookId: textbookId,
  pageId: textbookId,
  assetPath: z.string().trim().min(1).max(200),
  caption: z.string().trim().max(200).optional(),
}).strict()
/** Verified textbook illustration reference attached to an exam question. */
export type ExamTextbookAsset = z.infer<typeof examTextbookAssetSchema>

export const examQuestionSchema = z.object({
  id,
  kind: examQuestionKindSchema,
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
  chineseSheet: chineseSheetMetaSchema.optional(),
  englishSheet: englishSheetMetaSchema.optional(),
  passageId: id.optional(),
  mathDiagram: mathDiagramSchema.optional(),
  textbookAsset: examTextbookAssetSchema.optional(),
  subItems: z.array(mentalMathSubItemSchema).min(1).max(30).optional(),
  rubricSteps: z.array(rubricStepSchema).min(1).max(8).optional(),
  rubric: text,
  concepts: z.array(conceptSchema).min(1).max(1),
}).strict().superRefine((question, ctx) => {
  if (question.kind === 'single-choice' && question.options.length < 2) ctx.addIssue({ code: 'custom', message: '单选题至少需要两个选项' })
  if (question.kind !== 'single-choice' && question.options.length) ctx.addIssue({ code: 'custom', message: '只有单选题可以包含选项' })
  if (question.kind === 'single-choice' && question.acceptedAnswers.some(answer => !question.options.includes(answer))) ctx.addIssue({ code: 'custom', message: '单选题标准答案必须来自选项' })
  if (question.subItems && question.kind !== 'mental-math') ctx.addIssue({ code: 'custom', message: '只有口算题组可以包含口算小题' })
  if (question.chineseSheet && question.kind !== 'dictation' && question.kind !== 'recitation') ctx.addIssue({ code: 'custom', message: '只有语文听写或默写题可以配置田字格样式' })
  if (question.englishSheet && question.kind !== 'dictation' && question.kind !== 'recitation') ctx.addIssue({ code: 'custom', message: '只有英语听写或默写题可以配置英语格样式' })
  if (question.rubricSteps) {
    const sum = question.rubricSteps.reduce((acc, step) => acc + step.points, 0)
    if (Math.abs(sum - question.maxPoints) > 0.01) ctx.addIssue({ code: 'custom', message: '分项评分要点分值之和须等于本题分值' })
  }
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
/** Explicit inclusive-start, exclusive-end question index slice carried on one printed A4 page. */
export const examPageRangeSchema = z.object({
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
}).strict().refine(range => range.end > range.start, '每页至少包含一道题目')
export const examVersionSchema = z.object({
  paperId: id,
  title: z.string().trim().min(1).max(200),
  subject: z.enum(['chinese', 'math', 'english', 'other']),
  bookId: textbookId,
  firstMode: attemptModeSchema.default('online'),
  scopeTitle: text,
  rules: examRulesSchema,
  passages: z.array(examPassageSchema).max(20).optional(),
  questions: z.array(examQuestionSchema).min(1).max(100),
  pageRanges: z.array(examPageRangeSchema).min(1).max(100).optional(),
  totalPoints: z.number().positive().max(10000),
}).strict().superRefine((version, ctx) => {
  if (new Set(version.questions.map(question => question.id)).size !== version.questions.length) ctx.addIssue({ code: 'custom', message: '题目 ID 不能重复' })
  if (version.passages) {
    if (new Set(version.passages.map(passage => passage.id)).size !== version.passages.length) ctx.addIssue({ code: 'custom', message: '阅读短文 ID 不能重复' })
    const passageIds = new Set(version.passages.map(passage => passage.id))
    if (version.questions.some(question => question.passageId && !passageIds.has(question.passageId))) ctx.addIssue({ code: 'custom', message: '题目引用的阅读短文不存在' })
  } else if (version.questions.some(question => question.passageId)) {
    ctx.addIssue({ code: 'custom', message: '题目引用的阅读短文不存在' })
  }
  if (version.questions.some(question => question.audio && question.audio.bookId !== version.bookId)) ctx.addIssue({ code: 'custom', message: '听力音频必须来自所选教材' })
  const total = version.questions.reduce((sum, question) => sum + question.maxPoints, 0)
  if (Math.abs(total - version.totalPoints) > 0.001) ctx.addIssue({ code: 'custom', message: '总分必须等于逐题分值之和' })
  if (version.questions.some(question => question.concepts.some(concept => concept.bookId !== version.bookId))) ctx.addIssue({ code: 'custom', message: '题目知识点必须来自所选教材' })
  if (version.pageRanges) {
    let cursor = 0
    for (const range of version.pageRanges) {
      if (range.start !== cursor || range.end > version.questions.length) {
        ctx.addIssue({ code: 'custom', message: '分页题号范围必须连续覆盖全部题目' })
        break
      }
      cursor = range.end
    }
    if (cursor !== version.questions.length) ctx.addIssue({ code: 'custom', message: '分页题号范围必须连续覆盖全部题目' })
  }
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
  workspaceId?: string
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
  hintedQuestionIds: string[]
  review: ReviewedAnswer[]
  photos: ExamPhoto[]
  result?: { score: number; totalPoints: number; confirmedAt: number; reviewerSessionId: string }
  feedback?: ReviewedAnswer[]
  rowRevision: number
}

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
  rules: examRulesSchema, questionKinds: z.array(examQuestionKindSchema).min(1).max(7),
  questionCount: z.number().int().min(1).max(50), totalPoints: z.number().positive().max(10000),
}).strict().superRefine((input, ctx) => {
  if (new Set(input.lessonIds).size !== input.lessonIds.length || new Set(input.conceptIds).size !== input.conceptIds.length || new Set(input.questionKinds).size !== input.questionKinds.length) ctx.addIssue({ code: 'custom', message: '试卷范围和题型不能重复' })
})
/** Deterministic request to build a Chinese dictation or recitation paper draft without model calls. */
export const chineseDictationPaperRequestSchema = z.object({
  requestId: id,
  paperId: id,
  title: z.string().trim().min(1).max(200),
  bookId: textbookId,
  lessonId: textbookId,
  indexSha256: hash,
  source: z.enum(['wordbook', 'lesson', 'mistakes']),
  style: chineseSheetStyleSchema,
  firstMode: attemptModeSchema.default('paper'),
  includeAudioPrompt: z.boolean().default(true),
  maskMode: z.enum(['clue', 'blind']).default('clue'),
  entryIds: z.array(textbookId).min(1).max(24).optional(),
  segmentIndexes: z.array(z.number().int().nonnegative().max(59)).min(1).max(12).optional(),
  mistakeIds: z.array(textbookId).min(1).max(24).optional(),
  pointsPerQuestion: z.number().positive().max(100).default(10),
}).strict().superRefine((value, ctx) => {
  if (value.source === 'wordbook' && !value.entryIds?.length) ctx.addIssue({ code: 'custom', message: '请至少选择 1 条语文字词' })
  if (value.source === 'lesson' && !value.segmentIndexes?.length) ctx.addIssue({ code: 'custom', message: '请至少选择 1 句课文或诗句' })
  if (value.source === 'mistakes' && !value.mistakeIds?.length) ctx.addIssue({ code: 'custom', message: '请至少选择 1 道已确认的语文错题' })
  if (value.entryIds && new Set(value.entryIds).size !== value.entryIds.length) ctx.addIssue({ code: 'custom', message: '所选语文字词不能重复' })
  if (value.segmentIndexes && new Set(value.segmentIndexes).size !== value.segmentIndexes.length) ctx.addIssue({ code: 'custom', message: '所选句子不能重复' })
  if (value.mistakeIds && new Set(value.mistakeIds).size !== value.mistakeIds.length) ctx.addIssue({ code: 'custom', message: '所选错题不能重复' })
})
/** Validated request to create a deterministic Chinese dictation or recitation paper draft. */
export type ChineseDictationPaperRequest = z.infer<typeof chineseDictationPaperRequestSchema>

/** Deterministic request to build an English dictation or spelling paper draft without model calls. */
export const englishDictationPaperRequestSchema = z.object({
  requestId: id,
  paperId: id,
  title: z.string().trim().min(1).max(200),
  bookId: textbookId,
  lessonId: textbookId,
  indexSha256: hash,
  source: z.enum(['wordbook', 'mistakes']),
  mode: englishDictationModeSchema.default('listen-spell'),
  style: englishSheetStyleSchema.default('four-line'),
  firstMode: attemptModeSchema.default('paper'),
  includeAudioPrompt: z.boolean().default(true),
  includeMeaningPrompt: z.boolean().default(true),
  entryIds: z.array(textbookId).min(1).max(24).optional(),
  mistakeIds: z.array(textbookId).min(1).max(24).optional(),
  pointsPerQuestion: z.number().positive().max(100).default(10),
}).strict().superRefine((value, ctx) => {
  if (value.source === 'wordbook' && !value.entryIds?.length) ctx.addIssue({ code: 'custom', message: '请至少选择 1 个英语生词' })
  if (value.source === 'mistakes' && !value.mistakeIds?.length) ctx.addIssue({ code: 'custom', message: '请至少选择 1 道已确认的英语错题' })
  if (value.entryIds && new Set(value.entryIds).size !== value.entryIds.length) ctx.addIssue({ code: 'custom', message: '所选英语生词不能重复' })
  if (value.mistakeIds && new Set(value.mistakeIds).size !== value.mistakeIds.length) ctx.addIssue({ code: 'custom', message: '所选错题不能重复' })
})
/** Validated request to create a deterministic English dictation or spelling paper draft. */
export type EnglishDictationPaperRequest = z.infer<typeof englishDictationPaperRequestSchema>

/** Request to create a math mistake redo (zero-LLM) or variant consolidation paper draft. */
export const mistakeExamRequestSchema = z.object({
  requestId: id,
  paperId: id,
  title: z.string().trim().min(1).max(200),
  mode: z.enum(['redo', 'variant']),
  firstMode: attemptModeSchema.default('paper'),
  rules: examRulesSchema,
  mistakeIds: z.array(textbookId).min(1).max(20),
  pointsPerQuestion: z.number().positive().max(100).default(10),
}).strict().refine(input => new Set(input.mistakeIds).size === input.mistakeIds.length, '所选错题不能重复')
/** Validated request to create a math mistake redo or variant paper draft. */
export type MistakeExamRequest = z.infer<typeof mistakeExamRequestSchema>

/** Generation constraints tied to a confirmed textbook index and selected concepts. */
export type ExamGenerationRequest = z.infer<typeof examGenerationSchema>

/** Persisted version identity and revision returned after saving or sealing a paper. */
export interface ExamVersionReceipt { paperId: string; versionId: string; versionNumber: number; sealed: boolean; version: ExamVersion; revision: number }
export interface ExamHintReceipt { attemptId: string; questionId: string; hintCount: number; hint: string }
/** Default number of standard questions placed on each printed exam page when explicit pageRanges are absent. */
export const QUESTIONS_PER_EXAM_PAGE = 3

/** Resolve explicit or default question index ranges per printed A4 page. */
export function examPageRanges(version: Pick<ExamVersion, 'questions' | 'pageRanges'>): Array<{ start: number; end: number }> {
  if (version.pageRanges?.length) return version.pageRanges
  const ranges: Array<{ start: number; end: number }> = []
  let index = 0
  const capacity = (kind: ExamQuestion['kind']) => kind === 'mental-math' ? 18 : kind === 'dictation' ? 6 : kind === 'recitation' ? 4 : QUESTIONS_PER_EXAM_PAGE
  const groupOf = (question: ExamQuestion) => question.kind === 'mental-math' ? 'mental' : question.kind === 'dictation' ? 'dictation' : question.kind === 'recitation' ? 'recitation' : 'standard'
  while (index < version.questions.length) {
    const first = version.questions[index]!
    if (first.kind === 'mental-math' && first.subItems?.length) {
      ranges.push({ start: index, end: index + 1 })
      index += 1
      continue
    }
    const perPage = capacity(first.kind)
    const firstGroup = groupOf(first)
    let end = index + 1
    while (end < version.questions.length && end - index < perPage) {
      const next = version.questions[end]!
      if (groupOf(next) !== firstGroup || (next.kind === 'mental-math' && !!next.subItems?.length)) break
      end += 1
    }
    ranges.push({ start: index, end })
    index = end
  }
  return ranges.length ? ranges : [{ start: 0, end: version.questions.length }]
}

/** Return the 1-based printed page number carrying the given 0-based question index. */
export function examQuestionPage(version: Pick<ExamVersion, 'questions' | 'pageRanges'>, questionIndex: number): number {
  const ranges = examPageRanges(version)
  const found = ranges.findIndex(range => questionIndex >= range.start && questionIndex < range.end)
  return found >= 0 ? found + 1 : Math.floor(questionIndex / QUESTIONS_PER_EXAM_PAGE) + 1
}

/** Reply from a paper command: list, version, attempt or recorded hint. */
export type ExamCommandResult =
  | { papers: ExamPaperCard[]; attempts: ExamAttemptView[]; workspaceId?: string }
  | ExamVersionReceipt
  | ExamAttemptView
  | ExamHintReceipt
