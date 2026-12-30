/** Study-owned paper versions and attempts; official OpenMAIC results stay separate. */
import type { WorkbookMaterial } from '../workbooks/schema.ts'
import { z } from 'zod'
import { textbookId } from '../textbooks/schema.ts'
import { mathDiagramSchema, type MathDiagram } from './math-diagram.ts'
import { responseEvidenceSchema } from '../mistakes/schema.ts'

export { mathDiagramSchema, type MathDiagram }

const id = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u)
const hash = z.string().regex(/^[a-f0-9]{64}$/u)
const text = z.string().trim().min(1).max(4000)
const hasDuplicates = <T>(items: readonly T[]) => new Set(items).size !== items.length

const conceptSchema = z.object({
  bookId: textbookId, indexSha256: hash, lessonId: textbookId, conceptId: textbookId, conceptTitle: text,
  pageId: textbookId.optional(), contentSha256: hash.optional(),
}).strict()
/** Verified textbook concept bound to an exam question. */
export type ExamConcept = z.infer<typeof conceptSchema>

/** Normalization rules schema for objective exam and practice answers. */
export const answerRulesSchema = z.object({
  caseSensitive: z.boolean().default(false), ignoreSpaces: z.boolean().default(true),
  ignorePunctuation: z.boolean().default(false), ignoreHyphen: z.boolean().default(false),
  contractionInsensitive: z.boolean().default(false), normalizeMathOperators: z.boolean().optional(),
  normalizeTrailingZeros: z.boolean().optional(), normalizeRemainder: z.boolean().optional(),
  equivalentFractionDecimal: z.boolean().optional(), normalizeUnitAlias: z.boolean().optional(),
}).strict()
/** Normalization rules sealed onto an exam or practice question. */
export type AnswerRules = z.infer<typeof answerRulesSchema>

/** Baseline answer-matching rules with all optional normalizations disabled. */
export const DEFAULT_ANSWER_RULES: Readonly<Required<AnswerRules>> = {
  caseSensitive: false, ignoreSpaces: true, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false,
  normalizeMathOperators: false, normalizeTrailingZeros: false, normalizeRemainder: false, equivalentFractionDecimal: false, normalizeUnitAlias: false,
}

/** Build a complete `AnswerRules` object from `DEFAULT_ANSWER_RULES` plus explicit overrides. */
export function makeAnswerRules(overrides?: Partial<AnswerRules>): Required<AnswerRules> { return { ...DEFAULT_ANSWER_RULES, ...overrides } }

/** Subject-tuned `AnswerRules` presets shared by exams, dictation sheets, cadence papers, and practice. */
export const SUBJECT_ANSWER_RULES = {
  chinese: makeAnswerRules({ ignorePunctuation: true }),
  english: makeAnswerRules({ ignorePunctuation: true, ignoreHyphen: true, contractionInsensitive: true }),
  math: makeAnswerRules({ normalizeMathOperators: true, normalizeTrailingZeros: true, normalizeRemainder: true }),
} as const

/** Deterministically infer an exam question kind from subject, prompt text, and reference answer. */
export function inferExamQuestionKind(subject: 'math' | 'chinese' | 'english', prompt: string, reference = ''): ExamQuestion['kind'] {
  if (subject === 'math') {
    if (/竖式|脱式/u.test(prompt)) return 'written-calculation'
    return prompt.length >= 28 || /问[:：]|一共|还剩|原来|多少[个盆米元只本页]/u.test(prompt) ? 'word-problem' : 'calculation'
  }
  if (subject === 'chinese') {
    if (/看拼音|拼一拼|听写/u.test(prompt)) return 'dictation'
    if (/默写|背诵/u.test(prompt)) return 'recitation'
    return /_{2,}|（\s*）|\(\s*\)/u.test(prompt) ? 'fill' : 'short-answer'
  }
  if (/_{2,}|\(\s*\)|（\s*）/u.test(prompt)) return 'fill'
  return reference.split(/\s+/u).filter(Boolean).length >= 5 || /仿写|改写|回答|write|answer/iu.test(prompt) ? 'short-answer' : 'fill'
}

