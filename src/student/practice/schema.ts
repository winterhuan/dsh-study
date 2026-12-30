/** Schemas for zero-wait local deterministic practice, direct evidence recording, and background variant prefetching. */
import { z } from 'zod'
import { answerRulesSchema, mathDiagramSchema } from '../exams/schema.ts'
import { tutoringSelectionSchema, type TutoringSelection } from '../tutoring/schema.ts'
import { textbookId } from '../textbooks/schema.ts'
import type { RecitationSegment } from '../tutoring/recitation.ts'
import type { AudioTranscript } from '../knowledge/transcript.ts'
import type { Mistake } from '../mistakes/schema.ts'

/** Normalized evaluation mode for a prepared local practice item. */
export const practiceCheckKindSchema = z.enum([
  'english-spell',
  'chinese-dictate',
  'math-expr',
  'exact',
  'self-check',
  'lab3d',
])
/** Deterministic evaluation category for a local practice item. */
export type PracticeCheckKind = z.infer<typeof practiceCheckKindSchema>

/** One prepared deterministic item rendered directly by the client without waiting for a model. */
export interface PracticePreparedItem {
  id: string
  targetId?: string
  conceptId?: string
  prompt: string
  subtitle?: string
  contextSentence?: string
  speakText?: string
  speakLanguage?: 'en' | 'zh'
  checkKind: PracticeCheckKind
  acceptedAnswers?: string[]
  answerRules?: z.infer<typeof answerRulesSchema>
  displayAnswer?: string
  hints: string[]
  phonicsHint?: string[]
  typingNotice?: boolean
  errorTags?: string[]
  mistakeSource?: {
    batchId: string
    mistakeId: string
    revision: number
    regions: Mistake['regions']
    linkedSummary: string
  }
  mathDiagram?: z.infer<typeof mathDiagramSchema>
  options?: string[]
  escalationSelection?: TutoringSelection
}

/** Prepared local practice session returned by `student.practice({ action: 'prepare' })`. */
export interface PracticePrepared {
  kind: 'items' | 'audio' | 'recitation'
  title: string
  subject: 'chinese' | 'math' | 'english' | 'other'
  selection: TutoringSelection
  learnerGrade?: string
  items?: PracticePreparedItem[]
  audio?: {
    bookId: string
    lessonId: string
    indexSha256: string
    audioId: string
    sha256: string
    data: string
    mediaType: string
    transcript: AudioTranscript | null
    lessonPageId?: string
    lessonPageContentSha256?: string
  }
  recitation?: {
    bookId: string
    lessonId: string
    indexSha256: string
    contentSha256: string
    title: string
    subject: 'chinese' | 'english'
    segments: RecitationSegment[]
  }
}

/** One prefetched transfer variant generated in the background while the learner redoes the original mistake. */
export const prefetchedVariantSchema = z.object({
  id: z.string().min(1).max(160),
  sourceMistakeId: z.string().min(1).max(160),
  sourceRevision: z.number().int().positive(),
  prompt: z.string().trim().min(1).max(2000),
  checkKind: practiceCheckKindSchema,
  acceptedAnswers: z.array(z.string().trim().min(1).max(400)).max(12).optional(),
  answerRules: answerRulesSchema.optional(),
  displayAnswer: z.string().trim().max(1000).optional(),
  hints: z.array(z.string().trim().min(1).max(400)).max(3),
  explanation: z.string().trim().max(1200).optional(),
  mathDiagram: mathDiagramSchema.optional(),
  options: z.array(z.string().trim().min(1).max(400)).max(6).optional(),
}).strict()
/** One prefetched transfer variant item cached in memory for zero-wait follow-up. */
export type PrefetchedVariant = z.infer<typeof prefetchedVariantSchema>

/** Source identity that the Host resolves before recording learner evidence. */
export const practiceRecordSourceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('prepared-item'), selection: tutoringSelectionSchema, itemId: z.string().min(1).max(160) }).strict(),
  z.object({ kind: z.literal('variant'), selection: tutoringSelectionSchema, mistakeId: z.string().min(1).max(160), revision: z.number().int().positive(), variantId: z.string().min(1).max(160) }).strict(),
  z.object({
    kind: z.literal('reading'),
    selection: tutoringSelectionSchema,
    segmentId: z.string().min(1).max(160),
    contentSha256: z.string().regex(/^[a-f0-9]{64}$/u).optional(),
    transcriptRevision: z.number().int().nonnegative().optional(),
  }).strict(),
  z.object({ kind: z.literal('pack'), callId: z.string().min(1).max(200), itemId: z.string().min(1).max(80) }).strict(),
  z.object({ kind: z.literal('lab3d'), callId: z.string().min(1).max(200) }).strict(),
])

