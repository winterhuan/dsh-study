/** Timestamped speech transcription; generated text remains an unreviewed draft. */
import { randomUUID } from 'node:crypto';
import { SessionId } from '@deepseek-ai/dsh-session';
import { brandString } from '@deepseek-ai/dsh-brand';
import { createUserMessage, createToolResultMessage } from '@deepseek-ai/dsh-llm';
import { credentialRef } from '@deepseek-ai/dsh-credentials';
import { z } from 'zod';
import { createImportAgent } from "../task-sessions.js";
import { transcriptSchema } from "./transcript.js";
import { alignSegmentsWithReference } from "./align-transcript.js";
import { localSpeech } from "./local-speech.js";
/** Decode segment timing without inventing alignment from text length.
 * @param value - Untrusted verbose transcription response.
 * @param audio - Immutable source identity and measured duration.
 * @returns Ordered draft segments with a human-review reminder.
 */
export function transcriptionSegments(value, audio) {
    const wordSchema = z.union([
        z.object({ start: z.number(), end: z.number(), text: z.string() }),
        z.object({ start: z.number(), end: z.number(), word: z.string() }).transform(({ start, end, word }) => ({ start, end, text: word })),
    ]);
    const parsed = z.object({
        segments: z.array(z.object({ start: z.number(), end: z.number(), text: z.string(), words: z.array(wordSchema).max(500).optional() })).min(1).max(500),
        words: z.array(wordSchema).max(50000).optional(),
    }).parse(value);
    const topWords = parsed.words;
    const bySegment = parsed.segments.map(() => []);
    if (topWords) {
        // Assign each top-level word uniquely to the segment containing its midpoint to avoid duplicate boundary words.
        for (const word of topWords) {
            const text = word.text.trim();
            if (!text || word.end <= word.start)
                continue;
            const mid = (word.start + word.end) / 2;
            let target = parsed.segments.findIndex(seg => mid >= seg.start && mid < seg.end);
            if (target < 0)
                target = parsed.segments.findIndex(seg => mid >= seg.start - 0.05 && mid <= seg.end + 0.05);
            if (target >= 0)
                bySegment[target].push({ start: word.start, end: word.end, text });
        }
    }
    const segments = parsed.segments.map((segment, index) => {
        const rawWords = segment.words ?? (topWords ? bySegment[index] : undefined);
        let words;
        if (rawWords?.length) {
            const sorted = rawWords
                .map(word => ({ start: Math.max(segment.start, word.start), end: Math.min(segment.end, word.end), text: word.text.trim() }))
                .filter(word => word.start < word.end && word.text)
                .sort((left, right) => left.start - right.start || left.end - right.end);
            // Smooth tiny Whisper timestamp overlaps so one overlapped pair does not discard the whole transcript's words.
            const normalized = [];
            for (const word of sorted) {
                const prevEnd = normalized.at(-1)?.end ?? segment.start;
                const start = Math.max(prevEnd, word.start);
                if (start < word.end)
                    normalized.push({ start, end: word.end, text: word.text });
                if (normalized.length >= 200)
                    break;
            }
            words = normalized;
        }
        return {
            ...segment, text: segment.text.trim(), id: 'sentence-' + (index + 1), note: '自动转写，请对照原音核对文字和边界',
            ...(words?.length ? { words } : { words: undefined }),
        };
    });
    const build = (items) => transcriptSchema.safeParse({
        audioId: audio.id, sha256: audio.sha256, duration: audio.duration, revision: 1, state: 'draft', reviewedAt: null, segments: items,
    });
    const withWords = build(segments);
    if (withWords.success)
        return withWords.data.segments;
    const withoutWords = build(segments.map(segment => ({ ...segment, words: undefined })));
    if (!withoutWords.success)
        throw withoutWords.error;
    return withoutWords.data.segments;
}
/** Use local speech or an explicitly configured external endpoint and retain input/output in a read-only native task.
 * @param ctx - Credentials, native session and attachment owners.
 * @param agent - Authorized learning session.
 * @param audio - Original recording metadata.
 * @param bytes - Digest-checked original bytes.
 * @param reference - Optional textbook vocabulary, not assumed to be the spoken transcript.
 * @param config - Explicit speech destination and credential reference.
 * @param signal - Request and task lifetime cancellation.
 * @returns Validated sentence timing; no model-derived grades.
 */
