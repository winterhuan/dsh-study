/** Short learning activities keep source versions, answers and tutoring separate from classrooms. */
import { z } from 'zod'
import { knowledgeLessonSelectionSchema } from '../knowledge/schema.ts'
import { lessonAudioSchema } from '../knowledge/audio-schema.ts'

const id = z.string().min(1).max(160).regex(/^[a-zA-Z0-9_-]+$/u)
const text = z.string().max(12000)
const hash = z.string().regex(/^[a-f0-9]{64}$/u)
export const ownerSchema = z.object({ learnerId: z.string(), termId: z.string() }).strict()
export type LearningOwner = z.infer<typeof ownerSchema>
export const selectionSchema = z.discriminatedUnion('kind', [
  knowledgeLessonSelectionSchema.extend({ kind: z.literal('passage') }),
  knowledgeLessonSelectionSchema.extend({ kind: z.literal('audio'), audioId: id, sha256: hash }),
  z.object({ kind: z.literal('mistake'), mistakeId: id, revision: z.number().int().positive() }).strict(),
])
export type ActivitySelection = z.infer<typeof selectionSchema>
export const segmentSchema = z.object({ id, start: z.number().nonnegative(), end: z.number().positive(), text: z.string().trim().min(1).max(2000) }).strict()
export const transcriptSchema = z.object({ audioId: id, sha256: hash, revision: z.number().int().positive(), duration: z.number().positive(), state: z.enum(['draft', 'reviewed', 'stale']), segments: z.array(segmentSchema).min(1).max(500), reviewedAt: z.number().nullable() }).strict().superRefine((value, ctx) => {
  if (new Set(value.segments.map(s => s.id)).size !== value.segments.length || value.segments.some((s, i) => s.start >= s.end || s.end > value.duration || (i > 0 && s.start < value.segments[i - 1]!.end))) ctx.addIssue({ code: 'custom', message: 'Sentence times must be ordered, nonoverlapping and within the recording.' })
})
/** Timestamped audio text with an explicit human review state. */
export type AudioTranscript = z.infer<typeof transcriptSchema>
export const sourceSchema = z.object({
  title: z.string().max(300), subject: z.string().max(80), hash, selection: selectionSchema,
  text: z.string().max(200000), images: z.array(z.object({ hash, label: z.string().max(200) }).strict()).max(20),
  audio: lessonAudioSchema.optional(), transcript: transcriptSchema.optional(),
  original: z.object({ answer: text, reference: text, note: text, grading: z.enum(['teacher', 'parent', 'self']), judgment: z.enum(['unknown', 'wrong', 'partial']) }).strict().optional(),
}).strict()
export type ActivitySource = z.infer<typeof sourceSchema>
export const questionInputSchema = z.object({
  prompt: z.string().trim().min(1).max(6000), type: z.enum(['text', 'single', 'multiple']),
  options: z.array(z.object({ id, text: z.string().trim().min(1).max(1000) }).strict()).max(12).default([]),
  hints: z.array(z.string().trim().min(1).max(2000)).max(5).default([]),
  presentation: z.enum(['native', 'card']).default('native'), relatedQuestionId: id.optional(),
}).strict().superRefine((q, ctx) => {
  if ((q.type === 'text' && q.options.length) || (q.type !== 'text' && q.options.length < 2) || new Set(q.options.map(o => o.id)).size !== q.options.length) ctx.addIssue({ code: 'custom', message: 'Choice questions require distinct options; text questions have none.' })
})
export type QuestionInput = z.infer<typeof questionInputSchema>
export const questionSchema = questionInputSchema.safeExtend({ id, revision: z.literal(1), instance: id, nonce: id, originId: id, accepting: z.boolean(), createdAt: z.number() })
export type ActivityQuestion = z.infer<typeof questionSchema>
export const checkpointSchema = z.object({ questionId: id.optional(), draft: z.string().max(12000).default(''), choices: z.array(id).max(12).default([]), hints: z.array(z.number().int().nonnegative().max(4)).max(5).default([]), audioPosition: z.number().nonnegative().max(7200).default(0), segmentId: id.optional(), speed: z.number().min(0.5).max(2).default(1), loop: z.boolean().default(false), hideText: z.boolean().default(false) }).strict()
export type ActivityCheckpoint = z.infer<typeof checkpointSchema>
export const feedbackSchema = z.object({ id, source: z.enum(['tutor', 'parent']), judgment: z.enum(['unknown', 'resolved', 'needs-help']), text: z.string().trim().min(1).max(6000), at: z.number() }).strict()
export const attemptSchema = z.object({ id, questionId: id, questionRevision: z.literal(1), answer: z.union([text, z.array(id).max(12)]), skipped: z.boolean(), hints: z.array(z.number().int()).max(5), at: z.number(), feedback: z.array(feedbackSchema).max(50), deliveryId: id }).strict()
export type ActivityAttempt = z.infer<typeof attemptSchema>
export const activitySchema = z.object({ id, owner: ownerSchema, sessionId: z.string(), source: sourceSchema, state: z.enum(['active', 'paused', 'ended']), revision: z.number().int().positive(), createdAt: z.number(), updatedAt: z.number(), checkpoint: checkpointSchema, questions: z.array(questionSchema).max(50), attempts: z.array(attemptSchema).max(200), events: z.array(z.object({ id, kind: z.enum(['played', 'read-aloud', 'not-heard', 'heard']), segmentId: id.optional(), at: z.number() }).strict()).max(1000), relatedActivityId: id.optional() }).strict()
export type LearningActivity = z.infer<typeof activitySchema>
const mutation = z.object({ id, requestId: id, revision: z.number().int().positive() })
export const learningCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('start'), requestId: id, selection: selectionSchema }).strict(),
  mutation.extend({ action: z.literal('checkpoint'), checkpoint: checkpointSchema, state: z.enum(['active', 'paused', 'ended']).optional() }).strict(),
  mutation.extend({ action: z.literal('answer'), questionId: id, questionRevision: z.literal(1), instance: id, nonce: id, answer: z.union([text, z.array(id).max(12)]), skipped: z.boolean().default(false) }).strict(),
  mutation.extend({ action: z.literal('hint'), questionId: id, hint: z.number().int().min(0).max(4) }).strict(),
  mutation.extend({ action: z.literal('resume') }).strict(),
  mutation.extend({ action: z.literal('retry'), questionId: id }).strict(),
  mutation.extend({ action: z.literal('event'), kind: z.enum(['played', 'read-aloud', 'not-heard', 'heard']), segmentId: id.optional() }).strict(),
  mutation.extend({ action: z.literal('confirm'), attemptId: id, judgment: z.enum(['resolved', 'needs-help']), text: z.string().trim().min(1).max(2000) }).strict(),
  z.object({ action: z.literal('deliver'), id }).strict(),
  z.object({ action: z.literal('dismiss'), evidenceId: id, requestId: id }).strict(),
  z.object({ action: z.literal('recommendation'), evidenceId: id, requestId: id }).strict(),
])
/** Learner operations authenticated by the owning session. */
export type LearningCommand = z.infer<typeof learningCommandSchema>
export const transcriptCommandSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('read'), bookId: id, audioId: id, sha256: hash }).strict(),
  z.object({ action: z.literal('save'), bookId: id, audioId: id, sha256: hash, revision: z.number().int().nonnegative(), requestId: id, segments: z.array(segmentSchema).min(1).max(500) }).strict(),
  z.object({ action: z.literal('review'), bookId: id, audioId: id, sha256: hash, revision: z.number().int().positive(), requestId: id }).strict(),
])
/** Read, revise or explicitly confirm a transcript for exact audio bytes. */
export type TranscriptCommand = z.infer<typeof transcriptCommandSchema>
/** A bounded sidebar projection points to retained evidence in its original conversation. */
export interface LearningOverview { owner: LearningOwner; activities: (Pick<LearningActivity, 'id' | 'sessionId' | 'state' | 'revision' | 'updatedAt'> & { title: string })[]; recommendations: LearningRecommendation[] }
export interface LearningRecommendation { id: string; activityId: string; sessionId: string; title: string; reason: 'error' | 'hint' | 'listening'; questionId?: string | undefined; attemptId?: string | undefined; segmentId?: string | undefined; source: 'parent' | 'teacher' | 'self'; at: number }
export type LearningResourceRequest = { kind: 'overview' } | { kind: 'activity'; id: string } | { kind: 'asset'; id: string; hash: string }
/** Saved activity, source availability and pending conversation deliveries. */
export interface LearningActivityView { activity: LearningActivity; sourceState: 'current' | 'changed' | 'missing'; delivery: { id: string; state: 'pending' | 'delivered' }[] }