/** Learner-controlled data accepted by the `student.practice` record RPC. */
export const practiceRecordInputSchema = z.object({
  requestId: z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/u),
  source: practiceRecordSourceSchema,
  answer: z.string().trim().max(8000),
  recording: z.boolean().default(false),
  usedHint: z.boolean().default(false),
  selfOutcome: z.enum(['correct', 'incorrect', 'unknown']).optional(),
}).strict().refine(value => value.answer.length > 0 || value.recording, '请填写答案或录制跟读后再提交')

/** Narrow source identity and learner submission sent by the Client. */
export type PracticeRecordInput = z.infer<typeof practiceRecordInputSchema>

/** Host-resolved record data; question and evaluation rules must come from current source material. */
export const verifiedPracticeRecordInputSchema = z.object({
  requestId: z.string().regex(/^[a-zA-Z0-9_-]{1,160}$/u),
  source: practiceRecordSourceSchema,
  selection: tutoringSelectionSchema,
  title: z.string().trim().min(1).max(160),
  question: z.string().trim().min(1).max(2000),
  answer: z.string().trim().max(8000),
  recording: z.boolean(),
  usedHint: z.boolean(),
  targetId: z.string().min(1).max(160).optional(),
  conceptId: z.string().min(1).max(160).optional(),
  checkKind: practiceCheckKindSchema,
  acceptedAnswers: z.array(z.string().trim().min(1).max(8000)).max(12).optional(),
  answerRules: answerRulesSchema.optional(),
  selfOutcome: z.enum(['correct', 'incorrect', 'unknown']).optional(),
  feedback: z.string().trim().max(2000).optional(),
  resolvedEvaluation: z.object({ outcome: z.enum(['correct', 'incorrect']), feedback: z.string().trim().min(1).max(2000), summaryAnswer: z.string().trim().min(1).max(8000) }).strict().optional(),
}).strict().refine(value => value.answer.length > 0 || value.recording, '请填写答案或录制跟读后再提交')

/** Source-bound input consumed by the persistence layer after Host verification. */
export type VerifiedPracticeRecordInput = z.infer<typeof verifiedPracticeRecordInputSchema>

/** A practice submission projected from the activity, answer and selected material. */
export const persistedPracticeAttemptSchema = z.object({
  id: z.string().min(1).max(160),
  requestHash: z.string().regex(/^[a-f0-9]{64}$/u).optional(),
  sessionId: z.string().min(1).max(160),
  at: z.number().int().nonnegative(),
  title: z.string().min(1).max(160),
  question: z.string().min(1).max(2000),
  answer: z.string().max(8000),
  recording: z.boolean(),
  outcome: z.enum(['correct', 'incorrect', 'unknown']),
  hint: z.enum(['independent', 'assisted', 'unknown']),
  feedback: z.string().max(2000),
  targetId: z.string().min(1).max(160).optional(),
  conceptId: z.string().min(1).max(160).optional(),
  selection: tutoringSelectionSchema,
}).strict()

/** Validated persisted local practice attempt stored in SQLite. */
export type PersistedPracticeAttempt = z.infer<typeof persistedPracticeAttemptSchema>

/** Validated RPC commands accepted by `student.practice`. */
export const practiceCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('prepare'), selection: tutoringSelectionSchema }).strict(),
  z.object({ action: z.literal('record'), input: practiceRecordInputSchema }).strict(),
  z.object({
    action: z.literal('prefetch-variant'),
    mistakeId: textbookId,
    revision: z.number().int().positive(),
  }).strict(),
  z.object({
    action: z.literal('check-reading'),
    selection: tutoringSelectionSchema,
    segmentId: z.string().min(1).max(160),
    contentSha256: z.string().regex(/^[a-f0-9]{64}$/u).optional(),
    transcriptRevision: z.number().int().nonnegative().optional(),
    recording: z.object({
      mediaType: z.enum(['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg']),
      data: z.string().min(4).max(8 * 1024 * 1024).regex(/^[A-Za-z0-9+/]+={0,2}$/u),
    }).strict(),
  }).strict(),
])

/** Discriminated command union accepted by `student.practice`. */
export type PracticeCommand = z.infer<typeof practiceCommandSchema>

/** Result returned by `student.practice`. */
export type PracticeReply =
  | { kind: 'prepared'; prepared: PracticePrepared }
  | { kind: 'recorded'; attempt: PersistedPracticeAttempt; duplicated: boolean }
  | { kind: 'variant'; variant: PrefetchedVariant | null; cached: boolean }
  | { kind: 'reading'; reference: string; text: string }

export { supportsLocalPractice } from './eligibility.ts'
