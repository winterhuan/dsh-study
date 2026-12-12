/** Local PCM decoding and pause-based draft timing; no word alignment is inferred. */
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const rate = 16000;
const maxSeconds = 600;
/** Decode only the admitted audio formats; cancellation joins the child before removing its private files. */
export async function decodeSpeechAudio(ctx, bytes, audio, executable, signal, limitSeconds = maxSeconds) {
    if (audio.duration !== undefined && audio.duration > limitSeconds)
        throw new Error('本地自动分句支持最长 10 分钟的音频，请分段上传或手动核对分句');
    const subprocess = ctx.get('subprocess');
    if (!subprocess)
        throw new Error('本地音频解码需要启用 DSH subprocess 服务');
    signal.throwIfAborted();
    const root = await mkdtemp(join(tmpdir(), 'study-speech-'));
    try {
        const input = join(root, 'source'), output = join(root, 'audio.pcm');
        await writeFile(input, bytes);
        signal.throwIfAborted();
        const format = { 'audio/wav': 'wav', 'audio/mpeg': 'mp3', 'audio/mp4': 'mov', 'audio/webm': 'matroska', 'audio/ogg': 'ogg' }[audio.mediaType];
        const handle = subprocess.spawn({
            argv: [executable, '-nostdin', '-hide_banner', '-loglevel', 'error', '-protocol_whitelist', 'file,pipe', '-f', format, '-i', input, '-map', '0:a:0', '-vn', '-t', String(limitSeconds + 1), '-ac', '1', '-ar', String(rate), '-f', 's16le', output],
            cwd: root, graceMs: 1000, signal,
            stdio: { stdin: 'ignore', stdout: { maxBytes: 1024 }, stderr: { maxBytes: 4096 } },
        });
        try {
            const outcome = await handle.done;
            signal.throwIfAborted();
            if (outcome.exitCode !== 0 || outcome.signal)
                throw new Error('音频解码失败，请检查原音是否能正常播放');
        }
        catch (error) {
            signal.throwIfAborted();
            if (error instanceof Error && 'code' in error && error.code === 'ENOENT')
                throw new Error('未找到 FFmpeg，请在 DSH 主机安装 FFmpeg，或设置 speech.ffmpegPath');
            throw error;
        }
        finally {
            handle.terminate();
            await handle.waitForExit();
        }
        const size = (await stat(output)).size;
        if (!size || size % 2 || size > limitSeconds * rate * 2)
            throw new Error('解码后的音频为空或超过 ' + limitSeconds + ' 秒限制');
        if (audio.duration !== undefined && Math.abs(size / (rate * 2) - audio.duration) > 0.25)
            throw new Error('解码时长与原音记录不符，请重新上传原音后再生成');
        signal.throwIfAborted();
        return await readFile(output);
    }
    finally {
        await rm(root, { recursive: true, force: true });
    }
}
/** Locate audible ranges using 20 ms RMS frames and 400 ms pauses; continuous ranges are capped at 30 seconds. */
export function speechRanges(pcm) {
    const frame = rate / 50, silence = rate * 0.4, padding = rate * 0.16, count = pcm.length / 2;
    const ranges = [];
    let start = -1, last = 0;
    const finish = () => {
        if (start < 0)
            return;
        let from = Math.max(ranges.at(-1)?.end ?? 0, start - padding);
        const end = Math.min(count, last + padding);
        while (from < end) {
            const to = Math.min(end, from + rate * 30);
            ranges.push({ start: from, end: to });
            from = to;
        }
        start = -1;
    };
    for (let offset = 0; offset < count; offset += frame) {
        const end = Math.min(count, offset + frame);
        let energy = 0;
        for (let sample = offset; sample < end; sample++)
            energy += (pcm.readInt16LE(sample * 2) / 32768) ** 2;
        if (Math.sqrt(energy / (end - offset)) >= 0.008) {
            if (start < 0)
                start = offset;
            last = end;
        }
        else if (start >= 0 && end - last >= silence)
            finish();
    }
    finish();
    if (ranges.length > 500)
        throw new Error('分段超过 500 段，请拆分原音后再生成');
    return ranges;
}
/** Encode a complete 16 kHz mono PCM WAV for the existing DSH provider. */
export function speechWave(pcm) {
    const wav = Buffer.alloc(44 + pcm.length);
    wav.write('RIFF');
    wav.writeUInt32LE(36 + pcm.length, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(rate, 24);
    wav.writeUInt32LE(rate * 2, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(pcm.length, 40);
    pcm.copy(wav, 44);
    return wav;
}
/** Pin an explicitly local provider before decoding. Model preparation remains owned by DSH's voice settings. */
export function localSpeech(ctx, config) {
    const service = ctx.get('speechToText');
    if (!service)
        throw new Error('请先启用 DSH 本地语音服务，并在语音输入设置中准备本地模型');
    const provider = service.snapshot().providers.find(item => item.id === config.providerId);
    if (!provider || provider.location !== 'host-local')
        throw new Error('所选本地语音模型不可用，请检查 speech.providerId；本地模式不会上传到外部服务');
    if (!['ready', 'standby'].includes(provider.preparation.phase))
        throw new Error('请先在 DSH 语音输入设置中完成本地模型准备，再重试生成分句');
    const spec = service.resolve({ audio: new Uint8Array(), providerId: provider.id, language: config.language });
    return {
        arguments: { mode: 'local', providerId: provider.id, language: spec.language, timing: 'audio-pauses', maxSegmentSeconds: 30 },
        async run(bytes, audio, signal, decodedPcm) {
            const pcm = decodedPcm ?? await decodeSpeechAudio(ctx, bytes, audio, config.ffmpegPath, signal);
            const segments = [];
            for (const range of speechRanges(pcm)) {
                signal.throwIfAborted();
                const result = await service.transcribe({ ...spec, audio: speechWave(pcm.subarray(range.start * 2, range.end * 2)) }, signal);
                signal.throwIfAborted();
                if (result.text.trim())
                    segments.push({ start: range.start / rate, end: Math.min(audio.duration, range.end / rate), text: result.text.trim() });
            }
            if (!segments.length)
                throw new Error('未识别到语音，请检查原音音量，或手动填写分句');
            return { segments };
        },
    };
}
//# sourceMappingURL=local-speech.js.map