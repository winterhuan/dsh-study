/** Bounded host TTS synthesis with local macOS synthesis, OpenAI /audio/speech and MiMo v2.5 /chat/completions audio API, plus LRU cache. */
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Service } from '@deepseek-ai/cordis';
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol';
import { resolveTtsConfig, ttsRequestSchema } from "./config.js";
/** Holds the live volatile TTS config passed from the root Student plugin without re-validating Volatile wrappers. */
export class StudentTts extends Service {
    config;
    constructor(ctx, config) {
        super(ctx, 'studentTts');
        this.config = config;
        ctx.effect(() => () => { clearTtsCache(); });
    }
}
const MAX_SPEECH_CHARS = 600;
const MAX_CACHE_ENTRIES = 48;
const MAX_CACHE_BYTES = 32 * 1024 * 1024;
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const EXTERNAL_TIMEOUT_MS = 25_000;
const LOCAL_TIMEOUT_MS = 20_000;
const cache = new Map();
let cacheBytes = 0;
/** Strip markdown, code blocks and URLs so spoken guidance stays concise and natural.
 * @param raw - Assistant or prompt text that may contain markdown formatting.
 * @returns Plain spoken text bounded to MAX_SPEECH_CHARS.
 */
export function normalizeSpeechText(raw) {
    const cleaned = raw
        .replace(/```[\s\S]*?```/gu, ' ')
        .replace(/`([^`]+)`/gu, '$1')
        .replace(/!\[([^\]]*)\]\([^)]*\)/gu, ' ')
        .replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1')
        .replace(/https?:\/\/\S+/gu, ' ')
        .replace(/<[^>]+>/gu, ' ')
        .replace(/^#{1,6}\s+/gmu, '')
        .replace(/[*_~>]+/gu, ' ')
        .replace(/\s+/gu, ' ')
        .trim();
    if (cleaned.length <= MAX_SPEECH_CHARS)
        return cleaned;
    const slice = cleaned.slice(0, MAX_SPEECH_CHARS);
    const stop = Math.max(slice.lastIndexOf('。'), slice.lastIndexOf('！'), slice.lastIndexOf('？'), slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
    return (stop > 60 ? slice.slice(0, stop + 1) : slice).trim();
}
/** Infer primary spoken language from character script when language is auto.
 * @param text - Normalized spoken text.
 * @returns 'zh' when CJK characters are present in substantial proportion, else 'en'.
 */
export function detectSpeechLanguage(text) {
    const cjk = (text.match(/[一-鿿]/gu) ?? []).length;
    const latin = (text.match(/[A-Za-z]/gu) ?? []).length;
    return cjk >= latin || cjk >= 4 ? 'zh' : 'en';
}
function isChatAudioProtocol(config) {
    const model = config.model.trim().toLowerCase();
    const baseUrl = config.baseUrl.trim().toLowerCase();
    return model.includes('mimo') && model.includes('tts')
        || baseUrl.includes('xiaomimimo.com')
        || baseUrl.replace(/\/+$/u, '').endsWith('/chat/completions');
}
function validateExternalUrl(raw, chatAudio) {
    let url;
    try {
        url = new URL(raw.trim());
    }
    catch {
        throw new RemoteError('gateway/bad-request', '外部语音接口地址无效', {});
    }
    const loopback = url.hostname === '127.0.0.1' || url.hostname === 'localhost' || url.hostname === '::1' || url.hostname === '[::1]';
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && loopback)) {
        throw new RemoteError('gateway/bad-request', '外部语音接口必须使用 HTTPS 或本机地址', {});
    }
    const normalized = url.toString().replace(/\/+$/u, '');
    if (chatAudio)
        return normalized.endsWith('/chat/completions') ? normalized : `${normalized}/chat/completions`;
    return normalized.endsWith('/audio/speech') ? normalized : `${normalized}/audio/speech`;
}
function runProcess(command, args, signal, timeout) {
    return new Promise((resolve, reject) => {
        if (signal.aborted) {
            reject(new Error('Aborted'));
            return;
        }
        let settled = false;
        let killTimer;
        const finish = (err) => {
            if (settled)
                return;
            settled = true;
            if (killTimer)
                clearTimeout(killTimer);
            signal.removeEventListener('abort', onAbort);
            if (err)
                reject(err);
            else
                resolve();
        };
        const child = execFile(command, args, { timeout, maxBuffer: 2 * 1024 * 1024 }, error => {
            if (signal.aborted)
                finish(new Error('Aborted'));
            else if (error)
                finish(error);
            else
                finish();
        });
        const onAbort = () => {
            child.kill('SIGTERM');
            killTimer = setTimeout(() => { try {
                child.kill('SIGKILL');
            }
            catch { /* already exited */ } }, 1500);
            killTimer.unref?.();
            child.once('close', () => finish(new Error('Aborted')));
        };
        signal.addEventListener('abort', onAbort, { once: true });
    });
}
async function readBoundedResponse(response, maxBytes) {
    const headerLength = Number(response.headers.get('content-length') ?? '');
    if (Number.isFinite(headerLength) && headerLength > maxBytes) {
        await response.body?.cancel().catch(() => { });
        throw new RemoteError('gateway/bad-request', '语音响应超过大小限制', {});
    }
    const reader = response.body?.getReader();
    if (!reader) {
        const buffer = Buffer.from(await response.arrayBuffer());
        if (buffer.length > maxBytes)
            throw new RemoteError('gateway/bad-request', '语音响应超过大小限制', {});
        return buffer;
    }
    const chunks = [];
    let size = 0;
    try {
        for (;;) {
            const part = await reader.read();
            if (part.done)
                break;
            size += part.value.length;
            if (size > maxBytes)
                throw new RemoteError('gateway/bad-request', '语音响应超过大小限制', {});
            chunks.push(part.value);
        }
    }
    finally {
        await reader.cancel().catch(() => { });
        reader.releaseLock();
    }
    return Buffer.concat(chunks);
}
async function synthesizeMacLocal(text, language, rate, voice, ffmpegPath, signal) {
    const dir = await mkdtemp(join(tmpdir(), 'study-tts-'));
    const aiff = join(dir, 'speech.aiff');
    const wav = join(dir, 'speech.wav');
    try {
        const wordsPerMinute = Math.round(Math.max(100, Math.min(340, 185 * rate)));
        const preferredVoice = voice.trim() || (language === 'en' ? 'Samantha' : 'Tingting');
        const baseArgs = ['-r', String(wordsPerMinute), '-o', aiff];
        try {
            await runProcess('say', ['-v', preferredVoice, ...baseArgs, '--', text], signal, LOCAL_TIMEOUT_MS);
        }
        catch (error) {
            if (signal.aborted)
                throw error;
            await runProcess('say', [...baseArgs, '--', text], signal, LOCAL_TIMEOUT_MS);
        }
        try {
            await runProcess('afconvert', ['-f', 'WAVE', '-d', 'LEI16@22050', aiff, wav], signal, LOCAL_TIMEOUT_MS);
        }
        catch (error) {
            if (signal.aborted)
                throw error;
            await runProcess(ffmpegPath || 'ffmpeg', ['-y', '-i', aiff, '-ar', '22050', '-ac', '1', wav], signal, LOCAL_TIMEOUT_MS);
        }
        const bytes = await readFile(wav);
        if (!bytes.length || bytes.length > MAX_AUDIO_BYTES)
            throw new Error('Generated audio exceeded size limit');
        return { mediaType: 'audio/wav', data: bytes.toString('base64') };
    }
    finally {
        await rm(dir, { recursive: true, force: true }).catch(() => { });
    }
}
function mimoStylePrompt(language, rate) {
    const pace = rate < 0.9 ? (language === 'en' ? 'slow, clear pace' : '语速稍慢、吐字清晰')
        : rate > 1.1 ? (language === 'en' ? 'lively, brisk pace' : '语速轻快活泼')
            : (language === 'en' ? 'natural, steady pace' : '语速自然柔和');
    return language === 'en'
        ? `Warm, patient elementary school study partner with encouraging tone and ${pace}.`
        : `温和耐心、亲切清晰的小学伴学老师，语气充满鼓励，${pace}。`;
}
function extractChatAudioData(payload) {
    if (!payload || typeof payload !== 'object' || !('choices' in payload) || !Array.isArray(payload.choices))
        return undefined;
    const first = payload.choices[0];
    if (!first || typeof first !== 'object' || !('message' in first))
        return undefined;
    const message = first.message;
    if (!message || typeof message !== 'object' || !('audio' in message))
        return undefined;
    const audio = message.audio;
    if (!audio || typeof audio !== 'object' || !('data' in audio) || typeof audio.data !== 'string')
        return undefined;
    return audio.data.trim() || undefined;
}
async function synthesizeExternal(config, apiKey, text, language, rate, voice, signal, fetcher) {
    if (!config.baseUrl.trim())
        throw new RemoteError('gateway/bad-request', '请先在 Study 设置中填写外部语音接口地址', {});
    if (!apiKey)
        throw new RemoteError('gateway/bad-request', `缺少外部语音凭据（${config.apiKeyRef}）`, {});
    const chatAudio = isChatAudioProtocol(config);
    const endpoint = validateExternalUrl(config.baseUrl, chatAudio);
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    signal.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), EXTERNAL_TIMEOUT_MS);
    try {
        const model = config.model.trim() || 'tts-1';
        const chosenVoice = voice.trim() || config.voice.trim();
        const isVoiceDesign = model.toLowerCase().includes('voicedesign');
        const body = chatAudio
            ? {
                model,
                messages: [
                    { role: 'user', content: mimoStylePrompt(language, rate) },
                    { role: 'assistant', content: text },
                ],
                audio: {
                    format: 'wav',
                    ...(!isVoiceDesign ? { voice: chosenVoice || (language === 'en' ? 'Mia' : 'mimo_default') } : {}),
                },
            }
            : {
                model,
                input: text,
                voice: chosenVoice || 'alloy',
                response_format: 'mp3',
                speed: rate,
            };
        const response = await fetcher(endpoint, {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                authorization: `Bearer ${apiKey}`,
                ...(chatAudio ? { 'api-key': apiKey } : {}),
            },
            body: JSON.stringify(body),
            signal: controller.signal,
            redirect: 'error',
        });
        if (!response.ok) {
            await response.body?.cancel().catch(() => { });
            throw new RemoteError('gateway/bad-request', `外部语音服务返回错误（HTTP ${response.status}）`, {});
        }
        const contentType = response.headers.get('content-type')?.split(';')[0]?.trim() ?? '';
        if (chatAudio || contentType.includes('application/json')) {
            const raw = await readBoundedResponse(response, MAX_AUDIO_BYTES * 2);
            let json;
            try {
                json = JSON.parse(raw.toString('utf8'));
            }
            catch {
                throw new RemoteError('gateway/bad-request', '外部语音服务返回了无法解析的 JSON 响应', {});
            }
            const data = extractChatAudioData(json);
            if (!data || Buffer.byteLength(data, 'base64') > MAX_AUDIO_BYTES) {
                throw new RemoteError('gateway/bad-request', '语音响应中未包含有效音频数据或超过大小限制', {});
            }
            return { mediaType: 'audio/wav', data };
        }
        const buffer = await readBoundedResponse(response, MAX_AUDIO_BYTES);
        if (!buffer.length || buffer.length > MAX_AUDIO_BYTES)
            throw new RemoteError('gateway/bad-request', '语音响应为空或超过大小限制', {});
        return { mediaType: contentType.startsWith('audio/') ? contentType : 'audio/mpeg', data: buffer.toString('base64') };
    }
    finally {
        clearTimeout(timer);
        signal.removeEventListener('abort', onAbort);
    }
}
function readCache(key) {
    const hit = cache.get(key);
    if (!hit)
        return undefined;
    cache.delete(key);
    cache.set(key, hit);
    return hit;
}
function writeCache(key, value) {
    const prev = cache.get(key);
    if (prev) {
        cacheBytes -= prev.data.length;
        cache.delete(key);
    }
    cache.set(key, value);
    cacheBytes += value.data.length;
    while (cache.size > MAX_CACHE_ENTRIES || cacheBytes > MAX_CACHE_BYTES) {
        const oldest = cache.keys().next().value;
        if (oldest === undefined)
            break;
        const removed = cache.get(oldest);
        if (removed)
            cacheBytes -= removed.data.length;
        cache.delete(oldest);
    }
}
/** Clear the in-memory TTS cache (used by tests and disposal). */
export function clearTtsCache() { cache.clear(); cacheBytes = 0; }
/** Synthesize companion guidance audio according to configured local/browser/external policy.
 * @param options - Validated TTS config, credential resolver, ffmpeg path, request payload and cancellation signal.
 * @returns Either synthesized audio data or explicit delegation to browser speechSynthesis.
 */
export async function synthesizeCompanionSpeech(options) {
    const parsed = ttsRequestSchema.safeParse(options.request);
    if (!parsed.success)
        throw new RemoteError('gateway/bad-request', '朗读内容无效', {});
    const text = normalizeSpeechText(parsed.data.text);
    if (!text)
        return { mode: 'browser' };
    const resolved = resolveTtsConfig(options.config);
    const mode = resolved.mode;
    if (mode === 'browser')
        return { mode: 'browser' };
    const language = !parsed.data.language || parsed.data.language === 'auto' ? detectSpeechLanguage(text) : parsed.data.language;
    const rate = parsed.data.rate ?? resolved.rate ?? 1;
    const voice = parsed.data.voice ?? resolved.voice ?? '';
    const platform = options.platform ?? process.platform;
    const cacheKey = createHash('sha256').update(JSON.stringify([mode, resolved.baseUrl, resolved.model, voice, language, rate, text])).digest('hex');
    const cached = readCache(cacheKey);
    if (cached)
        return { mode: 'audio', ...cached, cached: true };
    if (mode === 'external') {
        const key = resolved.apiKey.trim() || (options.resolveApiKey ? (await options.resolveApiKey(resolved.apiKeyRef)).trim() : '');
        const audio = await synthesizeExternal(resolved, key, text, language, rate, voice, options.signal, options.fetcher ?? fetch);
        writeCache(cacheKey, audio);
        return { mode: 'audio', ...audio, cached: false };
    }
    if (platform === 'darwin') {
        try {
            const audio = await synthesizeMacLocal(text, language, rate, voice, options.ffmpegPath ?? 'ffmpeg', options.signal);
            writeCache(cacheKey, audio);
            return { mode: 'audio', ...audio, cached: false };
        }
        catch (error) {
            if (options.signal.aborted)
                throw error;
            if (mode === 'auto')
                return { mode: 'browser' };
            throw new RemoteError('gateway/bad-request', error instanceof Error ? error.message : '本机离线语音合成失败', {});
        }
    }
    if (mode === 'auto')
        return { mode: 'browser' };
    throw new RemoteError('gateway/bad-request', '当前系统暂不支持内置离线语音合成，请改用自动、浏览器语音或外部语音接口', {});
}
//# sourceMappingURL=service.js.map