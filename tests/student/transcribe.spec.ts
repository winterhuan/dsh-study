import SpeechToText from '@deepseek-ai/dsh-experimental-speech-to-text'
import type { SpeechProviderId } from '@deepseek-ai/dsh-experimental-speech-to-text/types'
import { validateWave } from '@deepseek-ai/dsh-experimental-speech-to-text/wave'
import { brandString } from '@deepseek-ai/dsh-brand'
import Subprocess from '@deepseek-ai/dsh-subprocess-local'
import { localSpeech } from '../../src/student/knowledge/local-speech.ts'
import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { SessionId } from '@deepseek-ai/dsh-session'
import { createServer, type ServerResponse } from 'node:http'
import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished, vi } from 'vitest'
import { speechConfig } from '../../src/student/knowledge/speech-config.ts'
import { readingText } from '../../src/student/tutoring/reading.ts'
import { transcribe } from '../../src/student/knowledge/transcribe.ts'
import type { LessonAudio } from '../../src/student/knowledge/audio-schema.ts'
import { createSessionFixture, mountSessionFixture } from './session-fixtures.ts'

const audio: LessonAudio = { id: 'audio', bookId: 'book', lessonId: 'lesson', pageIds: ['page'], title: 'Reading', description: '', filename: 'reading.wav', path: 'reading.wav', sha256: 'a'.repeat(64), mediaType: 'audio/wav', duration: 10, byteLength: 5, createdAt: 1 }
async function fixture(reply: (form: FormData, response: ServerResponse) => void) {
  const root = await mkdtemp(join(tmpdir(), 'study-speech-'))
  const ctx = new Context()
  const server = createServer(async (request, response) => {
    try {
      expect(request.url).toBe('/audio/transcriptions')
      expect(request.headers.authorization).toBe('Bearer fixture-secret')
      const chunks: Buffer[] = []
      for await (const chunk of request) chunks.push(Buffer.from(chunk))
      const form = await new Request('http://localhost', { method: 'POST', headers: { 'content-type': request.headers['content-type']! }, body: Buffer.concat(chunks) }).formData()
      reply(form, response)
    } catch (error) { response.writeHead(500).end(String(error)) }
  })
  onTestFinished(async () => {
    server.closeAllConnections()
    await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()))
    await ctx.fiber.dispose()
    await rm(root, { recursive: true, force: true })
  })
  await mountSessionFixture(ctx)
  const session = await createSessionFixture(ctx, 'speech-owner', { cwd: root })
  const worker = await createSessionFixture(ctx, 'speech-worker', { cwd: root })
  const dispose = vi.fn(async () => {})
  ctx.provide('studentRecords', { root } as Context['studentRecords'])
  ctx.provide('credentials', { resolve: async () => 'fixture-secret' } as Context['credentials'])
  ctx.provide('sessionTitle', { rename: vi.fn() } as Context['sessionTitle'])
  ctx.provide('attachments', { saveFile: vi.fn(async () => ({ id: 'fixture' })), admitPromptContent: async () => [{ type: 'text', text: 'Source audio retained by fixture' }] } as Context['attachments'])
  ctx.provide('agents', { create: vi.fn(async () => ({ agent: { session: worker }, dispose })) } as Context['agents'])
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve() }) })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected loopback listener')
  return { ctx, agent: { session } as Agent, worker, dispose, config: speechConfig({ mode: 'external', baseUrl: 'http://127.0.0.1:' + address.port, apiKeyRef: 'SPEECH_KEY', model: 'fixture' }) }
}
it('sends original bytes and timestamp options, retains native output and releases the task', async () => {
  let received: FormData | undefined
  const f = await fixture((form, response) => { received = form; response.setHeader('content-type', 'application/json'); response.end(JSON.stringify({ segments: [{ start: 0.5, end: 2, text: 'Hello.' }] })) })
  expect(await transcribe(f.ctx, f.agent, audio, Buffer.from('audio'), 'Hello.', f.config, new AbortController().signal)).toMatchObject([{ start: 0.5, end: 2, text: 'Hello.' }])
  expect(received?.get('model')).toBe('fixture')
  expect(received?.get('response_format')).toBe('verbose_json')
  expect(received?.get('timestamp_granularities[]')).toBe('segment')
  expect(received?.get('prompt')).toBe('Hello.')
  const file = received?.get('file')
  expect(file).toBeInstanceOf(File)
  if (!(file instanceof File)) throw new Error('Expected original recording')
  expect(await file.text()).toBe('audio')
  expect(f.worker.snapshotEvents().filter(event => event.type === 'tool/result')).toHaveLength(1)
  expect(JSON.stringify(f.worker.snapshotEvents())).not.toContain('fixture-secret')
  expect(f.dispose).toHaveBeenCalledOnce()
})
it('cancels an in-flight upload response, records failure and disposes the native task', async () => {
  let acknowledge!: () => void
  const received = new Promise<void>(resolve => { acknowledge = resolve })
  const f = await fixture(() => acknowledge()), abort = new AbortController()
  const pending = transcribe(f.ctx, f.agent, audio, Buffer.from('audio'), '', f.config, abort.signal)
  const settled = pending.then(() => null, error => error)
  onTestFinished(async () => { abort.abort(); await settled })
  await Promise.race([received, settled.then(error => { throw error ?? new Error('Expected pending response') })])
  abort.abort()
  expect(await settled).toMatchObject({ name: 'AbortError' })
  expect(f.worker.snapshotEvents().filter(event => event.type === 'tool/result')).toMatchObject([{ data: { message: { isError: true } } }])
  expect(f.dispose).toHaveBeenCalledOnce()
})

