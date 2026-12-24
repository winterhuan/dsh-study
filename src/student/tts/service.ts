/** Bounded host TTS synthesis with local macOS synthesis, OpenAI /audio/speech and MiMo v2.5 /chat/completions audio API, plus LRU cache. */
import { createHash } from 'node:crypto'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Service, type Context } from '@deepseek-ai/cordis'
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol'
import { z } from 'zod'
import { execFileWithAbort, readBoundedResponse, validateExternalUrl } from '../shared-io.ts'
import { resolveTtsConfig, ttsRequestSchema, type ResolvedTtsConfig, type TtsConfig, type TtsReply, type TtsRequest } from './config.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Live volatile TTS configuration holder owned by the Student Host plugin. */
    studentTts?: StudentTts
  }
}

/** Holds the live volatile TTS config passed from the root Student plugin without re-validating Volatile wrappers. */
export class StudentTts extends Service {
  constructor(ctx: Context, readonly config: TtsConfig) {
    super(ctx, 'studentTts')
    ctx.effect(() => () => { clearTtsCache() })
  }
}

const MAX_SPEECH_CHARS = 600, MAX_CACHE_ENTRIES = 48, MAX_CACHE_BYTES = 32 * 1024 * 1024, MAX_AUDIO_BYTES = 4 * 1024 * 1024
const EXTERNAL_TIMEOUT_MS = 25_000, LOCAL_TIMEOUT_MS = 20_000
const cache = new Map<string, { mediaType: string; data: string }>()
let cacheBytes = 0
const badRequest = (message: string) => new RemoteError('gateway/bad-request', message, {})
const chatAudioResponseSchema = z.object({ choices: z.array(z.object({ message: z.object({ audio: z.object({ data: z.string() }) }) })).min(1) })