export async function transcribe(ctx, agent, audio, bytes, reference, config, signal, decodedPcm) {
    const local = config.mode === 'local' ? localSpeech(ctx, config) : undefined;
    signal.throwIfAborted();
    const handle = await createImportAgent(ctx, agent.session.header.cwd, {
        sessionId: SessionId('textbook-assist-' + randomUUID()), signal,
        setup(scope) { scope.effect(() => scope.tools.restrict({ allow: [] })); scope.on('agent/pre-step', async () => ({ kind: 'reject' })); },
    });
    const callId = brandString('transcribe-' + randomUUID());
    let called = false;
    try {
        ctx.sessionTitle.rename(handle.agent.session, '音频分句 · ' + audio.title);
        const content = await ctx.attachments.admitPromptContent([{ type: 'text', text: JSON.stringify({ title: audio.title, duration: audio.duration, reference }) }, { type: 'file', attachment: await ctx.attachments.saveFile({ data: bytes, name: audio.filename }) }]);
        handle.agent.session.append('user/message', createUserMessage({ source: { kind: 'user' }, content }), { surfaceOp: 'append' });
        handle.agent.session.append('tool/call', { turn: 1, step: 0, callId, name: 'study_transcribe', arguments: JSON.stringify(local?.arguments ?? { mode: 'external', model: config.model, response_format: 'verbose_json', timestamp_granularities: ['segment', 'word'] }) });
        called = true;
        const value = local ? await local.run(bytes, audio, signal, decodedPcm) : await externalSpeech(ctx, audio, bytes, reference, config, signal);
        let segments = transcriptionSegments(value, audio);
        if (local)
            for (const segment of segments)
                segment.note = '本地转写，按音频停顿分段；连续语音最多 30 秒一段，请核对文字和边界';
        if (reference.trim())
            segments = alignSegmentsWithReference(segments, reference);
        handle.agent.session.append('tool/result', { turn: 1, step: 0, message: createToolResultMessage({ callId, content: [{ type: 'text', text: JSON.stringify(value) }], isError: false }) }, { surfaceOp: 'append' });
        called = false;
        signal.throwIfAborted();
        return segments;
    }
    catch (error) {
        if (called)
            handle.agent.session.append('tool/result', { turn: 1, step: 0, message: createToolResultMessage({ callId, content: [{ type: 'text', text: 'Transcription did not complete; no draft was published.' }], isError: true }) }, { surfaceOp: 'append' });
        throw error;
    }
    finally {
        await handle.dispose();
    }
}
async function externalSpeech(ctx, audio, bytes, reference, config, signal) {
    if (!config.baseUrl)
        throw new Error('请配置外部语音服务的 speech.baseUrl、speech.apiKeyRef 和 speech.model，或使用本地模式');
    const url = new URL(config.baseUrl.replace(/\/$/u, '') + '/audio/transcriptions');
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname)))
        throw new Error('语音服务须使用 HTTPS，或本机回环地址');
    const resolved = await ctx.credentials.resolve(credentialRef(config.apiKeyRef));
    const credential = typeof resolved === 'string' ? resolved : resolved && typeof resolved === 'object' && 'value' in resolved && typeof resolved.value === 'string' ? resolved.value : undefined;
    if (!credential)
        throw new Error('请配置语音转写服务凭据');
    const form = new FormData();
    form.append('file', new Blob([new Uint8Array(bytes)], { type: audio.mediaType }), audio.filename);
    form.append('model', config.model);
    form.append('response_format', 'verbose_json');
    form.append('timestamp_granularities[]', 'segment');
    form.append('timestamp_granularities[]', 'word');
    if (config.language && config.language !== 'auto')
        form.append('language', config.language);
    if (reference)
        form.append('prompt', reference.slice(0, 4000));
    const response = await fetch(url, { method: 'POST', headers: { Authorization: 'Bearer ' + credential }, body: form, signal, redirect: 'error' });
    if (!response.ok)
        throw new Error('语音服务请求失败（HTTP ' + response.status + '），请检查配置后重试');
    const reader = response.body?.getReader();
    if (!reader)
        throw new Error('语音服务未返回分句时间');
    const chunks = [];
    let size = 0;
    try {
        for (;;) {
            const part = await reader.read();
            if (part.done)
                break;
            size += part.value.length;
            if (size > 1_048_576)
                throw new Error('语音服务返回内容过大');
            chunks.push(part.value);
        }
    }
    finally {
        await reader.cancel();
        reader.releaseLock();
    }
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return value;
}
//# sourceMappingURL=transcribe.js.map