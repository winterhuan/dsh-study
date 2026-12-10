/** Audio timing and managed decoder lifetime without system codec or model dependencies. */
import { Context } from '@deepseek-ai/cordis'
import Subprocess from '@deepseek-ai/dsh-subprocess-local'
import { validateWave } from '@deepseek-ai/dsh-experimental-speech-to-text/wave'
import { stat } from 'node:fs/promises'
import { expect, it, onTestFinished, vi } from 'vitest'
import { decodeSpeechAudio, speechRanges, speechWave } from '../../src/student/knowledge/local-speech.ts'
import type { LessonAudio } from '../../src/student/knowledge/audio-schema.ts'

const audio: LessonAudio = { id: 'audio', bookId: 'book', lessonId: 'lesson', pageIds: ['page'], title: 'Reading', description: '', filename: 'reading.wav', path: 'reading.wav', sha256: 'a'.repeat(64), mediaType: 'audio/wav', duration: 4, byteLength: 128044, createdAt: 1 }
function pcm(seconds: number, ranges: [number, number][]) {
  const bytes = Buffer.alloc(seconds * 32000)
  for (const [start, end] of ranges) for (let i = start * 16000; i < end * 16000; i++) bytes.writeInt16LE(3000, i * 2)
  return bytes
}
it('derives timing from audio pauses, retains edges, and bounds continuous speech', () => {
  expect(speechRanges(pcm(4, [[0, 1], [2, 4]]))).toEqual([{ start: 0, end: 18560 }, { start: 29440, end: 64000 }])
  expect(speechRanges(pcm(61, [[0, 61]]))).toEqual([{ start: 0, end: 480000 }, { start: 480000, end: 960000 }, { start: 960000, end: 976000 }])
  expect(speechRanges(pcm(4, []))).toEqual([])
  expect(validateWave(speechWave(pcm(4, [[1, 2]])), 30)).toBe(4)
})
async function decoder(script: string) {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  await ctx.plugin(Subprocess)
  const spawn = ctx.subprocess.spawn.bind(ctx.subprocess)
  const spy = vi.spyOn(ctx.subprocess, 'spawn').mockImplementation(spec => spawn({ ...spec, argv: [process.execPath, '-e', script, spec.argv.at(-1)!] }))
  return { ctx, spy }
}
it('decodes into a private directory and removes it after a validated result', async () => {
  const { ctx, spy } = await decoder("require('fs').writeFileSync(process.argv[1], Buffer.alloc(128000))")
  expect((await decodeSpeechAudio(ctx, Buffer.from('source'), audio, 'ffmpeg', new AbortController().signal)).length).toBe(128000)
  const spec = spy.mock.calls[0]![0]
  expect(spec.argv).toContain('file,pipe')
  expect(spec.argv).toContain('wav')
  await expect(stat(spec.cwd)).rejects.toMatchObject({ code: 'ENOENT' })
})
it('joins decoder termination on cancellation before removing its directory', async () => {
  const ctx = new Context(), abort = new AbortController()
  let finish!: () => void
  const started = new Promise<void>(resolve => { finish = resolve })
  onTestFinished(async () => { abort.abort(); await ctx.fiber.dispose() })
  await ctx.plugin(Subprocess)
  const spawn = ctx.subprocess.spawn.bind(ctx.subprocess)
  const spy = vi.spyOn(ctx.subprocess, 'spawn').mockImplementation(spec => {
    const handle = spawn({ ...spec, argv: [process.execPath, '-e', "process.stdout.write('ready'); setInterval(() => {}, 1000)"], stdio: { ...spec.stdio, stdout: 'pipe' } })
    handle.stdout!.once('data', () => finish()); handle.stdout!.resume()
    return handle
  })
  const pending = decodeSpeechAudio(ctx, Buffer.from('source'), audio, 'ffmpeg', abort.signal).then(() => null, error => error)
  onTestFinished(async () => { abort.abort(); await pending })
  await Promise.race([started, pending.then(error => { throw error ?? new Error('Decoder exited before readiness') })])
  abort.abort()
  expect(await pending).toMatchObject({ name: 'AbortError' })
  const handle = spy.mock.results[0]!.value
  expect(await handle.waitForExit()).toBe(true)
  await expect(stat(spy.mock.calls[0]![0].cwd)).rejects.toMatchObject({ code: 'ENOENT' })
})
it('rejects failed, missing, overlong and mismatched decoding without leaving files', async () => {
  const { ctx, spy } = await decoder("require('fs').writeFileSync(process.argv[1], Buffer.alloc(32000))")
  await expect(decodeSpeechAudio(ctx, Buffer.from('source'), audio, 'ffmpeg', new AbortController().signal)).rejects.toThrow('时长')
  await expect(stat(spy.mock.calls[0]![0].cwd)).rejects.toMatchObject({ code: 'ENOENT' })
  await expect(decodeSpeechAudio(ctx, Buffer.from('source'), { ...audio, duration: 601 }, 'ffmpeg', new AbortController().signal)).rejects.toThrow('10 分钟')
  spy.mockRestore()
  await expect(decodeSpeechAudio(ctx, Buffer.from('source'), audio, 'study-nonexistent-decoder', new AbortController().signal)).rejects.toThrow('未找到 FFmpeg')
})

it('measures learner audio duration, supports browser formats and rejects clips over two minutes', async () => {
  const { ctx, spy } = await decoder("require('fs').writeFileSync(process.argv[1], Buffer.alloc(32000 * 121))")
  await expect(decodeSpeechAudio(ctx, Buffer.from('clip'), { mediaType: 'audio/webm' }, 'ffmpeg', new AbortController().signal, 120)).rejects.toThrow('120 秒')
  expect(spy.mock.calls[0]![0].argv).toContain('matroska')
  await expect(stat(spy.mock.calls[0]![0].cwd)).rejects.toMatchObject({ code: 'ENOENT' })
})