/** Strip markdown, code blocks and URLs so spoken guidance stays concise and natural. */
export function normalizeSpeechText(raw: string): string {
  const cleaned = raw
    .replace(/```[\s\S]*?```/gu, ' ').replace(/`([^`]+)`/gu, '$1').replace(/!\[([^\]]*)\]\([^)]*\)/gu, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1').replace(/https?:\/\/\S+/gu, ' ').replace(/<[^>]+>/gu, ' ')
    .replace(/^#{1,6}\s+/gmu, '').replace(/[*_~>]+/gu, ' ').replace(/\s+/gu, ' ').trim()
  if (cleaned.length <= MAX_SPEECH_CHARS) return cleaned
  const slice = cleaned.slice(0, MAX_SPEECH_CHARS)
  const stop = Math.max(slice.lastIndexOf('。'), slice.lastIndexOf('！'), slice.lastIndexOf('？'), slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '))
  return (stop > 60 ? slice.slice(0, stop + 1) : slice).trim()
}

/** Infer primary spoken language from character script when language is auto. */
export function detectSpeechLanguage(text: string): 'zh' | 'en' {
  const cjk = (text.match(/[一-鿿]/gu) ?? []).length
  const latin = (text.match(/[A-Za-z]/gu) ?? []).length
  return cjk >= latin || cjk >= 4 ? 'zh' : 'en'
}

function isChatAudioProtocol(config: ResolvedTtsConfig): boolean {
  const model = config.model.trim().toLowerCase(), baseUrl = config.baseUrl.trim().toLowerCase()
  return (model.includes('mimo') && model.includes('tts')) || baseUrl.includes('xiaomimimo.com') || baseUrl.replace(/\/+$/u, '').endsWith('/chat/completions')
}

function resolveExternalEndpoint(raw: string, chatAudio: boolean): string {
  const url = validateExternalUrl(raw, kind => badRequest(kind === 'invalid' ? '外部语音接口地址无效' : '外部语音接口必须使用 HTTPS 或本机地址'))
  const normalized = url.toString().replace(/\/+$/u, '')
  const suffix = chatAudio ? '/chat/completions' : '/audio/speech'
  return normalized.endsWith(suffix) ? normalized : `${normalized}${suffix}`
}

async function runWithFallback(primary: [string, string[]], fallback: [string, string[]], signal: AbortSignal): Promise<void> {
  const opts = { signal, timeoutMs: LOCAL_TIMEOUT_MS, maxBuffer: 2 * 1024 * 1024, killGraceMs: 1500 }
  try { await execFileWithAbort(primary[0], primary[1], opts) }
  catch (error) { if (signal.aborted) throw error; await execFileWithAbort(fallback[0], fallback[1], opts) }
}

async function synthesizeMacLocal(text: string, language: 'zh' | 'en', rate: number, voice: string, ffmpegPath: string, signal: AbortSignal): Promise<{ mediaType: string; data: string }> {
  const dir = await mkdtemp(join(tmpdir(), 'study-tts-')), aiff = join(dir, 'speech.aiff'), wav = join(dir, 'speech.wav')
  try {
    const baseArgs = ['-r', String(Math.round(Math.max(100, Math.min(340, 185 * rate)))), '-o', aiff]
    const preferredVoice = voice.trim() || (language === 'en' ? 'Samantha' : 'Tingting')
    await runWithFallback(['say', ['-v', preferredVoice, ...baseArgs, '--', text]], ['say', [...baseArgs, '--', text]], signal)
    await runWithFallback(['afconvert', ['-f', 'WAVE', '-d', 'LEI16@22050', aiff, wav]], [ffmpegPath || 'ffmpeg', ['-y', '-i', aiff, '-ar', '22050', '-ac', '1', wav]], signal)
    const bytes = await readFile(wav)
    if (!bytes.length || bytes.length > MAX_AUDIO_BYTES) throw new Error('Generated audio exceeded size limit')
    return { mediaType: 'audio/wav', data: bytes.toString('base64') }
  } finally { await rm(dir, { recursive: true, force: true }).catch(() => {}) }
}

function mimoStylePrompt(language: 'zh' | 'en', rate: number): string {
  const pace = rate < 0.9 ? (language === 'en' ? 'slow, clear pace' : '语速稍慢、吐字清晰')
    : rate > 1.1 ? (language === 'en' ? 'lively, brisk pace' : '语速轻快活泼')
      : (language === 'en' ? 'natural, steady pace' : '语速自然柔和')
  return language === 'en' ? `Warm, patient elementary school study partner with encouraging tone and ${pace}.` : `温和耐心、亲切清晰的小学伴学老师，语气充满鼓励，${pace}。`
}

async function synthesizeExternal(config: ResolvedTtsConfig, apiKey: string, text: string, language: 'zh' | 'en', rate: number, voice: string, signal: AbortSignal, fetcher: typeof fetch): Promise<{ mediaType: string; data: string }> {
  if (!config.baseUrl.trim()) throw badRequest('请先在 Study 设置中填写外部语音接口地址')
  if (!apiKey) throw badRequest(`缺少外部语音凭据（${config.apiKeyRef}）`)
  const chatAudio = isChatAudioProtocol(config)
  const endpoint = resolveExternalEndpoint(config.baseUrl, chatAudio)
  const model = config.model.trim() || 'tts-1', chosenVoice = voice.trim() || config.voice.trim()
  const body = chatAudio
    ? {
        model,
        messages: [{ role: 'user', content: mimoStylePrompt(language, rate) }, { role: 'assistant', content: text }],
        audio: { format: 'wav', ...(!model.toLowerCase().includes('voicedesign') ? { voice: chosenVoice || (language === 'en' ? 'Mia' : 'mimo_default') } : {}) },
      }
    : { model, input: text, voice: chosenVoice || 'alloy', response_format: 'mp3', speed: rate }
  const response = await fetcher(endpoint, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${apiKey}`, ...(chatAudio ? { 'api-key': apiKey } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.any([signal, AbortSignal.timeout(EXTERNAL_TIMEOUT_MS)]),
    redirect: 'error',
  })
  if (!response.ok) { await response.body?.cancel().catch(() => {}); throw badRequest(`外部语音服务返回错误（HTTP ${response.status}）`) }
  const tooLarge = () => badRequest('语音响应超过大小限制')
  const contentType = response.headers.get('content-type')?.split(';')[0]?.trim() ?? ''
  if (chatAudio || contentType.includes('application/json')) {
    const raw = await readBoundedResponse(response, MAX_AUDIO_BYTES * 2, tooLarge)
    let json: unknown
    try { json = JSON.parse(raw.toString('utf8')) } catch { throw badRequest('外部语音服务返回了无法解析的 JSON 响应') }
    const parsed = chatAudioResponseSchema.safeParse(json)
    const data = parsed.success ? parsed.data.choices[0]!.message.audio.data.trim() : ''
    if (!data || Buffer.byteLength(data, 'base64') > MAX_AUDIO_BYTES) throw badRequest('语音响应中未包含有效音频数据或超过大小限制')
    return { mediaType: 'audio/wav', data }
  }
  const buffer = await readBoundedResponse(response, MAX_AUDIO_BYTES, tooLarge)
  if (!buffer.length || buffer.length > MAX_AUDIO_BYTES) throw badRequest('语音响应为空或超过大小限制')
  return { mediaType: contentType.startsWith('audio/') ? contentType : 'audio/mpeg', data: buffer.toString('base64') }
}