/** Optional recording or TTS audio prompt attached to an exam question. */
export const examAudioPromptSchema = z.object({
  kind: z.enum(['recording', 'tts']), audioId: textbookId.optional(), sha256: hash.optional(),
  startSeconds: z.number().nonnegative().optional(), endSeconds: z.number().nonnegative().optional(),
  text: z.string().trim().min(1).max(1200).optional(), showText: z.boolean().default(false),
}).strict().superRefine((audio, ctx) => {
  if (audio.kind === 'recording' && (!audio.audioId || !audio.sha256)) ctx.addIssue({ code: 'custom', message: '课本录音须绑定音频 ID 和摘要' })
  if (audio.kind === 'tts' && !audio.text) ctx.addIssue({ code: 'custom', message: '朗读文本不能为空' })
  if (audio.startSeconds !== undefined && audio.endSeconds !== undefined && audio.endSeconds <= audio.startSeconds) ctx.addIssue({ code: 'custom', message: '听力片段结束时间必须大于开始时间' })
})

/** Textbook audio recording segment bound to an exam listening question. */
export const examQuestionAudioSchema = z.object({
  bookId: textbookId, audioId: textbookId, sha256: hash, title: z.string().trim().min(1).max(200),
  segmentStart: z.number().nonnegative().optional(), segmentEnd: z.number().positive().optional(),
}).strict().superRefine((audio, ctx) => {
  if (audio.segmentEnd !== undefined && audio.segmentStart !== undefined && audio.segmentEnd <= audio.segmentStart) ctx.addIssue({ code: 'custom', message: '听力片段结束时间必须大于开始时间' })
})

/** Supported question kinds, including math-specific and Chinese dictation/recitation/short-answer layouts. */
export const examQuestionKindSchema = z.enum(['single-choice', 'true-false', 'fill', 'calculation', 'mental-math', 'written-calculation', 'word-problem', 'dictation', 'recitation', 'short-answer'])

/** Shared reading passage bound to one or more sub-questions in a paper version. */
export const examPassageSchema = z.object({ id, title: z.string().trim().min(1).max(200), content: z.string().trim().min(1).max(8000), sourceLessonId: textbookId.optional() }).strict()
/** One shared reading passage inside an ExamVersion. */
export type ExamPassage = z.infer<typeof examPassageSchema>

/** Printable Chinese grid or recitation-line answer style sealed with the paper version. */
export const chineseSheetStyleSchema = z.enum(['tianzi', 'pinyin-tianzi', 'recitation-lines'])
/** Printable Chinese sheet style identifier. */
export type ChineseSheetStyle = z.infer<typeof chineseSheetStyleSchema>
/** Optional Chinese dictation/recitation print and wordbook linkage metadata. */
export const chineseSheetMetaSchema = z.object({
  style: chineseSheetStyleSchema, pinyin: z.string().trim().max(200).optional(), cue: z.string().trim().max(500).optional(),
  gridCount: z.number().int().min(1).max(24).optional(), wordbookEntryId: textbookId.optional(),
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
  style: englishSheetStyleSchema, mode: englishDictationModeSchema, cue: z.string().trim().max(500).optional(),
  lineCount: z.number().int().min(1).max(6).optional(), wordbookEntryId: textbookId.optional(),
}).strict()
/** English sheet metadata sealed on one dictation or recitation question. */
export type EnglishSheetMeta = z.infer<typeof englishSheetMetaSchema>

/** One compact sub-item inside a mental-math question group. */
export const mentalMathSubItemSchema = z.object({ id, prompt: z.string().trim().min(1).max(200), acceptedAnswers: z.array(z.string().trim().min(1).max(200)).min(1).max(10) }).strict()
/** One structured partial-credit rubric checkpoint for word problems. */
export const rubricStepSchema = z.object({ label: z.string().trim().min(1).max(120), points: z.number().positive().max(1000) }).strict()
/** Reference to a verified cropped illustration from an enabled textbook page. */
export const examTextbookAssetSchema = z.object({ bookId: textbookId, pageId: textbookId, assetPath: z.string().trim().min(1).max(200), caption: z.string().trim().max(200).optional() }).strict()
/** Verified textbook illustration reference attached to an exam question. */
export type ExamTextbookAsset = z.infer<typeof examTextbookAssetSchema>

