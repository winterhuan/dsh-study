import type { TutoringAnswer } from '../tutoring/answer.ts'
type Recording = NonNullable<TutoringAnswer['recording']>
const mediaTypes = ['audio/webm', 'audio/ogg', 'audio/mp4', 'audio/wav', 'audio/mpeg'] as const
const maxBytes = 6 * 1024 * 1024
/** Encode one bounded learner recording for native answer admission. */
export async function readRecording(blob: Blob): Promise<Recording> {
  const mediaType = mediaTypes.find(type => blob.type.split(';')[0] === type)
  if (!mediaType || !blob.size || blob.size > maxBytes) throw new Error('recording')
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result.slice(reader.result.indexOf(',') + 1)) : reject(reader.error)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
  return { mediaType, data }
}

