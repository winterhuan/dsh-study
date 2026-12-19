/** Local cross-platform Chrome CDP + FFmpeg MP4 renderer for HyperFrames-compatible study explainers. */
import { execFile, spawn } from 'node:child_process';
import { access, constants, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseBuffer } from 'music-metadata';
import { buildExplainerSteps, validateExplainerDocument } from "../../explainer-meta.js";
import { renderExplainerMp4RequestSchema, } from "./schema.js";
const MAX_VIDEO_SECONDS = 90;
const MAX_INLINE_MP4_BYTES = 12 * 1024 * 1024;
const PROBE_TIMEOUT_MS = 4000;
const RENDER_TIMEOUT_MS = 180_000;
const STAGE_MAX_W = 1280;
const STAGE_MAX_H = 720;
const MAC_BROWSERS = [
    { name: 'Google Chrome', path: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' },
    { name: 'Chromium', path: '/Applications/Chromium.app/Contents/MacOS/Chromium' },
    { name: 'Microsoft Edge', path: '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge' },
    { name: 'Brave Browser', path: '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser' },
];
const WIN_BROWSERS = [
    { name: 'Google Chrome', path: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe' },
    { name: 'Google Chrome', path: 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe' },
    { name: 'Microsoft Edge', path: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe' },
    { name: 'Microsoft Edge', path: 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe' },
];
const LINUX_BROWSER_BINS = ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge'];
async function isExecutable(filePath) {
    try {
        await access(filePath, process.platform === 'win32' ? constants.F_OK : constants.X_OK);
        return true;
    }
    catch {
        return false;
    }
}
function execText(command, args, signal, timeout = PROBE_TIMEOUT_MS) {
    return new Promise((resolve, reject) => {
        if (signal.aborted) {
            reject(new Error('Aborted'));
            return;
        }
        let settled = false;
        const finish = (err, stdout = '') => {
            if (settled)
                return;
            settled = true;
            signal.removeEventListener('abort', onAbort);
            if (err)
                reject(err);
            else
                resolve(stdout);
        };
        const child = execFile(command, args, { timeout, maxBuffer: 512 * 1024 }, (err, stdout) => {
            if (signal.aborted)
                finish(new Error('Aborted'));
            else if (err)
                finish(err);
            else
                finish(undefined, String(stdout));
        });
        const onAbort = () => {
            try {
                child.kill('SIGTERM');
            }
            catch { /* exited */ }
            finish(new Error('Aborted'));
        };
        signal.addEventListener('abort', onAbort, { once: true });
    });
}
async function whichBinary(name, signal) {
    const cmd = process.platform === 'win32' ? 'where' : 'which';
    try {
        const out = await execText(cmd, [name], signal, PROBE_TIMEOUT_MS);
        const first = out.split(/\r?\n/u).map(line => line.trim()).find(Boolean);
        return first || undefined;
    }
    catch {
        return undefined;
    }
}
async function detectBrowser(signal, explicitPath) {
    const envPath = explicitPath?.trim() || process.env['CHROME_PATH']?.trim() || process.env['CHROMIUM_PATH']?.trim();
    if (envPath && await isExecutable(envPath)) {
        return { available: true, path: envPath, detail: 'Configured browser' };
    }
    if (process.platform === 'darwin') {
        for (const candidate of MAC_BROWSERS) {
            if (await isExecutable(candidate.path))
                return { available: true, path: candidate.path, detail: candidate.name };
        }
    }
    else if (process.platform === 'win32') {
        const localAppData = process.env['LOCALAPPDATA']?.trim();
        const extras = localAppData ? [{ name: 'Google Chrome', path: join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe') }] : [];
        for (const candidate of [...extras, ...WIN_BROWSERS]) {
            if (await isExecutable(candidate.path))
                return { available: true, path: candidate.path, detail: candidate.name };
        }
    }
    else {
        for (const bin of LINUX_BROWSER_BINS) {
            const found = await whichBinary(bin, signal);
            if (found)
                return { available: true, path: found, detail: bin };
        }
    }
    return { available: false };
}
async function detectFfmpeg(signal, ffmpegPath = 'ffmpeg') {
    const candidate = ffmpegPath.trim() || 'ffmpeg';
    try {
        const out = await execText(candidate, ['-version'], signal, PROBE_TIMEOUT_MS);
        const firstLine = out.split(/\r?\n/u)[0]?.trim();
        const resolved = candidate.includes('/') || candidate.includes('\\') ? candidate : (await whichBinary(candidate, signal)) ?? candidate;
        return { available: true, path: resolved, ...(firstLine ? { detail: firstLine.slice(0, 80) } : {}) };
    }
    catch {
        return { available: false, path: candidate };
    }
}
async function detectHyperframesCli(signal) {
    const found = await whichBinary('hyperframes', signal);
    if (!found)
        return { available: false };
    return { available: true, path: found, detail: 'hyperframes CLI' };
}
/** Probe local host environment for browser, FFmpeg, and optional HyperFrames CLI availability.
 * @param options - Optional explicit FFmpeg/browser paths and cancellation signal.
 * @returns Structured capability report for UI settings and render preconditions.
 */
export async function probeVideoEnvironment(options) {
    const [browser, ffmpeg, hyperframesCli] = await Promise.all([
        detectBrowser(options.signal, options.browserPath),
        detectFfmpeg(options.signal, options.ffmpegPath),
        detectHyperframesCli(options.signal),
    ]);
    return {
        browser,
        ffmpeg,
        hyperframesCli,
        mp4Ready: browser.available && ffmpeg.available,
    };
}
class MinimalCdpClient {
    ws;
    nextId = 1;
    pending = new Map();
    closed = false;
    constructor(ws) {
        this.ws = ws;
        ws.addEventListener('message', event => {
            try {
                const msg = JSON.parse(String(event.data));
                if (typeof msg.id !== 'number')
                    return;
                const entry = this.pending.get(msg.id);
                if (!entry)
                    return;
                this.pending.delete(msg.id);
                if (msg.error)
                    entry.reject(new Error(msg.error.message || 'CDP error'));
                else
                    entry.resolve(msg.result ?? {});
            }
            catch {
                /* ignore malformed event frames */
            }
        });
        ws.addEventListener('close', () => {
            this.closed = true;
            for (const [, entry] of this.pending)
                entry.reject(new Error('CDP connection closed'));
            this.pending.clear();
        });
    }
    static connect(url, signal) {
        return new Promise((resolve, reject) => {
            if (signal.aborted) {
                reject(new Error('Aborted'));
                return;
            }
            const ws = new WebSocket(url);
            const onAbort = () => { try {
                ws.close();
            }
            catch { /* noop */ } reject(new Error('Aborted')); };
            signal.addEventListener('abort', onAbort, { once: true });
            ws.addEventListener('open', () => {
                signal.removeEventListener('abort', onAbort);
                resolve(new MinimalCdpClient(ws));
            }, { once: true });
            ws.addEventListener('error', () => {
                signal.removeEventListener('abort', onAbort);
                reject(new Error('Could not connect to local browser DevTools websocket'));
            }, { once: true });
        });
    }
    send(method, params = {}, signal) {
        if (this.closed)
            return Promise.reject(new Error('CDP connection is closed'));
        if (signal?.aborted)
            return Promise.reject(new Error('Aborted'));
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            const onAbort = () => {
                this.pending.delete(id);
                reject(new Error('Aborted'));
            };
            signal?.addEventListener('abort', onAbort, { once: true });
            this.pending.set(id, {
                resolve: val => { signal?.removeEventListener('abort', onAbort); resolve(val); },
                reject: err => { signal?.removeEventListener('abort', onAbort); reject(err); },
            });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }
    close() {
        this.closed = true;
        try {
            this.ws.close();
        }
        catch { /* already closed */ }
    }
}
async function launchHeadlessChrome(browserPath, userDataDir, signal) {
    const args = [
        '--headless=new',
        '--disable-gpu',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--disable-sync',
        '--metrics-recording-only',
        '--mute-audio',
        '--hide-scrollbars',
        '--use-mock-keychain',
        '--password-store=basic',
        '--remote-debugging-port=0',
        `--user-data-dir=${userDataDir}`,
        'about:blank',
    ];
    const child = spawn(browserPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const wsBrowserUrl = await new Promise((resolve, reject) => {
        let stderr = '';
        let settled = false;
        const timer = setTimeout(() => finish(new Error('Timed out waiting for local headless Chrome to start')), 12_000);
        const finish = (err, url) => {
            if (settled)
                return;
            settled = true;
            clearTimeout(timer);
            signal.removeEventListener('abort', onAbort);
            if (err)
                reject(err);
            else
                resolve(url);
        };
        const onAbort = () => {
            try {
                child.kill('SIGTERM');
            }
            catch { /* exited */ }
            finish(new Error('Aborted'));
        };
        signal.addEventListener('abort', onAbort, { once: true });
        child.stderr?.on('data', chunk => {
            stderr += String(chunk);
            const match = /DevTools listening on (ws:\/\/[^\s]+)/u.exec(stderr);
            if (match?.[1])
                finish(undefined, match[1]);
        });
        child.once('error', err => finish(err));
        child.once('exit', code => finish(new Error(`Headless browser exited early (code ${code ?? 'unknown'})`)));
    });
    const parsed = new URL(wsBrowserUrl);
    const listRes = await fetch(`http://${parsed.host}/json/list`, { signal });
    if (!listRes.ok)
        throw new Error('Could not query local browser page targets');
    const targets = await listRes.json();
    const pageTarget = targets.find(t => t.type === 'page' && t.webSocketDebuggerUrl);
    if (!pageTarget?.webSocketDebuggerUrl)
        throw new Error('No headless browser page target available');
    return { child, wsUrl: pageTarget.webSocketDebuggerUrl };
}
function buildRenderHarnessHtml(rawHtml, width, height) {
    const stageCss = `<style id="__dsh_render_stage__">
html, body { width: ${width}px !important; height: ${height}px !important; margin: 0 !important; padding: 0 !important; overflow: hidden !important; background: #111827; }
body { position: relative !important; }
[data-composition-id][data-start][data-duration] { position: absolute !important; inset: 0 !important; width: 100% !important; height: 100% !important; }
[data-composition-id][data-start][data-duration][data-hf-active="false"] { opacity: 0 !important; visibility: hidden !important; pointer-events: none !important; z-index: 0 !important; }
[data-composition-id][data-start][data-duration][data-hf-active="true"] { opacity: 1 !important; visibility: visible !important; pointer-events: auto !important; z-index: 2 !important; }
#__dsh_subtitle__ { position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%); max-width: 88%; padding: 10px 24px; border-radius: 14px; background: rgba(15, 23, 42, 0.84); color: #f8fafc; font: 600 24px/1.4 "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", system-ui, sans-serif; text-align: center; z-index: 99999; pointer-events: none; box-shadow: 0 8px 24px rgba(0,0,0,0.28); display: none; }
</style>`;
    const harnessScript = `<script id="__dsh_render_harness__">
(function () {
  window.openmaicSubmitAnswer = function () {};
  var subEl = document.createElement('div');
  subEl.id = '__dsh_subtitle__';
  document.body.appendChild(subEl);
  window.__dshSeek = function (time, activeSceneId, subtitle) {
    document.documentElement.style.setProperty('--hf-t', String(time));
    var scenes = document.querySelectorAll('[data-composition-id][data-start][data-duration]');
    scenes.forEach(function (el) {
      var id = el.getAttribute('data-composition-id') || '';
      var active = activeSceneId ? id === activeSceneId : false;
      el.setAttribute('data-hf-active', active ? 'true' : 'false');
    });
    if (typeof window.__hfSeek === 'function') {
      try { window.__hfSeek(time, activeSceneId); } catch (_e) {}
    }
    if (window.__timelines && typeof window.__timelines === 'object') {
      Object.keys(window.__timelines).forEach(function (k) {
        var tl = window.__timelines[k];
        if (!tl || typeof tl !== 'object') return;
        try {
          if (typeof tl.pause === 'function') tl.pause();
          if (typeof tl.seek === 'function') tl.seek(time, false);
          else if (typeof tl.time === 'function') tl.time(time);
        } catch (_e) {}
      });
    }
    try { window.dispatchEvent(new CustomEvent('hf-seek', { detail: { time: time, activeSceneId: activeSceneId } })); } catch (_e) {}
    if (subtitle && String(subtitle).trim()) {
      subEl.textContent = String(subtitle).trim();
      subEl.style.display = 'block';
    } else {
      subEl.style.display = 'none';
    }
  };
})();
</script>`;
    let doc = rawHtml;
    if (/<\/head>/iu.test(doc))
        doc = doc.replace(/<\/head>/iu, `${stageCss}\n</head>`);
    else
        doc = `${stageCss}\n${doc}`;
    if (/<\/body>/iu.test(doc))
        doc = doc.replace(/<\/body>/iu, `${harnessScript}\n</body>`);
    else
        doc = `${doc}\n${harnessScript}`;
    return doc;
}
async function measureAudioDurationSec(buffer, mimeType) {
    try {
        const metadata = await parseBuffer(buffer, { mimeType });
        if (metadata.format.duration && Number.isFinite(metadata.format.duration) && metadata.format.duration > 0) {
            return metadata.format.duration;
        }
    }
    catch {
        /* fallback to conservative estimate */
    }
    return 2.5;
}
function sanitizeFilename(title) {
    const cleaned = title
        .replace(/[\\/:*?"<>|\s]+/gu, '-')
        .replace(/^-+|-+$/gu, '')
        .slice(0, 48);
    return cleaned || 'study-explainer';
}
/** Render a validated HyperFrames-compatible explainer document into a local H.264/AAC MP4 video.
 * Synthesizes per-step narration via Student TTS when available (voice drives step hold durations),
 * captures deterministic frames from local headless Chrome via CDP, and muxes with FFmpeg.
 */
export async function renderExplainerMp4(options) {
    const parsedReq = renderExplainerMp4RequestSchema.parse(options.request);
    const lifetime = AbortSignal.any([options.signal, AbortSignal.timeout(RENDER_TIMEOUT_MS)]);
    const doctor = await probeVideoEnvironment({
        ffmpegPath: options.ffmpegPath,
        browserPath: options.browserPath,
        signal: lifetime,
    });
    if (!doctor.browser.available || !doctor.browser.path) {
        throw new Error('未检测到本机 Chrome / Chromium / Edge 浏览器，无法在本地导出 MP4 视频');
    }
    if (!doctor.ffmpeg.available || !doctor.ffmpeg.path) {
        throw new Error('未检测到本机 FFmpeg，请先安装 FFmpeg 或在配置中指定路径后再导出 MP4');
    }
    const validated = validateExplainerDocument(parsedReq.html);
    const steps = buildExplainerSteps(validated.scenes, validated.manifest.slides);
    if (steps.length === 0)
        throw new Error('动画微课没有可渲染的主线步骤');
    const scale = Math.min(1, STAGE_MAX_W / validated.width, STAGE_MAX_H / validated.height);
    const outWidth = Math.max(320, Math.round((validated.width * scale) / 2) * 2);
    const outHeight = Math.max(240, Math.round((validated.height * scale) / 2) * 2);
    const fps = parsedReq.fps;
    const workDir = await mkdtemp(join(tmpdir(), 'dsh-study-video-'));
    const userDataDir = join(workDir, 'chrome-profile');
    await mkdir(userDataDir, { recursive: true });
    let chromeChild;
    let cdp;
    let ffmpegChild;
    try {
        // 1. Audio-first step timing: synthesize each step's narration and measure exact duration.
        const segments = [];
        let cursor = 0;
        for (let i = 0; i < steps.length; i++) {
            lifetime.throwIfAborted();
            const step = steps[i];
            const rawAnim = Math.max(0.35, Math.min(3.5, Math.max(0, step.time - step.fromTime)));
            let audioPath;
            let audioDuration = 0;
            if (parsedReq.includeAudio && options.synthesizeSpeech && step.narration.trim()) {
                try {
                    const reply = await options.synthesizeSpeech({ text: step.narration, language: step.speakLanguage, rate: 1 }, lifetime);
                    if (reply.mode === 'audio' && reply.data) {
                        const buf = Buffer.from(reply.data, 'base64');
                        if (buf.length > 0) {
                            const ext = reply.mediaType.includes('mpeg') ? 'mp3' : 'wav';
                            audioPath = join(workDir, `step-${i}.${ext}`);
                            await writeFile(audioPath, buf);
                            audioDuration = await measureAudioDurationSec(buf, reply.mediaType);
                        }
                    }
                }
                catch (err) {
                    if (lifetime.aborted)
                        throw err;
                    // Fall back cleanly to silent timing for this step if TTS fails.
                }
            }
            const holdDuration = audioDuration > 0
                ? Math.max(rawAnim + 0.35, audioDuration + 0.55)
                : Math.max(rawAnim + 0.9, 2.2);
            segments.push({
                step,
                videoStart: cursor,
                videoDuration: holdDuration,
                animDuration: rawAnim,
                audioPath,
                audioDelayMs: Math.round(cursor * 1000),
            });
            cursor += holdDuration;
            if (cursor > MAX_VIDEO_SECONDS)
                break;
        }
        const totalDuration = Math.min(MAX_VIDEO_SECONDS, Math.max(1, cursor));
        const totalFrames = Math.max(1, Math.ceil(totalDuration * fps));
        const audioSegments = segments.filter((seg) => Boolean(seg.audioPath));
        // 2. Write harness HTML to temp file and boot headless Chrome.
        const htmlFile = join(workDir, 'composition.html');
        await writeFile(htmlFile, buildRenderHarnessHtml(validated.html, validated.width, validated.height), 'utf8');
        const launched = await launchHeadlessChrome(doctor.browser.path, userDataDir, lifetime);
        chromeChild = launched.child;
        cdp = await MinimalCdpClient.connect(launched.wsUrl, lifetime);
        await cdp.send('Page.enable', {}, lifetime);
        await cdp.send('Emulation.setDeviceMetricsOverride', {
            width: outWidth,
            height: outHeight,
            deviceScaleFactor: 1,
            mobile: false,
            scale: outWidth / validated.width,
        }, lifetime);
        const pageUrl = new URL(`file://${htmlFile.replace(/\\/gu, '/')}`).href;
        await cdp.send('Page.navigate', { url: pageUrl }, lifetime);
        // Wait for document readyState === complete and fonts settled.
        await cdp.send('Runtime.evaluate', {
            awaitPromise: true,
            expression: `new Promise(resolve => {
        const done = () => (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => resolve(true));
        if (document.readyState === 'complete') done();
        else window.addEventListener('load', done, { once: true });
      })`,
        }, lifetime);
        // 3. Spawn FFmpeg accepting piped PNG frames + optional mixed TTS audio tracks.
        const outMp4 = join(workDir, 'output.mp4');
        const ffmpegArgs = [
            '-y',
            '-f', 'image2pipe',
            '-vcodec', 'png',
            '-r', String(fps),
            '-i', 'pipe:0',
        ];
        for (const seg of audioSegments) {
            ffmpegArgs.push('-i', seg.audioPath);
        }
        if (audioSegments.length > 0) {
            const filters = [];
            const labels = [];
            audioSegments.forEach((seg, idx) => {
                const inputIndex = idx + 1;
                const label = `a${idx}`;
                filters.push(`[${inputIndex}:a]aresample=24000,adelay=${seg.audioDelayMs}|${seg.audioDelayMs}[${label}]`);
                labels.push(`[${label}]`);
            });
            filters.push(`${labels.join('')}amix=inputs=${audioSegments.length}:duration=longest:normalize=0,apad=whole_dur=${totalDuration.toFixed(3)}[aout]`);
            ffmpegArgs.push('-filter_complex', filters.join(';'), '-map', '0:v:0', '-map', '[aout]', '-c:a', 'aac', '-b:a', '128k');
        }
        else {
            ffmpegArgs.push('-an');
        }
        ffmpegArgs.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '23', '-movflags', '+faststart', '-t', totalDuration.toFixed(3), outMp4);
        ffmpegChild = spawn(doctor.ffmpeg.path, ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
        let ffmpegErr = '';
        ffmpegChild.stderr?.on('data', chunk => {
            if (ffmpegErr.length < 4096)
                ffmpegErr += String(chunk);
        });
        const ffmpegDone = new Promise((resolve, reject) => {
            ffmpegChild.once('error', reject);
            ffmpegChild.once('close', code => {
                if (code === 0)
                    resolve();
                else
                    reject(new Error(`FFmpeg 编码失败（退出码 ${code ?? 'unknown'}）：${ffmpegErr.slice(-300)}`));
            });
        });
        // 4. Deterministic frame-by-frame capture loop.
        for (let frame = 0; frame < totalFrames; frame++) {
            lifetime.throwIfAborted();
            const videoT = frame / fps;
            const seg = segments.find(s => videoT >= s.videoStart && videoT < s.videoStart + s.videoDuration) ?? segments[segments.length - 1];
            const localT = Math.max(0, videoT - seg.videoStart);
            const animProgress = seg.animDuration > 0 ? Math.min(1, localT / seg.animDuration) : 1;
            const timelineT = seg.step.fromTime + (seg.step.time - seg.step.fromTime) * animProgress;
            await cdp.send('Runtime.evaluate', {
                expression: `window.__dshSeek(${timelineT.toFixed(4)}, ${JSON.stringify(seg.step.sceneId)}, ${JSON.stringify(seg.step.narration)})`,
            }, lifetime);
            const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, lifetime);
            const b64 = typeof shot['data'] === 'string' ? shot['data'] : '';
            if (!b64)
                throw new Error('无法从本机浏览器截取画面帧');
            const png = Buffer.from(b64, 'base64');
            if (!ffmpegChild.stdin.write(png)) {
                await new Promise(resolve => ffmpegChild.stdin.once('drain', resolve));
            }
        }
        ffmpegChild.stdin.end();
        await ffmpegDone;
        const mp4Bytes = await readFile(outMp4);
        const stamp = new Date().toISOString().replace(/[:.]/gu, '-').slice(0, 19);
        const filename = `${sanitizeFilename(parsedReq.title)}-${stamp}.mp4`;
        let savedPath;
        if (parsedReq.saveToWorkspace && options.workspaceDir) {
            const targetDir = join(options.workspaceDir, '.study', 'videos');
            await mkdir(targetDir, { recursive: true });
            const fullPath = join(targetDir, filename);
            await writeFile(fullPath, mp4Bytes);
            savedPath = `.study/videos/${filename}`;
        }
        return {
            filename,
            mediaType: 'video/mp4',
            bytes: mp4Bytes.length,
            durationSec: Number(totalDuration.toFixed(2)),
            width: outWidth,
            height: outHeight,
            fps,
            hasAudio: audioSegments.length > 0,
            ...(savedPath ? { savedPath } : {}),
            ...(mp4Bytes.length <= MAX_INLINE_MP4_BYTES ? { data: mp4Bytes.toString('base64') } : {}),
        };
    }
    finally {
        cdp?.close();
        if (chromeChild && chromeChild.exitCode === null) {
            try {
                chromeChild.kill('SIGTERM');
            }
            catch { /* exited */ }
        }
        if (ffmpegChild && ffmpegChild.exitCode === null) {
            try {
                ffmpegChild.kill('SIGTERM');
            }
            catch { /* exited */ }
        }
        await rm(workDir, { recursive: true, force: true }).catch(() => { });
    }
}
//# sourceMappingURL=service.js.map