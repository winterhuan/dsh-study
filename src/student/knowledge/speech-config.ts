import z from '@deepseek-ai/schemastery'

/** Local speech is the default; external uploads require an explicit mode. */
export const speechConfig = z.object({
  mode: z.union([z.const('local'), z.const('external')]).default('local'),
  providerId: z.string().default('sensevoice-local'),
  language: z.string().default('auto'),
  ffmpegPath: z.string().default('ffmpeg'),
  baseUrl: z.string().default(''),
  apiKeyRef: z.string().default('STUDY_SPEECH_API_KEY'),
  model: z.string().default('whisper-1'),
})
/** Destination and decoding preferences for draft transcription. */
export interface SpeechConfig { mode: 'local' | 'external'; providerId: string; language: string; ffmpegPath: string; baseUrl: string; apiKeyRef: string; model: string }
