/** Bounded host TTS synthesis with local macOS synthesis, optional external OpenAI-compatible speech API, and LRU cache. */
import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { RemoteError } from '@deepseek-ai/dsh-typert-protocol';
import { ttsRequestSchema } from "./config.js";
const MAX_SPEECH_CHARS = 600;
const MAX_CACHE_ENTRIES = 48;
const MAX_AUDIO_BYTES = 4 * 1024 * 1024;
const EXTERNAL_TIMEOUT_MS = 25_000;
const LOCAL_TIMEOUT_MS = 20_000;
const cache = new Map();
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
function validateExternalUrl(raw) {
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
    return normalized.endsWith('/audio/speech') ? normalized : `${normalized}/audio/speech`;
}
function runProcess(command, args, signal, timeout) {
    return new Promise((resolve, reject) => {
        if (signal.aborted) {
            reject(new Error('Aborted'));
            return;
        }
        const child = execFile(command, args, { timeout, maxBuffer: 2 * 1024 * 1024 }, error => {
            signal.removeEventListener('abort', onAbort);
            if (error)
                reject(error);
            else
                resolve();
        });
        const onAbort = () => { child.kill('SIGTERM'); reject(new Error('Aborted')); };
        signal.addEventListener('abort', onAbort, { once: true });
    });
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
            // Fallback to system default voice when the preferred macOS voice pack is not installed.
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
async function synthesizeExternal(config, apiKey, text, rate, voice, signal, fetcher) {
    if (!config.baseUrl.trim())
        throw new RemoteError('gateway/bad-request', '请先在 Study 设置中填写外部语音接口地址', {});
    if (!apiKey)
        throw new RemoteError('gateway/bad-request', `缺少外部语音凭据（${config.apiKeyRef}）`, {});
    const endpoint = validateExternalUrl(config.baseUrl);
    const controller = new AbortController();
    const onAbort = () => controller.abort();
    signal.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => controller.abort(), EXTERNAL_TIMEOUT_MS);
    try {
        const response = await fetcher(endpoint, {
            method: 'POST',
            headers: {
                'content-type': 'application/json',
                authorization: `Bearer ${apiKey}`,
            },
            body: JSON.stringify({
                model: config.model.trim() || 'tts-1',
                input: text,
                voice: voice.trim() || config.voice.trim() || 'alloy',
                response_format: 'mp3',
                speed: rate,
            }),
            signal: controller.signal,
        });
        if (!response.ok)
            throw new RemoteError('gateway/bad-request', `外部语音服务返回错误（HTTP ${response.status}）`, {});
        const buffer = Buffer.from(await response.arrayBuffer());
        if (!buffer.length || buffer.length > MAX_AUDIO_BYTES)
            throw new RemoteError('gateway/bad-request', '语音响应为空或超过大小限制', {});
        const contentType = response.headers.get('content-type')?.split(';')[0]?.trim();
        return { mediaType: contentType && contentType.startsWith('audio/') ? contentType : 'audio/mpeg', data: buffer.toString('base64') };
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
    cache.delete(key);
    cache.set(key, value);
    while (cache.size > MAX_CACHE_ENTRIES) {
        const oldest = cache.keys().next().value;
        if (oldest !== undefined)
            cache.delete(oldest);
    }
}
/** Clear the in-memory TTS cache (used by tests). */
export function clearTtsCache() { cache.clear(); }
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
    const mode = options.config.mode;
    if (mode === 'browser')
        return { mode: 'browser' };
    const language = !parsed.data.language || parsed.data.language === 'auto' ? detectSpeechLanguage(text) : parsed.data.language;
    const rate = parsed.data.rate ?? options.config.rate ?? 1;
    const voice = parsed.data.voice ?? options.config.voice ?? '';
    const platform = options.platform ?? process.platform;
    const cacheKey = createHash('sha256').update(JSON.stringify([mode, options.config.baseUrl, options.config.model, voice, language, rate, text])).digest('hex');
    const cached = readCache(cacheKey);
    if (cached)
        return { mode: 'audio', ...cached, cached: true };
    if (mode === 'external') {
        const key = options.config.apiKey.trim() || (options.resolveApiKey ? (await options.resolveApiKey(options.config.apiKeyRef)).trim() : '');
        const audio = await synthesizeExternal(options.config, key, text, rate, voice, options.signal, options.fetcher ?? fetch);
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