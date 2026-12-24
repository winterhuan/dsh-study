import type { TutoringAnswer } from '../tutoring/answer.ts'
import { readFileAsBase64 } from './client-utils.tsx'
type Recording = NonNullable<TutoringAnswer['recording']>
const mediaTypes = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg'] as const
const maxBytes = 6 * 1024 * 1024
/** Encode one bounded learner recording for native answer admission. */
export async function readRecording(blob: Blob): Promise<Recording> {
  const mediaType = mediaTypes.find(type => blob.type.split(';')[0] === type)
  if (!mediaType || !blob.size || blob.size > maxBytes) throw new Error('recording')
  return { mediaType, data: await readFileAsBase64(blob) }
}

