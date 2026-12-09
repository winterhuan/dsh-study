import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import SessionStore, { SessionId } from '@deepseek-ai/dsh-session'
import { createServer, type ServerResponse } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished, vi } from 'vitest'
import { transcribe } from '../../src/student/knowledge/transcribe.ts'
import type { LessonAudio } from '../../src/student/knowledge/audio-schema.ts'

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
  await ctx.plugin(SessionStore)
  const session = ctx.sessions.create(SessionId('speech-owner'), { meta: { cwd: root } })
  const worker = ctx.sessions.create(SessionId('speech-worker'), { meta: { cwd: root } })
  const dispose = vi.fn(async () => {})
  ctx.provide('studentRecords', { root } as Context['studentRecords'])
  ctx.provide('credentials', { resolve: async () => 'fixture-secret' } as Context['credentials'])
  ctx.provide('sessionTitle', { rename: vi.fn() } as Context['sessionTitle'])
  ctx.provide('attachments', { saveFile: vi.fn(async () => ({ id: 'fixture' })), admitPromptContent: async () => [{ type: 'text', text: 'Source audio retained by fixture' }] } as Context['attachments'])
  ctx.provide('agents', { create: vi.fn(async () => ({ agent: { session: worker }, dispose })) } as Context['agents'])
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', () => { server.off('error', reject); resolve() }) })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Expected loopback listener')
  return { ctx, agent: { session } as Agent, worker, dispose, config: { baseUrl: 'http://127.0.0.1:' + address.port, apiKeyRef: 'SPEECH_KEY', model: 'fixture' } }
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