/** Practice mode a workbook question was classified into when bridged into an exam paper. */
export const examWorkbookModeSchema = z.enum(['written', 'oral', 'visual'])
/** Practice mode type for a workbook-bridged exam question. */
export type ExamWorkbookMode = z.infer<typeof examWorkbookModeSchema>
/** Optional workbook page source reference attached to an exam question bridged from a workbook page. */
export const examWorkbookRefSchema = z.object({
  questionIndex: z.number().int().min(0).max(99).optional(),
  workbookId: textbookId,
  pageId: textbookId,
  photoId: textbookId.optional(),
  knowledgePointIds: z.array(z.string().uuid()).min(1).max(20).refine(ids => !hasDuplicates(ids)).optional(),
  pageNumber: z.number().int().min(1).max(9999),
  printedPage: z.string().trim().max(40).optional(),
  mode: examWorkbookModeSchema,
}).strict()
/** Source reference of a question bridged from a workbook page, including its oral/visual mode. */
export type ExamWorkbookRef = z.infer<typeof examWorkbookRefSchema>

/** Validated exam question schema with cross-field invariants. */
export const examQuestionSchema = z.object({
  bankQuestionId: z.string().min(1).max(256).optional(),
  id, kind: examQuestionKindSchema, prompt: text, options: z.array(text).max(12).default([]),
  maxPoints: z.number().positive().max(1000), acceptedAnswers: z.array(text).max(20),
  hint: z.string().trim().max(2000).default(''), normalizeSpaces: z.boolean().default(true), caseSensitive: z.boolean().default(false),
  answerRules: answerRulesSchema.optional(), audio: examQuestionAudioSchema.optional(), audioPrompt: examAudioPromptSchema.optional(),
  chineseSheet: chineseSheetMetaSchema.optional(), englishSheet: englishSheetMetaSchema.optional(), passageId: id.optional(),
  mistakeRef: z.object({ mistakeId: textbookId, revision: z.number().int().positive(), mode: z.enum(['redo', 'variant']) }).strict().optional(),
  mathDiagram: mathDiagramSchema.optional(), textbookAsset: examTextbookAssetSchema.optional(), workbookRef: examWorkbookRefSchema.optional(),
  subItems: z.array(mentalMathSubItemSchema).min(1).max(30).optional(), rubricSteps: z.array(rubricStepSchema).min(1).max(8).optional(),
  rubric: text, concepts: z.array(conceptSchema).max(20).default([]),
}).strict().superRefine((q, ctx) => {
  if (!q.acceptedAnswers.length && !(q.kind==='short-answer' && (q.bankQuestionId || q.workbookRef || q.mistakeRef?.mode==='redo'))) ctx.addIssue({code:'custom',message:'请先填写参考答案'})
  if (q.kind === 'single-choice' && q.options.length < 2) ctx.addIssue({ code: 'custom', message: '单选题至少需要两个选项' })
  if (q.kind !== 'single-choice' && q.options.length) ctx.addIssue({ code: 'custom', message: '只有单选题可以包含选项' })
  if (q.kind === 'single-choice' && q.acceptedAnswers.some(answer => !q.options.includes(answer))) ctx.addIssue({ code: 'custom', message: '单选题标准答案必须来自选项' })
  if (q.subItems && q.kind !== 'mental-math' && q.kind !== 'fill') ctx.addIssue({ code: 'custom', message: '只有口算题组或多空填空题可以包含分项答案' })
  if (q.chineseSheet && q.kind !== 'dictation' && q.kind !== 'recitation') ctx.addIssue({ code: 'custom', message: '只有语文听写或默写题可以配置田字格样式' })
  if (q.englishSheet && q.kind !== 'dictation' && q.kind !== 'recitation') ctx.addIssue({ code: 'custom', message: '只有英语听写或默写题可以配置英语格样式' })
  if (q.rubricSteps && Math.abs(q.rubricSteps.reduce((acc, s) => acc + s.points, 0) - q.maxPoints) > 0.01) ctx.addIssue({ code: 'custom', message: '分项评分要点分值之和须等于本题分值' })
  if (hasDuplicates(q.concepts.map(item => JSON.stringify(item)))) ctx.addIssue({ code: 'custom', message: '同一道题不能重复关联知识点' })
})
/** One paper question with scoring rules and references to reviewed textbook concepts. */
export type ExamQuestion = z.infer<typeof examQuestionSchema>