it('uses the existing local provider even when a cloud provider is the DSH default', async () => {
  const f = await fixture(() => { throw new Error('Local mode must not upload audio') })
  const { speech, calls, spec } = await localFixture(f.ctx)
  const cloud = vi.fn()
  speech.register({ info: { id: brandString<SpeechProviderId>('cloud'), name: 'Cloud', location: 'cloud', languages: ['auto'] }, transcribe: cloud })
  const rows = await transcribe(f.ctx, f.agent, { ...audio, duration: 4 }, localPcm(), '', speechConfig({}), new AbortController().signal)
  expect(rows).toMatchObject([{ start: 0, end: 1.16, text: 'First.' }, { start: 1.84, end: 4, text: 'Second.' }])
  expect(rows[0]!.note).toContain('本地转写')
  expect(calls).toHaveLength(2)
  expect(calls.map(call => validateWave(call, 30))).toEqual([1.16, 2.16])
  expect(cloud).not.toHaveBeenCalled()
  expect(JSON.stringify(f.worker.snapshotEvents())).toContain('audio-pauses')
  expect(f.dispose).toHaveBeenCalledOnce()
  await expect(stat(spec().cwd)).rejects.toMatchObject({ code: 'ENOENT' })
})
it('does not publish partial local text when a later segment fails', async () => {
  const f = await fixture(() => { throw new Error('Unexpected external upload') })
  const { speech } = await localFixture(f.ctx)
  const call = vi.spyOn(speech, 'transcribe')
  call.mockResolvedValueOnce({ text: 'Partial', audioSeconds: 1, inferenceSeconds: 0 }).mockRejectedValueOnce(new Error('Local inference failed'))
  await expect(transcribe(f.ctx, f.agent, { ...audio, duration: 4 }, localPcm(), '', speechConfig({}), new AbortController().signal)).rejects.toThrow('Local inference failed')
  expect(f.worker.snapshotEvents().filter(event => event.type === 'tool/result')).toMatchObject([{ data: { message: { isError: true } } }])
  expect(f.dispose).toHaveBeenCalledOnce()
})
it('requires an available prepared local provider without preparing or falling back itself', async () => {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose() })
  expect(() => localSpeech(ctx, speechConfig({}))).toThrow('启用 DSH')
  await ctx.plugin(SpeechToText, { defaultProvider: 'cloud', language: 'auto' })
  const speech = ctx.speechToText
  speech.register({ info: { id: brandString<SpeechProviderId>('cloud'), name: 'Cloud', location: 'cloud', languages: ['auto'] }, transcribe: vi.fn() })
  expect(() => localSpeech(ctx, speechConfig({ providerId: 'cloud' }))).toThrow('不会上传')
  const prepare = vi.fn()
  speech.register({ info: { id: brandString<SpeechProviderId>('sensevoice-local'), name: 'Local', location: 'host-local', languages: ['auto'] }, transcribe: vi.fn(), preparation: { snapshot: () => ({ phase: 'unprepared' }), prepare, cancel: async () => {}, subscribe: () => () => {} } })
  expect(() => localSpeech(ctx, speechConfig({}))).toThrow('完成本地模型准备')
  expect(prepare).not.toHaveBeenCalled()
})

