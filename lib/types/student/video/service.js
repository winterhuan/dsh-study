/** Local cross-platform Chrome CDP + FFmpeg MP4 renderer for HyperFrames-compatible study explainers. */
import { spawn } from 'node:child_process';
import { access, constants, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseBuffer } from 'music-metadata';
import { buildExplainerSteps, validateExplainerDocument } from "../../explainer-meta.js";
import { execFileWithAbort } from "../shared-io.js";
import { renderExplainerMp4RequestSchema } from "./schema.js";
const MAX_VIDEO_SECONDS = 90, MAX_INLINE_MP4_BYTES = 12 * 1024 * 1024;
const PROBE_TIMEOUT_MS = 4000, RENDER_TIMEOUT_MS = 180_000, STAGE_MAX_W = 1280, STAGE_MAX_H = 720;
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
const isExecutable = (filePath) => access(filePath, process.platform === 'win32' ? constants.F_OK : constants.X_OK).then(() => true, () => false);
const execText = async (command, args, signal) => (await execFileWithAbort(command, args, { signal, timeoutMs: PROBE_TIMEOUT_MS, maxBuffer: 512 * 1024 })).stdout;
const stopChild = (child) => { if (child && child.exitCode === null) {
    try {
        child.kill('SIGTERM');
    }
    catch { /* already exited */ }
} };
async function whichBinary(name, signal) {
    try {
        return (await execText(process.platform === 'win32' ? 'where' : 'which', [name], signal)).split(/\r?\n/u).map(l => l.trim()).find(Boolean);
    }
    catch {
        return undefined;
    }
}
async function detectBrowser(signal, explicitPath) {
    const envPath = explicitPath?.trim() || process.env['CHROME_PATH']?.trim() || process.env['CHROMIUM_PATH']?.trim();
    if (envPath && await isExecutable(envPath))
        return { available: true, path: envPath, detail: 'Configured browser' };
    const localAppData = process.platform === 'win32' ? process.env['LOCALAPPDATA']?.trim() : undefined;
    const candidates = process.platform === 'darwin'
        ? MAC_BROWSERS
        : process.platform === 'win32'
            ? [...(localAppData ? [{ name: 'Google Chrome', path: join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe') }] : []), ...WIN_BROWSERS]
            : undefined;
    if (candidates) {
        for (const candidate of candidates)
            if (await isExecutable(candidate.path))
                return { available: true, path: candidate.path, detail: candidate.name };
        return { available: false };
    }
    for (const bin of LINUX_BROWSER_BINS) {
        const found = await whichBinary(bin, signal);
        if (found)
            return { available: true, path: found, detail: bin };
    }
    return { available: false };
}
async function detectFfmpeg(signal, ffmpegPath = 'ffmpeg') {
    const candidate = ffmpegPath.trim() || 'ffmpeg';
    try {
        const firstLine = (await execText(candidate, ['-version'], signal)).split(/\r?\n/u)[0]?.trim();
        const resolved = candidate.includes('/') || candidate.includes('\\') ? candidate : (await whichBinary(candidate, signal)) ?? candidate;
        return { available: true, path: resolved, ...(firstLine ? { detail: firstLine.slice(0, 80) } : {}) };
    }
    catch {
        return { available: false, path: candidate };
    }
}
/** Probe local host environment for browser, FFmpeg, and optional HyperFrames CLI availability. */
export async function probeVideoEnvironment(options) {
    const [browser, ffmpeg, hyperframesPath] = await Promise.all([
        detectBrowser(options.signal, options.browserPath),
        detectFfmpeg(options.signal, options.ffmpegPath),
        whichBinary('hyperframes', options.signal),
    ]);
    const hyperframesCli = hyperframesPath ? { available: true, path: hyperframesPath, detail: 'hyperframes CLI' } : { available: false };
    return { browser, ffmpeg, hyperframesCli, mp4Ready: browser.available && ffmpeg.available };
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
            catch { /* ignore malformed event frames */ }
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
            ws.addEventListener('open', () => { signal.removeEventListener('abort', onAbort); resolve(new MinimalCdpClient(ws)); }, { once: true });
            ws.addEventListener('error', () => { signal.removeEventListener('abort', onAbort); reject(new Error('Could not connect to local browser DevTools websocket')); }, { once: true });
        });
    }
    send(method, params = {}, signal) {
        if (this.closed)
            return Promise.reject(new Error('CDP connection is closed'));
        if (signal?.aborted)
            return Promise.reject(new Error('Aborted'));
        const id = this.nextId++;
        return new Promise((resolve, reject) => {
            const onAbort = () => { this.pending.delete(id); reject(new Error('Aborted')); };
            signal?.addEventListener('abort', onAbort, { once: true });
            this.pending.set(id, {
                resolve: val => { signal?.removeEventListener('abort', onAbort); resolve(val); },
                reject: err => { signal?.removeEventListener('abort', onAbort); reject(err); },
            });
            this.ws.send(JSON.stringify({ id, method, params }));
        });
    }
    close() { this.closed = true; try {
        this.ws.close();
    }
    catch { /* already closed */ } }
}
async function launchHeadlessChrome(browserPath, userDataDir, signal) {
    const args = [
        '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
        '--disable-sync', '--metrics-recording-only', '--mute-audio', '--hide-scrollbars', '--use-mock-keychain',
        '--password-store=basic', '--remote-debugging-port=0', `--user-data-dir=${userDataDir}`, 'about:blank',
    ];
    const child = spawn(browserPath, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    const wsBrowserUrl = await new Promise((resolve, reject) => {
        let stderr = '', settled = false;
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
        const onAbort = () => { stopChild(child); finish(new Error('Aborted')); };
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
    const listRes = await fetch(`http://${new URL(wsBrowserUrl).host}/json/list`, { signal });
    if (!listRes.ok)
        throw new Error('Could not query local browser page targets');
    const pageTarget = (await listRes.json()).find(t => t.type === 'page' && t.webSocketDebuggerUrl);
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
    document.querySelectorAll('[data-composition-id][data-start][data-duration]').forEach(function (el) {
      el.setAttribute('data-hf-active', activeSceneId && el.getAttribute('data-composition-id') === activeSceneId ? 'true' : 'false');
    });
    if (typeof window.__hfSeek === 'function') { try { window.__hfSeek(time, activeSceneId); } catch (_e) {} }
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
    var text = subtitle ? String(subtitle).trim() : '';
    subEl.textContent = text;
    subEl.style.display = text ? 'block' : 'none';
  };
})();
</script>`;
    let doc = /<\/head>/iu.test(rawHtml) ? rawHtml.replace(/<\/head>/iu, `${stageCss}\n</head>`) : `${stageCss}\n${rawHtml}`;
    return /<\/body>/iu.test(doc) ? doc.replace(/<\/body>/iu, `${harnessScript}\n</body>`) : `${doc}\n${harnessScript}`;
}
async function measureAudioDurationSec(buffer, mimeType) {
    try {
        const duration = (await parseBuffer(buffer, { mimeType })).format.duration;
        if (duration && Number.isFinite(duration) && duration > 0)
            return duration;
    }
    catch { /* fallback to conservative estimate */ }
    return 2.5;
}
const sanitizeFilename = (title) => title.replace(/[\\/:*?"<>|\s]+/gu, '-').replace(/^-+|-+$/gu, '').slice(0, 48) || 'study-explainer';
/** Render a validated HyperFrames-compatible explainer document into a local H.264/AAC MP4 video. */
export async function renderExplainerMp4(options) {
    const parsedReq = renderExplainerMp4RequestSchema.parse(options.request);
    const lifetime = AbortSignal.any([options.signal, AbortSignal.timeout(RENDER_TIMEOUT_MS)]);
    const doctor = await probeVideoEnvironment({ ffmpegPath: options.ffmpegPath, browserPath: options.browserPath, signal: lifetime });
    if (!doctor.browser.available || !doctor.browser.path)
        throw new Error('未检测到本机 Chrome / Chromium / Edge 浏览器，无法在本地导出 MP4 视频');
    if (!doctor.ffmpeg.available || !doctor.ffmpeg.path)
        throw new Error('未检测到本机 FFmpeg，请先安装 FFmpeg 或在配置中指定路径后再导出 MP4');
    const validated = validateExplainerDocument(parsedReq.html);
    const steps = buildExplainerSteps(validated.scenes, validated.manifest.slides);
    if (!steps.length)
        throw new Error('动画微课没有可渲染的主线步骤');
    const scale = Math.min(1, STAGE_MAX_W / validated.width, STAGE_MAX_H / validated.height);
    const outWidth = Math.max(320, Math.round((validated.width * scale) / 2) * 2);
    const outHeight = Math.max(240, Math.round((validated.height * scale) / 2) * 2);
    const fps = parsedReq.fps;
    const workDir = await mkdtemp(join(tmpdir(), 'dsh-study-video-')), userDataDir = join(workDir, 'chrome-profile');
    await mkdir(userDataDir, { recursive: true });
    let chromeChild, cdp, ffmpegChild;
    try {
        const segments = [];
        let cursor = 0;
        for (let i = 0; i < steps.length; i++) {
            lifetime.throwIfAborted();
            const step = steps[i], rawAnim = Math.max(0.35, Math.min(3.5, Math.max(0, step.time - step.fromTime)));
            let audioPath, audioDuration = 0;
            if (parsedReq.includeAudio && options.synthesizeSpeech && step.narration.trim()) {
                try {
                    const reply = await options.synthesizeSpeech({ text: step.narration, language: step.speakLanguage, rate: 1 }, lifetime);
                    if (reply.mode === 'audio' && reply.data) {
                        const buf = Buffer.from(reply.data, 'base64');
                        if (buf.length > 0) {
                            audioPath = join(workDir, `step-${i}.${reply.mediaType.includes('mpeg') ? 'mp3' : 'wav'}`);
                            await writeFile(audioPath, buf);
                            audioDuration = await measureAudioDurationSec(buf, reply.mediaType);
                        }
                    }
                }
                catch (err) {
                    if (lifetime.aborted)
                        throw err;
                }
            }
            const holdDuration = audioDuration > 0 ? Math.max(rawAnim + 0.35, audioDuration + 0.55) : Math.max(rawAnim + 0.9, 2.2);
            segments.push({ step, videoStart: cursor, videoDuration: holdDuration, animDuration: rawAnim, audioPath, audioDelayMs: Math.round(cursor * 1000) });
            cursor += holdDuration;
            if (cursor > MAX_VIDEO_SECONDS)
                break;
        }
        const totalDuration = Math.min(MAX_VIDEO_SECONDS, Math.max(1, cursor)), totalFrames = Math.max(1, Math.ceil(totalDuration * fps));
        const audioSegments = segments.filter((seg) => Boolean(seg.audioPath));
        const htmlFile = join(workDir, 'composition.html');
        await writeFile(htmlFile, buildRenderHarnessHtml(validated.html, validated.width, validated.height), 'utf8');
        const launched = await launchHeadlessChrome(doctor.browser.path, userDataDir, lifetime);
        chromeChild = launched.child;
        cdp = await MinimalCdpClient.connect(launched.wsUrl, lifetime);
        await cdp.send('Page.enable', {}, lifetime);
        await cdp.send('Emulation.setDeviceMetricsOverride', { width: outWidth, height: outHeight, deviceScaleFactor: 1, mobile: false, scale: outWidth / validated.width }, lifetime);
        await cdp.send('Page.navigate', { url: new URL(`file://${htmlFile.replace(/\\/gu, '/')}`).href }, lifetime);
        await cdp.send('Runtime.evaluate', {
            awaitPromise: true,
            expression: `new Promise(r=>{const d=()=>(document.fonts&&document.fonts.ready?document.fonts.ready:Promise.resolve()).then(()=>r(true));if(document.readyState==='complete')d();else window.addEventListener('load',d,{once:true})})`,
        }, lifetime);
        const outMp4 = join(workDir, 'output.mp4');
        const ffmpegArgs = ['-y', '-f', 'image2pipe', '-vcodec', 'png', '-r', String(fps), '-i', 'pipe:0', ...audioSegments.flatMap(s => ['-i', s.audioPath])];
        if (audioSegments.length > 0) {
            const filters = audioSegments.map((seg, idx) => `[${idx + 1}:a]aresample=24000,adelay=${seg.audioDelayMs}|${seg.audioDelayMs}[a${idx}]`);
            filters.push(`${audioSegments.map((_, idx) => `[a${idx}]`).join('')}amix=inputs=${audioSegments.length}:duration=longest:normalize=0,apad=whole_dur=${totalDuration.toFixed(3)}[aout]`);
            ffmpegArgs.push('-filter_complex', filters.join(';'), '-map', '0:v:0', '-map', '[aout]', '-c:a', 'aac', '-b:a', '128k');
        }
        else
            ffmpegArgs.push('-an');
        ffmpegArgs.push('-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast', '-crf', '23', '-movflags', '+faststart', '-t', totalDuration.toFixed(3), outMp4);
        ffmpegChild = spawn(doctor.ffmpeg.path, ffmpegArgs, { stdio: ['pipe', 'ignore', 'pipe'] });
        let ffmpegErr = '';
        ffmpegChild.stderr?.on('data', chunk => { if (ffmpegErr.length < 4096)
            ffmpegErr += String(chunk); });
        const ffmpegDone = new Promise((resolve, reject) => {
            ffmpegChild.once('error', reject);
            ffmpegChild.once('close', code => code === 0 ? resolve() : reject(new Error(`FFmpeg 编码失败（退出码 ${code ?? 'unknown'}）：${ffmpegErr.slice(-300)}`)));
        });
        for (let frame = 0; frame < totalFrames; frame++) {
            lifetime.throwIfAborted();
            const videoT = frame / fps;
            const seg = segments.find(s => videoT >= s.videoStart && videoT < s.videoStart + s.videoDuration) ?? segments.at(-1);
            const animProgress = seg.animDuration > 0 ? Math.min(1, Math.max(0, videoT - seg.videoStart) / seg.animDuration) : 1;
            const timelineT = seg.step.fromTime + (seg.step.time - seg.step.fromTime) * animProgress;
            await cdp.send('Runtime.evaluate', { expression: `window.__dshSeek(${timelineT.toFixed(4)}, ${JSON.stringify(seg.step.sceneId)}, ${JSON.stringify(seg.step.narration)})` }, lifetime);
            const shot = await cdp.send('Page.captureScreenshot', { format: 'png' }, lifetime);
            const b64 = typeof shot['data'] === 'string' ? shot['data'] : '';
            if (!b64)
                throw new Error('无法从本机浏览器截取画面帧');
            if (!ffmpegChild.stdin.write(Buffer.from(b64, 'base64')))
                await new Promise(resolve => ffmpegChild.stdin.once('drain', resolve));
        }
        ffmpegChild.stdin.end();
        await ffmpegDone;
        const mp4Bytes = await readFile(outMp4);
        const filename = `${sanitizeFilename(parsedReq.title)}-${new Date().toISOString().replace(/[:.]/gu, '-').slice(0, 19)}.mp4`;
        let savedPath;
        if (parsedReq.saveToWorkspace && options.workspaceDir) {
            const targetDir = join(options.workspaceDir, '.study', 'videos');
            await mkdir(targetDir, { recursive: true });
            await writeFile(join(targetDir, filename), mp4Bytes);
            savedPath = `.study/videos/${filename}`;
        }
        return {
            filename, mediaType: 'video/mp4', bytes: mp4Bytes.length, durationSec: Number(totalDuration.toFixed(2)),
            width: outWidth, height: outHeight, fps, hasAudio: audioSegments.length > 0,
            ...(savedPath ? { savedPath } : {}), ...(mp4Bytes.length <= MAX_INLINE_MP4_BYTES ? { data: mp4Bytes.toString('base64') } : {}),
        };
    }
    finally {
        cdp?.close();
        stopChild(chromeChild);
        stopChild(ffmpegChild);
        await rm(workDir, { recursive: true, force: true }).catch(() => { });
    }
}
//# sourceMappingURL=service.js.map