/** Quiz or exam feedback, timing, and hint rules schema. */
export const examRulesSchema = z.object({
  kind: z.enum(['quiz', 'exam']), feedback: z.enum(['per-question', 'after-submit']),
  timeLimitMinutes: z.number().int().min(0).max(600).nullable(), hintsAllowed: z.boolean(),
}).strict().superRefine((rules, ctx) => {
  if (rules.kind === 'exam' && (rules.hintsAllowed || rules.feedback !== 'after-submit')) ctx.addIssue({ code: 'custom', message: '考试交卷前不能提供提示或逐题反馈' })
})
/** Sealed quiz or exam rules configuration. */
export type ExamRules = z.infer<typeof examRulesSchema>

/** Delivery mode for an exam attempt (`online` or printable `paper`). */
export const attemptModeSchema = z.enum(['online', 'paper'])
/** Explicit inclusive-start, exclusive-end question index slice carried on one printed A4 page. */
export const examPageRangeSchema = z.object({ start: z.number().int().nonnegative(), end: z.number().int().positive() }).strict().refine(range => range.end > range.start, '每页至少包含一道题目')

/** Complete paper version schema validated before saving or sealing. */
export const examVersionSchema = z.object({
  paperId: id, title: z.string().trim().min(1).max(200), subject: z.enum(['chinese', 'math', 'english', 'other']),
  bookId: textbookId.or(z.literal('')), firstMode: attemptModeSchema.default('online'), scopeTitle: text, rules: examRulesSchema,
  passages: z.array(examPassageSchema).max(20).optional(), questions: z.array(examQuestionSchema).min(1).max(100),
  pageRanges: z.array(examPageRangeSchema).min(1).max(100).optional(), totalPoints: z.number().positive().max(10000),
}).strict().superRefine((v, ctx) => {
  if (!v.bookId && v.questions.some(q=>!q.bankQuestionId || q.audio || q.workbookRef || q.concepts.length || q.textbookAsset || q.audioPrompt?.kind==='recording')) ctx.addIssue({code:'custom',message:'请核对题目教材来源'})
  if (hasDuplicates(v.questions.map(q => q.id))) ctx.addIssue({ code: 'custom', message: '题目 ID 不能重复' })
  if (v.passages) {
    if (hasDuplicates(v.passages.map(p => p.id))) ctx.addIssue({ code: 'custom', message: '阅读短文 ID 不能重复' })
    const passageIds = new Set(v.passages.map(p => p.id))
    if (v.questions.some(q => q.passageId && !passageIds.has(q.passageId))) ctx.addIssue({ code: 'custom', message: '题目引用的阅读短文不存在' })
  } else if (v.questions.some(q => q.passageId)) ctx.addIssue({ code: 'custom', message: '题目引用的阅读短文不存在' })
  if (v.questions.some(q => q.audio && q.audio.bookId !== v.bookId)) ctx.addIssue({ code: 'custom', message: '听力音频必须来自所选教材' })
  if (Math.abs(v.questions.reduce((sum, q) => sum + q.maxPoints, 0) - v.totalPoints) > 0.001) ctx.addIssue({ code: 'custom', message: '总分必须等于逐题分值之和' })
  if (v.questions.some(q => q.concepts.some(c => c.bookId !== v.bookId))) ctx.addIssue({ code: 'custom', message: '题目知识点必须来自所选教材' })
  if (v.pageRanges) {
    let cursor = 0
    for (const range of v.pageRanges) {
      if (range.start !== cursor || range.end > v.questions.length) { cursor = -1; break }
      cursor = range.end
    }
    if (cursor !== v.questions.length) ctx.addIssue({ code: 'custom', message: '分页题号范围必须连续覆盖全部题目' })
  }
})
/** Complete content snapshot saved as a draft or sealed Study paper version. */
export type ExamVersion = z.infer<typeof examVersionSchema>

