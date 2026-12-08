/** Demonstration recordings belong to textbook lessons, independently of learner evidence. */
import { z } from 'zod'
import { textbookId } from '../textbooks/schema.ts'
import type { KnowledgeLesson } from './schema.ts'

/** Maximum original size supported by the workspace material reader. */
export const MAX_AUDIO_BYTES = 20 * 1024 * 1024
/** Validated immutable recording metadata; text is supplied by the person importing it. */
export const lessonAudioSchema = z.object({
  id: textbookId, bookId: textbookId, lessonId: textbookId, pageIds: z.array(textbookId).min(1),
  title: z.string().trim().min(1).max(160), description: z.string().trim().max(4000),
  filename: z.string().min(1).max(200), path: z.string().min(1).max(400),
  sha256: z.string().regex(/^[a-f0-9]{64}$/u), mediaType: z.enum(['audio/mp4', 'audio/mpeg', 'audio/wav']),
  byteLength: z.number().int().positive().max(MAX_AUDIO_BYTES), duration: z.number().positive().max(7200),
  createdAt: z.number().int().nonnegative(),
}).strict()
/** A retained teacher or textbook recording; it does not certify pronunciation or mastery. */
export type LessonAudio = z.infer<typeof lessonAudioSchema>
/** Browser upload binds the original to the exact lesson the user selected. */
export const audioUploadSchema = z.object({
  bookId: textbookId, lessonId: textbookId, indexSha256: z.string().regex(/^[a-f0-9]{64}$/u),
  title: z.string().trim().min(1).max(160), description: z.string().trim().max(4000),
  filename: z.string().min(1).max(200).regex(/^[^/\\\0\r\n]+$/u),
  data: z.string().min(1).max(Math.ceil(MAX_AUDIO_BYTES / 3) * 4).regex(/^[A-Za-z0-9+/]*={0,2}$/u),
}).strict()
/** JSON upload accepted by the authenticated library. */
export type AudioUpload = z.infer<typeof audioUploadSchema>

/** Require the original lesson's pages before using a recording after reindexing. */
export function audioBelongsToLesson(audio: LessonAudio, lesson: KnowledgeLesson): boolean {
  return audio.lessonId === lesson.id && audio.pageIds.length === lesson.pageIds.length && audio.pageIds.every((id, index) => id === lesson.pageIds[index])
}