function readCache(key: string): { mediaType: string; data: string } | undefined {
  const hit = cache.get(key)
  if (!hit) return undefined
  cache.delete(key); cache.set(key, hit)
  return hit
}

function writeCache(key: string, value: { mediaType: string; data: string }): void {
  const prev = cache.get(key)
  if (prev) { cacheBytes -= prev.data.length; cache.delete(key) }
  cache.set(key, value); cacheBytes += value.data.length
  while (cache.size > MAX_CACHE_ENTRIES || cacheBytes > MAX_CACHE_BYTES) {
    const oldest = cache.keys().next().value
    if (oldest === undefined) break
    cacheBytes -= cache.get(oldest)?.data.length ?? 0
    cache.delete(oldest)
  }
}

/** Clear the in-memory TTS cache (used by tests and disposal). */
export function clearTtsCache(): void { cache.clear(); cacheBytes = 0 }

/** Synthesize companion guidance audio according to configured local/browser/external policy. */
export async function synthesizeCompanionSpeech(options: {
  config?: TtsConfig; request: TtsRequest; signal: AbortSignal; ffmpegPath?: string
  resolveApiKey?: (ref: string) => Promise<string>; platform?: NodeJS.Platform; fetcher?: typeof fetch
}): Promise<TtsReply> {
  const parsed = ttsRequestSchema.safeParse(options.request)
  if (!parsed.success) throw badRequest('朗读内容无效')
  const text = normalizeSpeechText(parsed.data.text)
  if (!text) return { mode: 'browser' }
  const resolved = resolveTtsConfig(options.config), mode = resolved.mode
  if (mode === 'browser') return { mode: 'browser' }
  const language = !parsed.data.language || parsed.data.language === 'auto' ? detectSpeechLanguage(text) : parsed.data.language
  const rate = parsed.data.rate ?? resolved.rate ?? 1, voice = parsed.data.voice ?? resolved.voice ?? ''
  const platform = options.platform ?? process.platform
  const cacheKey = createHash('sha256').update(JSON.stringify([mode, resolved.baseUrl, resolved.model, voice, language, rate, text])).digest('hex')
  const cached = readCache(cacheKey)
  if (cached) return { mode: 'audio', ...cached, cached: true }
  if (mode === 'external') {
    const key = resolved.apiKey.trim() || (options.resolveApiKey ? (await options.resolveApiKey(resolved.apiKeyRef)).trim() : '')
    const audio = await synthesizeExternal(resolved, key, text, language, rate, voice, options.signal, options.fetcher ?? fetch)
    writeCache(cacheKey, audio)
    return { mode: 'audio', ...audio, cached: false }
  }
  if (platform === 'darwin') {
    try {
      const audio = await synthesizeMacLocal(text, language, rate, voice, options.ffmpegPath ?? 'ffmpeg', options.signal)
      writeCache(cacheKey, audio)
      return { mode: 'audio', ...audio, cached: false }
    } catch (error) {
      if (options.signal.aborted) throw error
      if (mode === 'auto') return { mode: 'browser' }
      throw badRequest(error instanceof Error ? error.message : '本机离线语音合成失败')
    }
  }
  if (mode === 'auto') return { mode: 'browser' }
  throw badRequest('当前系统暂不支持内置离线语音合成，请改用自动、浏览器语音或外部语音接口')
}
