/** Tests for local video environment doctor and Chrome CDP + FFmpeg MP4 rendering. */
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, onTestFinished } from 'vitest'
import { EXPLAINER_ISLAND_TYPE } from '../src/explainer-meta.ts'
import { probeVideoEnvironment, renderExplainerMp4 } from '../src/student/video/service.ts'

const TINY_EXPLAINER = `<!doctype html>
<html lang="zh-CN">
<head><meta charset="utf-8"><style>
  body { background: #faf7f0; font-family: system-ui, sans-serif; color: #111827; }
  .scene { display: flex; align-items: center; justify-content: center; font-size: 64px; font-weight: 800; }
</style></head>
<body>
<script type="${EXPLAINER_ISLAND_TYPE}">
{
  "slides": [
    { "sceneId": "s1", "label": "第一幕", "fragments": [1.0], "fragmentNarrations": ["第一步：看清题目。"] },
    { "sceneId": "s2", "label": "第二幕", "fragments": [2.0], "fragmentNarrations": ["第二步：得出答案。"] }
  ],
  "slideSequences": []
}
</script>
<div data-width="640" data-height="360">
  <section class="scene" data-composition-id="s1" data-start="0" data-duration="1.2" data-label="第一幕">
    <div id="box">3 + 4 = ?</div>
  </section>
  <section class="scene" data-composition-id="s2" data-start="1.2" data-duration="1.2" data-label="第二幕">
    <div id="ans">3 + 4 = 7</div>
  </section>
</div>
<script>
  window.__hfSeek = function (t) {
    var box = document.getElementById('box');
    if (box) box.style.transform = 'scale(' + (0.85 + Math.min(1, t) * 0.15).toFixed(2) + ')';
  };
</script>
</body>
</html>`

/** Build a tiny valid 0.35s 16-bit PCM mono WAV buffer for deterministic audio muxing tests. */
function makeSineWavBase64(durationSec = 0.35, sampleRate = 16000): string {
  const numSamples = Math.floor(durationSec * sampleRate)
  const dataSize = numSamples * 2
  const buf = Buffer.alloc(44 + dataSize)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + dataSize, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(sampleRate, 24)
  buf.writeUInt32LE(sampleRate * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(dataSize, 40)
  for (let i = 0; i < numSamples; i++) {
    const sample = Math.round(Math.sin((2 * Math.PI * 440 * i) / sampleRate) * 6000)
    buf.writeInt16LE(sample, 44 + i * 2)
  }
  return buf.toString('base64')
}

describe('local video doctor and MP4 renderer', () => {
  it('probes host browser, FFmpeg, and optional HyperFrames CLI', async () => {
    const report = await probeVideoEnvironment({ signal: new AbortController().signal })
    expect(typeof report.mp4Ready).toBe('boolean')
    expect(typeof report.browser.available).toBe('boolean')
    expect(typeof report.ffmpeg.available).toBe('boolean')
    expect(report.mp4Ready).toBe(report.browser.available && report.ffmpeg.available)
  })

  it('renders a valid local H.264/AAC MP4 with synced audio and persists to .study/videos when environment is ready', async () => {
    const signal = new AbortController().signal
    const doctor = await probeVideoEnvironment({ signal })
    if (!doctor.mp4Ready) return

    const workspaceDir = await mkdtemp(join(tmpdir(), 'dsh-study-mp4-test-'))
    onTestFinished(() => rm(workspaceDir, { recursive: true, force: true }))
    const wavB64 = makeSineWavBase64(0.35)

    const result = await renderExplainerMp4({
      request: {
        title: '加法演示测试',
        html: TINY_EXPLAINER,
        fps: 12,
        includeAudio: true,
        saveToWorkspace: true,
      },
      workspaceDir,
      signal,
      synthesizeSpeech: async () => ({ mode: 'audio', mediaType: 'audio/wav', data: wavB64, cached: false }),
    })

    expect(result.mediaType).toBe('video/mp4')
    expect(result.hasAudio).toBe(true)
    expect(result.width).toBe(640)
    expect(result.height).toBe(360)
    expect(result.fps).toBe(12)
    expect(result.bytes).toBeGreaterThan(2000)
    expect(result.durationSec).toBeGreaterThanOrEqual(2)
    expect(result.savedPath).toMatch(/^\.study\/videos\/加法演示测试-.*\.mp4$/u)
    expect(result.data).toBeTruthy()

    const savedBytes = await readFile(join(workspaceDir, result.savedPath!))
    expect(savedBytes.length).toBe(result.bytes)
    // Verify ISO BMFF / MP4 `ftyp` header signature
    expect(savedBytes.subarray(4, 8).toString('ascii')).toBe('ftyp')
  }, 45_000)
})