/** Online answer submission schema for one question. */
export const answerInputSchema = z.object({ questionId: id, response: z.string().max(8000), hintCount: z.number().int().min(0).default(0), updatedAt: z.number().int().nonnegative() }).strict()
/** One online learner answer entry. */
export type ExamAnswerInput = z.infer<typeof answerInputSchema>

/** Review status enum for one exam answer. */
export const answerStatusSchema = z.enum(['correct', 'incorrect', 'partial', 'blank', 'unreadable', 'pending'])
/** Reviewed answer entry schema with score and reason. */
export const reviewedAnswerSchema = z.object({ questionId: id, response: z.string().max(8000), responseEvidence: responseEvidenceSchema.optional(), status: answerStatusSchema, score: z.number().min(0).max(1000).nullable(), reason: z.string().trim().max(2000) }).strict()
/** One transcribed or online response with its current review status and score. */
export type ReviewedAnswer = z.infer<typeof reviewedAnswerSchema>

/** Retained source photo metadata schema for one page of a paper attempt. */
export const examPhotoSchema = z.object({
  id, attemptId: id, pageNumber: z.number().int().positive().max(100), sha256: hash,
  mediaType: z.enum(['image/jpeg', 'image/png', 'image/webp']), state: z.enum(['received', 'selected', 'rejected']), createdAt: z.number().int().nonnegative(),
}).strict()
/** Retained source image metadata for one page of a paper attempt. */
export type ExamPhoto = z.infer<typeof examPhotoSchema>

/** Summary of a paper's latest version and most recent attempt. */
export interface ExamPaperCard {
  id: string; title: string; subject: ExamVersion['subject']; bookId: string; versionId: string; versionNumber: number
  sealed: boolean; state: 'draft' | 'in-progress' | 'awaiting-pages' | 'submitted' | 'review' | 'confirmed'
  questionCount: number; totalPoints: number; latestAttemptId?: string; createdAt: number
}
/** Current answers, review state, photos and result for one online or paper attempt. */
export interface ExamAttemptView {
  workspaceId?: string; id: string; code: string; paperId: string; versionId: string; versionNumber: number
  title: string; subject: ExamVersion['subject']; scopeTitle: string; mode: z.infer<typeof attemptModeSchema>
  state: 'in-progress' | 'awaiting-pages' | 'submitted' | 'review' | 'confirmed'; startedAt: number; expectedPageCount: number
  submittedAt?: number; actualDate?: string; durationMinutes?: number; answers: ExamAnswerInput[]; hintedQuestionIds: string[]
  review: ReviewedAnswer[]; photos: ExamPhoto[]
  result?: { score: number; totalPoints: number; confirmedAt: number; reviewerSessionId: string }
  feedback?: ReviewedAnswer[]; rowRevision: number
}

/** Discriminated command schema accepted by `ExamStore.command`. */
export const examCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }).strict(),
  z.object({ action: z.literal('get-version'), versionId: id, attemptId: id.optional() }).strict(),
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

/** Model-backed exam generation request schema. */
export const examGenerationSchema = z.object({
  requestId: id, paperId: id, title: text, subject: z.enum(['chinese', 'math', 'english', 'other']), bookId: textbookId, firstMode: attemptModeSchema,
  scopeTitle: text, indexSha256: hash, lessonIds: z.array(textbookId).min(1).max(20), conceptIds: z.array(textbookId).min(1).max(100),
  rules: examRulesSchema, questionKinds: z.array(examQuestionKindSchema).min(1).max(7),
  questionCount: z.number().int().min(1).max(50), totalPoints: z.number().positive().max(10000),
}).strict().superRefine((input, ctx) => {
  if (hasDuplicates(input.lessonIds) || hasDuplicates(input.conceptIds) || hasDuplicates(input.questionKinds)) ctx.addIssue({ code: 'custom', message: '试卷范围和题型不能重复' })
})

