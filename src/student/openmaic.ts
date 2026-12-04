import { z } from 'zod'
import { knowledgeIdSchema } from './capability-schema.ts'
import { feedbackBindingSchema, feedbackCheckpointSchema } from './openmaic/feedback-schema.ts'

/** Default OpenMAIC origin when the parent has not saved one and OPENMAIC_BASE is unset. */
export const DEFAULT_OPENMAIC_BASE = 'https://open.maic.chat'
const stamp = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/u).refine(value => Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0, 19) === value.slice(0, 19), 'Use an actual UTC lifecycle time.')
const lessonId = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/u)

/**
 * Accept an http(s) origin or origin-plus-path. Credentials, queries and hashes are rejected
 * so a saved address cannot smuggle a secret.
 * @param value - parent input or environment value.
 * @returns the normalized base, an empty string when the input is blank, or undefined when it is unsafe.
 */
export function normalizeOpenmaicBase(value: string): string | undefined {
  const trimmed = value.trim()
  if (trimmed === '') return ''
  let url: URL
  try { url = new URL(trimmed) } catch { return undefined }
  if (url.username !== '' || url.password !== '') return undefined
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
  if (url.search !== '' || url.hash !== '') return undefined
  if (url.hostname === '') return undefined
  const path = url.pathname.replace(/\/+$/u, '')
  if (path.split('/').includes('..')) return undefined
  return `${url.protocol}//${url.host}${path}`
}

/**
 * Parent setting wins, then OPENMAIC_BASE, then the default origin.
 * An invalid saved or environment value is skipped rather than failing a status read.
 * @param saved - the parent's saved base, when present.
 * @param env - the OPENMAIC_BASE environment value, when present.
 * @returns the first valid base or the default origin.
 */
export function effectiveOpenmaicBase(saved: string | undefined, env: string | undefined): string {
  const fromSaved = saved !== undefined && saved !== '' ? normalizeOpenmaicBase(saved) : ''
  if (fromSaved) return fromSaved
  const fromEnv = env !== undefined && env !== '' ? normalizeOpenmaicBase(env) : ''
  if (fromEnv) return fromEnv
  return DEFAULT_OPENMAIC_BASE
}

/**
 * Validate a lesson URL before opening it in the browser.
 * @param value - the recorded lesson address.
 * @returns an http(s) URL with no embedded credentials, or undefined when it is unsafe or invalid.
 */
export function lessonHttpUrl(value: string): string | undefined {
  let url: URL
  try { url = new URL(value) } catch { return undefined }
  if (url.username !== '' || url.password !== '') return undefined
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
  return url.href
}

const httpLessonUrl = z.string().trim().max(2000).refine(value => lessonHttpUrl(value) !== undefined, '课堂地址需要是 http 或 https URL')
const pollUrl = z.string().trim().max(500).refine(value => value.startsWith('/') && !value.startsWith('//') || lessonHttpUrl(value) !== undefined, '轮询地址需要是相对路径或 http(s) URL')

/** Maximum UTF-16 length of the complete outbound classroom requirement. */
export const COURSE_REQUIREMENT_LIMIT = 8000
// Retained for courses saved before OpenMAIC removed per-request generation flags.
const courseGenerationOptionsSchema = z.object({
  language: z.enum(['zh-CN', 'en-US']).optional(),
  enableWebSearch: z.boolean().optional(),
  enableImageGeneration: z.boolean().optional(),
  enableVideoGeneration: z.boolean().optional(),
  enableTTS: z.boolean().optional(),
  agentMode: z.enum(['default', 'generate']).optional(),
}).strict()

/** Validated interactive course saved in the protected database. */
export const lessonSchema = z.object({
  id: lessonId,
  status: z.enum(['planned', 'unknown', 'generating', 'ready', 'failed']),
  createdAt: stamp,
  updatedAt: stamp,
  title: z.string().trim().min(1).max(120),
  requirement: z.string().trim().min(1).max(COURSE_REQUIREMENT_LIMIT),
  approvedRequirementHash: z.string().regex(/^[a-f0-9]{64}$/u).optional(),
  generationOptions: courseGenerationOptionsSchema.optional(),
  subject: z.enum(['chinese', 'math', 'english']).optional(),
  objectiveId: knowledgeIdSchema.optional(),
  base: z.string().trim().min(1).max(200).refine(value => normalizeOpenmaicBase(value) !== undefined && normalizeOpenmaicBase(value) !== '', 'OpenMAIC 地址无效'),
  learnerId: lessonId.optional(),
  termId: lessonId.optional(),
  blockId: lessonId.optional(),
  learnerKey: z.string().trim().min(1).max(200).optional(),
  jobId: z.string().trim().min(1).max(200).optional(),
  pollUrl: pollUrl.optional(),
  runId: z.string().trim().min(1).max(200).optional(),
  commandId: z.string().trim().min(1).max(200).optional(),
  retryable: z.boolean().optional(),
  classroomId: z.string().trim().min(1).max(200).regex(/^\S+$/u).optional(),
  url: httpLessonUrl.optional(),
  warning: z.string().trim().max(1000).optional(),
  error: z.string().trim().max(1000).optional(),
  feedback: feedbackBindingSchema.optional(),
  checkpoint: feedbackCheckpointSchema.optional(),
  summary: z.object({
    fetchedAt: stamp,
    outline: z.string().trim().min(1).max(2000),
    scenes: z.array(z.object({
      title: z.string().trim().min(1).max(120),
      summary: z.string().trim().max(400).optional(),
    }).strict()).max(12),
  }).strict().optional(),
}).strict().superRefine((lesson, ctx) => {
  if (lesson.feedback && (lesson.feedback.learnerId !== lesson.learnerId || lesson.feedback.termId !== lesson.termId || lesson.feedback.blockId !== lesson.blockId || !lesson.classroomId || !lesson.learnerKey)) ctx.addIssue({ code: 'custom', path: ['feedback'], message: 'Retain the original learner, term, block and classroom source binding.' })
  if (lesson.checkpoint && lesson.checkpoint.bindingId !== lesson.feedback?.bindingId) ctx.addIssue({ code: 'custom', path: ['checkpoint'], message: 'Checkpoint belongs to the original prepared feedback binding.' })
  if (lesson.updatedAt < lesson.createdAt) ctx.addIssue({ code: 'custom', path: ['updatedAt'], message: 'Use lifecycle times with update after creation.' })
})

/** One interactive course stored in the protected database. */
export type InteractiveLesson = z.infer<typeof lessonSchema>

/** Lesson log projection served with the workbench payload. */
export interface InteractiveLessons {
  baseUrl: string
  lessons: InteractiveLesson[]
  /** Set when the file exists but some or all of it cannot be shown. The rest of the desk still loads. */
  error?: string
}

/** Retained learning content for the current learner and term, independent of daily arrangements. */

/**
 * Build the settings half of the projection before a file read.
 * @param savedBase - the parent's saved base, when present.
 * @param lessons - the lesson rows to display; defaults to an empty list.
 * @param error - a read failure to display alongside the remaining workbench.
 * @returns the lesson rows and resolved service address.
 */
export function interactiveLessonsView(savedBase: string | undefined, lessons: InteractiveLesson[] = [], error?: string): InteractiveLessons {
  return {
    baseUrl: effectiveOpenmaicBase(savedBase, process.env.OPENMAIC_BASE),
    lessons,
    ...(error !== undefined ? { error } : {}),
  }
}

/** Courses retained for the current learner and term. */
export interface LearningContent { learnerId: string | null; termId: string; catalog: InteractiveLessons }