async function localFixture(ctx: Context) {
  await ctx.plugin(SpeechToText, { defaultProvider: 'cloud', language: 'auto' })
  await ctx.plugin(Subprocess)
  const spawn = ctx.subprocess.spawn.bind(ctx.subprocess)
  const spy = vi.spyOn(ctx.subprocess, 'spawn').mockImplementation(spec => spawn({ ...spec, argv: [process.execPath, '-e', "require('fs').writeFileSync(process.argv[1], Buffer.from(require('fs').readFileSync(process.argv[2])))", spec.argv.at(-1)!, spec.argv[spec.argv.indexOf('-i') + 1]!] }))
  const calls: Uint8Array[] = [], speech = ctx.speechToText
  speech.register({ info: { id: brandString<SpeechProviderId>('sensevoice-local'), name: 'Local', location: 'host-local', languages: ['auto'] }, transcribe: async input => {
    calls.push(input.audio)
    return { text: calls.length === 1 ? 'First.' : 'Second.', audioSeconds: 1, inferenceSeconds: 0 }
  } })
  return { speech, calls, spec: () => spy.mock.calls[0]![0] }
}

function localPcm() {
  const pcm = Buffer.alloc(128000)
  for (let i = 0; i < 64000; i++) if (i < 16000 || i >= 32000) pcm.writeInt16LE(3000, i * 2)
  return pcm
}
it('cancels local inference, waits for settlement and records no successful result', async () => {
  const f = await fixture(() => { throw new Error('Unexpected external upload') })
  const { speech } = await localFixture(f.ctx)
  const abort = new AbortController()
  let started!: () => void
  const reached = new Promise<void>(resolve => { started = resolve })
  vi.spyOn(speech, 'transcribe').mockImplementation(async (_spec, signal) => {
    started()
    await new Promise<void>((_resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason), { once: true }))
    throw new Error('Expected cancellation')
  })
  const pending = transcribe(f.ctx, f.agent, { ...audio, duration: 4 }, localPcm(), '', speechConfig({}), abort.signal).then(() => null, error => error)
  onTestFinished(async () => { abort.abort(); await pending })
  await Promise.race([reached, pending.then(error => { throw error ?? new Error('Expected pending inference') })])
  abort.abort()
  expect(await pending).toMatchObject({ name: 'AbortError' })
  expect(f.worker.snapshotEvents().filter(event => event.type === 'tool/result')).toMatchObject([{ data: { message: { isError: true } } }])
  expect(f.dispose).toHaveBeenCalledOnce()
})

it('checks learner speech locally even with external configuration and never supplies the expected words', async () => {
  const upload = vi.fn()
  const f = await fixture(() => { upload(); throw new Error('Learner audio must remain local') })
  await localFixture(f.ctx)
  // The fixture decoder emits PCM for both source formats, independently of the input container.
  vi.mocked(f.ctx.subprocess.spawn).mockRestore()
  const pcm = join(f.ctx.studentRecords.root, 'fixture.pcm')
  await writeFile(pcm, localPcm())
  const actual = f.ctx.subprocess.spawn.bind(f.ctx.subprocess)
  vi.spyOn(f.ctx.subprocess, 'spawn').mockImplementation(spec => actual({ ...spec, argv: [process.execPath, '-e', "require('fs').copyFileSync(process.argv[2], process.argv[1])", spec.argv.at(-1)!, pcm] }))
  const text = await readingText(f.ctx, f.agent, { mediaType: 'audio/webm', data: Buffer.from('webm').toString('base64') }, f.config, new AbortController().signal)
  expect(text).toBe('First. Second.')
  expect(upload).not.toHaveBeenCalled()
  expect(JSON.stringify(f.worker.snapshotEvents())).toContain('mode')
  expect(f.dispose).toHaveBeenCalledOnce()
})

it('unwraps ResolvedCredential objects and parses top-level Whisper verbose_json words', async () => {
  const f = await fixture((_form, response) => {
    response.setHeader('content-type', 'application/json')
    response.end(JSON.stringify({
      segments: [{ start: 0, end: 2.5, text: 'Good morning.' }],
      words: [
        { start: 0.1, end: 0.8, word: 'Good' },
        { start: 0.9, end: 2.1, word: 'morning.' },
      ],
    }))
  })
  vi.spyOn(f.ctx.credentials, 'resolve').mockResolvedValueOnce({ value: 'fixture-secret', source: 'env' } as never)
  const rows = await transcribe(f.ctx, f.agent, audio, Buffer.from('audio'), '', f.config, new AbortController().signal)
  expect(rows).toHaveLength(1)
  expect(rows[0]!.words).toEqual([
    { start: 0.1, end: 0.8, text: 'Good' },
    { start: 0.9, end: 2.1, text: 'morning.' },
  ])
})
