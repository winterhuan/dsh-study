import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context, Service } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import sharp from 'sharp'
import { expect, it, onTestFinished, vi } from 'vitest'
import { StudentTextbooks } from '../../src/student/textbooks/service.ts'
import { TextbookStore } from '../../src/student/textbooks/store.ts'
import { nodeStudyFiles } from '../../src/student/files/node.ts'
import { parseTextbookPage } from '../../src/student/textbooks/parser.ts'
import { processTextbook } from '../../src/student/textbooks/processing.ts'

vi.mock('../../src/student/textbooks/parser.ts', () => ({ parseTextbookPage: vi.fn() }))
vi.mock('../../src/student/textbooks/processing.ts', () => ({ processTextbook: vi.fn() }))

it('parses new uploads while a book is generating and keeps book processing serial', async () => {
  const cwd = await mkdtemp(join(tmpdir(), 'student-queue-'))
  const ctx = new Context(), entered = Promise.withResolvers<void>(), release = Promise.withResolvers<void>()
  const parsed = Promise.withResolvers<void>(), secondBook = Promise.withResolvers<void>()
  const model = { provider: 'fixture', model: 'vision' }
  const agent = { id: 'learning', session: { header: { cwd } }, model: { current: () => model } } as Agent
  onTestFinished(async () => { release.resolve(); await ctx.fiber.dispose(); vi.restoreAllMocks(); await rm(cwd, { recursive: true, force: true }) })
  await ctx.plugin(LocalFileSystem, { cwd })
  ctx.provide('credentials', { modifyRecord: async () => {} } as Context['credentials'])
  const files = nodeStudyFiles(cwd)
  files.write = async (path, content, intent, signal) => (await ctx.fs.writeText(await ctx.fs.resolve(path, { cwd, signal }), content, intent, signal)).version
  const store = new TextbookStore(cwd, files)
  for (const id of ['old-book', 'new-book']) await store.command({ action: 'create', id, title: id, subject: 'english', expectedPages: 1 }, model)
  await store.command({ action: 'process', bookId: 'old-book', requestId: 'old-processing', retryUncertain: false }, model)
  // Replace only the owner/filesystem boundary; queue admission and durable states are real.
  const service = new StudentTextbooks(ctx, { host: '', port: 1, certFile: '', keyFile: '', parseTimeoutMs: 10000, pollIntervalMs: 60000 })
  Reflect.set(service, 'store', () => store)
  Reflect.set(service, 'agent', async () => agent)
  const wake = (owner: { workspace: string; sessionId: string }) => Reflect.get(service, 'wake').call(service, owner)
  await service[Service.init]()
  let activeBooks = 0, maxBooks = 0
  vi.mocked(processTextbook).mockImplementation(async (_store, job) => {
    activeBooks++; maxBooks = Math.max(maxBooks, activeBooks)
    if (job.bookId === 'old-book') { entered.resolve(); await release.promise }
    await store.saveProcessing({ ...job, state: 'ready' })
    activeBooks--
    if (job.bookId === 'new-book') secondBook.resolve()
  })
  vi.mocked(parseTextbookPage).mockImplementation(async (_ctx, _store, page) => {
    await store.savePage({ ...page, status: 'review' }, page.revision)
    parsed.resolve()
  })
  const owner = { workspace: cwd, sessionId: agent.id }
  wake(owner)
  await entered.promise
  const image = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#fff' } }).png().toBuffer()
  await service.upload(agent, { bookId: 'new-book', pageId: 'new-page', position: 1, printedPage: '1', requestId: 'new-upload' }, image)
  await parsed.promise
  expect((await store.page('new-book', 'new-page')).status).toBe('review')
  expect(activeBooks).toBe(1)
  await store.command({ action: 'process', bookId: 'new-book', requestId: 'new-processing', retryUncertain: false }, model)
  wake(owner)
  expect(processTextbook).toHaveBeenCalledTimes(1)
  release.resolve()
  await secondBook.promise
  expect(maxBooks).toBe(1)
  expect(parseTextbookPage).toHaveBeenCalledOnce()
})