/** Deterministic request to build a Chinese dictation or recitation paper draft without model calls. */
export const chineseDictationPaperRequestSchema = z.object({
  requestId: id, paperId: id, title: z.string().trim().min(1).max(200), bookId: textbookId, lessonId: textbookId, indexSha256: hash,
  source: z.enum(['wordbook', 'lesson', 'mistakes']), style: chineseSheetStyleSchema, firstMode: attemptModeSchema.default('paper'),
  includeAudioPrompt: z.boolean().default(true), maskMode: z.enum(['clue', 'blind']).default('clue'),
  entryIds: z.array(textbookId).min(1).max(24).optional(), segmentIndexes: z.array(z.number().int().nonnegative().max(59)).min(1).max(12).optional(),
  mistakeIds: z.array(textbookId).min(1).max(24).optional(), pointsPerQuestion: z.number().positive().max(100).default(10),
}).strict().superRefine((v, ctx) => {
  if (v.source === 'wordbook' && !v.entryIds?.length) ctx.addIssue({ code: 'custom', message: '请至少选择 1 条语文字词' })
  if (v.source === 'lesson' && !v.segmentIndexes?.length) ctx.addIssue({ code: 'custom', message: '请至少选择 1 句课文或诗句' })
  if (v.source === 'mistakes' && !v.mistakeIds?.length) ctx.addIssue({ code: 'custom', message: '请至少选择 1 道已确认的语文错题' })
  if (v.entryIds && hasDuplicates(v.entryIds)) ctx.addIssue({ code: 'custom', message: '所选语文字词不能重复' })
  if (v.segmentIndexes && hasDuplicates(v.segmentIndexes)) ctx.addIssue({ code: 'custom', message: '所选句子不能重复' })
  if (v.mistakeIds && hasDuplicates(v.mistakeIds)) ctx.addIssue({ code: 'custom', message: '所选错题不能重复' })
})
/** Validated request to create a deterministic Chinese dictation or recitation paper draft. */
export type ChineseDictationPaperRequest = z.infer<typeof chineseDictationPaperRequestSchema>

/** Deterministic request to build an English dictation or spelling paper draft without model calls. */
export const englishDictationPaperRequestSchema = z.object({
  requestId: id, paperId: id, title: z.string().trim().min(1).max(200), bookId: textbookId, lessonId: textbookId, indexSha256: hash,
  source: z.enum(['wordbook', 'mistakes']), mode: englishDictationModeSchema.default('listen-spell'), style: englishSheetStyleSchema.default('four-line'),
  firstMode: attemptModeSchema.default('paper'), includeAudioPrompt: z.boolean().default(true), includeMeaningPrompt: z.boolean().default(true),
  entryIds: z.array(textbookId).min(1).max(24).optional(), mistakeIds: z.array(textbookId).min(1).max(24).optional(),
  pointsPerQuestion: z.number().positive().max(100).default(10),
}).strict().superRefine((v, ctx) => {
  if (v.source === 'wordbook' && !v.entryIds?.length) ctx.addIssue({ code: 'custom', message: '请至少选择 1 个英语生词' })
  if (v.source === 'mistakes' && !v.mistakeIds?.length) ctx.addIssue({ code: 'custom', message: '请至少选择 1 道已确认的英语错题' })
  if (v.entryIds && hasDuplicates(v.entryIds)) ctx.addIssue({ code: 'custom', message: '所选英语生词不能重复' })
  if (v.mistakeIds && hasDuplicates(v.mistakeIds)) ctx.addIssue({ code: 'custom', message: '所选错题不能重复' })
})
/** Validated request to create a deterministic English dictation or spelling paper draft. */
export type EnglishDictationPaperRequest = z.infer<typeof englishDictationPaperRequestSchema>

