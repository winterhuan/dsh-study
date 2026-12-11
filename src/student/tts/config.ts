import type { Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import { z as zod } from 'zod'

/** TTS synthesis preferences; editable fields are volatile so Study settings saves take effect live. */
export const ttsConfig = z.object({
  mode: z.union([z.const('auto'), z.const('browser'), z.const('local'), z.const('external')]).default('auto').description('伴学语音合成模式').volatile(),
  voice: z.string().default('').description('默认音色（留空自动按语言匹配）').volatile(),
  baseUrl: z.string().default('').description('外部语音接口地址（支持 OpenAI /audio/speech 与小米 MiMo /chat/completions）').volatile(),
  apiKeyRef: z.string().default('STUDY_TTS_API_KEY').description('外部语音凭据引用名称').volatile(),
  apiKey: z.string().role('secret').default('').description('外部语音 API Key（保存后隐藏）').volatile(),
  model: z.string().default('tts-1').description('外部语音模型名称').volatile(),
  rate: z.number().min(0.5).max(2).default(1).description('默认朗读语速').volatile(),
})

type MaybeVolatile<T> = T | Volatile<T>

/** Host configuration for learning-companion text-to-speech synthesis (accepts live Volatile wrappers). */
export interface TtsConfig {
  mode?: MaybeVolatile<'auto' | 'browser' | 'local' | 'external'> | undefined
  voice?: MaybeVolatile<string> | undefined
  baseUrl?: MaybeVolatile<string> | undefined
  apiKeyRef?: MaybeVolatile<string> | undefined
  apiKey?: MaybeVolatile<string> | undefined
  model?: MaybeVolatile<string> | undefined
  rate?: MaybeVolatile<number> | undefined
}

/** Plain snapshot resolved from live Volatile or static TtsConfig fields. */
export interface ResolvedTtsConfig {
  mode: 'auto' | 'browser' | 'local' | 'external'
  voice: string
  baseUrl: string
  apiKeyRef: string
  apiKey: string
  model: string
  rate: number
}

function readStringField(value: MaybeVolatile<string> | undefined, fallback: string): string {
  if (typeof value === 'string') return value
  if (value && typeof value === 'object' && 'get' in value && typeof value.get === 'function') {
    const current = value.get()
    return typeof current === 'string' ? current : fallback
  }
  return fallback
}

function readNumberField(value: MaybeVolatile<number> | undefined, fallback: number): number {
  if (typeof value === 'number') return value
  if (value && typeof value === 'object' && 'get' in value && typeof value.get === 'function') {
    const current = value.get()
    return typeof current === 'number' ? current : fallback
  }
  return fallback
}

/** Read current values from either Cordis Volatile handles or plain test config objects.
 * @param raw - Live plugin config or plain override object.
 * @returns Normalized plain TTS settings snapshot.
 */
export function resolveTtsConfig(raw?: TtsConfig): ResolvedTtsConfig {
  const mode = readStringField(raw?.mode as MaybeVolatile<string> | undefined, 'auto')
  return {
    mode: mode === 'browser' || mode === 'local' || mode === 'external' ? mode : 'auto',
    voice: readStringField(raw?.voice, ''),
    baseUrl: readStringField(raw?.baseUrl, ''),
    apiKeyRef: readStringField(raw?.apiKeyRef, 'STUDY_TTS_API_KEY') || 'STUDY_TTS_API_KEY',
    apiKey: readStringField(raw?.apiKey, ''),
    model: readStringField(raw?.model, 'tts-1') || 'tts-1',
    rate: readNumberField(raw?.rate, 1),
  }
}

/** Validated wire request for synthesizing one short companion prompt. */
export const ttsRequestSchema = zod.object({
  text: zod.string().trim().min(1).max(1200),
  language: zod.enum(['auto', 'zh', 'en']).optional(),
  rate: zod.number().min(0.5).max(2).optional(),
  voice: zod.string().trim().max(120).optional(),
}).strict()

/** Request payload sent by the learning companion to obtain speech audio. */
export type TtsRequest = zod.infer<typeof ttsRequestSchema>

/** Host TTS response: either synthesized audio bytes or explicit browser-TTS delegation. */
export type TtsReply =
  | { mode: 'browser' }
  | { mode: 'audio'; mediaType: string; data: string; cached: boolean }
