import { z } from 'zod'
import { textbookId } from '../textbooks/schema.ts'

const word = z.object({ start: z.number().nonnegative(), end: z.number().positive(), text: z.string().trim().min(1).max(80) }).strict()
const segment = z.object({ id: textbookId, start: z.number().nonnegative(), end: z.number().positive(), text: z.string().trim().min(1).max(2000), note: z.string().max(600).optional(), words: z.array(word).max(200).optional() }).strict()
const digest = z.string().regex(/^[a-f0-9]{64}$/u)
/** Stored sentence timing stays bound to the exact demonstration recording. */
export const transcriptSchema = z.object({
  audioId: textbookId, sha256: digest, revision: z.number().int().positive(), duration: z.number().positive(),
  state: z.enum(['draft', 'reviewed', 'stale']), segments: z.array(segment).min(1).max(500), reviewedAt: z.number().nullable(),
}).strict().superRefine((value, ctx) => {
  if (new Set(value.segments.map(item => item.id)).size !== value.segments.length || value.segments.some((item, index) => item.start >= item.end || item.end > value.duration || (index > 0 && item.start < value.segments[index - 1]!.end))) {
    ctx.addIssue({ code: 'custom', message: '请按播放顺序填写互不重叠的片段，时间须在音频长度内' })
  }
  if (value.segments.some(item => item.words?.some((entry, index) => entry.start >= entry.end || entry.start < item.start || entry.end > item.end || (index > 0 && entry.start < item.words![index - 1]!.end)))) {
    ctx.addIssue({ code: 'custom', message: '词级时间须在句内递增且不重叠' })
  }
})
/** The latest draft or reviewed transcript for one original audio digest. */
export type AudioTranscript = z.infer<typeof transcriptSchema>
const binding = { bookId: textbookId, audioId: textbookId, sha256: digest }
const write = { ...binding, revision: z.number().int().nonnegative(), requestId: textbookId }
/** Reviewed transcripts can be used for listening and supplied as tutoring context. */
export const transcriptCommandSchema = z.discriminatedUnion('action', [
  z.object({ ...binding, action: z.literal('read') }).strict(),
  z.object({ ...write, action: z.literal('generate') }).strict(),
  z.object({ ...write, action: z.literal('save'), segments: z.array(segment).min(1).max(500) }).strict(),
  z.object({ ...write, action: z.literal('review'), revision: z.number().int().positive() }).strict(),
])
/** Library operations read or revise the transcript for a specific recording. */
export type TranscriptCommand = z.infer<typeof transcriptCommandSchema>