/** Request to create a math mistake redo (zero-LLM) or variant consolidation paper draft. */
export const mistakeExamRequestSchema = z.object({
  requestId: id, paperId: id, title: z.string().trim().min(1).max(200), mode: z.enum(['redo', 'variant']),
  firstMode: attemptModeSchema.default('paper'), rules: examRulesSchema,
  mistakeIds: z.array(textbookId).min(1).max(20), pointsPerQuestion: z.number().positive().max(100).default(10),
}).strict().refine(input => !hasDuplicates(input.mistakeIds), '所选错题不能重复')
/** Validated request to create a math mistake redo or variant paper draft. */
export type MistakeExamRequest = z.infer<typeof mistakeExamRequestSchema>

/** Deterministic request to bridge workbook practice pages into the structured Exams paper engine. */
export const workbookPaperRequestSchema = z.object({
  requestId: id, paperId: id, bookId: textbookId, workbookId: textbookId, lessonId: textbookId.optional(),
  pageIds: z.array(textbookId).min(1).max(20), firstMode: attemptModeSchema.default('online'),
  startNow: z.boolean().default(true), onlyUnfinished: z.boolean().default(true),
  title: z.string().trim().max(160).optional(),
}).strict().refine(input => !hasDuplicates(input.pageIds), '所选练习页不能重复')
/** Validated request to bridge workbook practice pages into the structured Exams paper engine. */
export type WorkbookPaperRequest = z.infer<typeof workbookPaperRequestSchema>
/** Reply after creating and optionally starting a workbook practice paper. */
export interface WorkbookPaperReply {
  versionId: string
  attemptId?: string
  receipt: ExamVersionReceipt
}
/** Generation constraints tied to a confirmed textbook index and selected concepts. */
export type ExamGenerationRequest = z.infer<typeof examGenerationSchema>

/** Persisted version identity and revision returned after saving or sealing a paper. */
export interface ExamVersionReceipt { materials?: Record<string, WorkbookMaterial[]>; source?: 'school' | 'generated'; paperId: string; versionId: string; versionNumber: number; sealed: boolean; version: ExamVersion; revision: number }
/** Persisted hint acknowledgement returned when a learner requests a hint during an online quiz. */
export interface ExamHintReceipt { attemptId: string; questionId: string; hintCount: number; hint: string }
/** Default number of standard questions placed on each printed exam page when explicit pageRanges are absent. */
export const QUESTIONS_PER_EXAM_PAGE = 3

/** Resolve explicit or default question index ranges per printed A4 page. */
export function examPageRanges(version: Pick<ExamVersion, 'questions' | 'pageRanges'>): Array<{ start: number; end: number }> {
  if (version.pageRanges?.length) return version.pageRanges
  const ranges: Array<{ start: number; end: number }> = []
  const capacity = (kind: ExamQuestion['kind']) => kind === 'mental-math' ? 18 : kind === 'dictation' ? 6 : kind === 'recitation' ? 4 : QUESTIONS_PER_EXAM_PAGE
  const groupOf = (q: ExamQuestion) => q.kind === 'mental-math' ? 'mental' : q.kind === 'dictation' ? 'dictation' : q.kind === 'recitation' ? 'recitation' : 'standard'
  for (let index = 0; index < version.questions.length;) {
    const first = version.questions[index]!
    if (first.kind === 'mental-math' && first.subItems?.length) { ranges.push({ start: index, end: ++index }); continue }
    const perPage = capacity(first.kind), firstGroup = groupOf(first)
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
  const found = examPageRanges(version).findIndex(range => questionIndex >= range.start && questionIndex < range.end)
  return found >= 0 ? found + 1 : Math.floor(questionIndex / QUESTIONS_PER_EXAM_PAGE) + 1
}

/** Reply from a paper command: list, version, attempt or recorded hint. */
export type ExamCommandResult =
  | { papers: ExamPaperCard[]; attempts: ExamAttemptView[]; workspaceId?: string }
  | ExamVersionReceipt
  | ExamAttemptView
  | ExamHintReceipt

/** Runtime check for the JSON result variants returned by the Exam command endpoint. */
export const examCommandResultSchema = z.custom<ExamCommandResult>(value => {
  return !!value && typeof value === 'object' && !Array.isArray(value) && ['papers', 'version', 'id', 'hintCount'].some(key => key in value)
})
