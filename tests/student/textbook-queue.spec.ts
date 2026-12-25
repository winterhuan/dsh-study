import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { DatabaseSync } from 'node:sqlite'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { ReasoningEffortId } from '@deepseek-ai/dsh-llm/types'
import { join } from 'node:path'
import { Context, Service } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import sharp from 'sharp'
import { expect, it, onTestFinished, vi } from 'vitest'
import { StudentTextbooks, textbookConfig, type TextbookConfig } from '../../src/student/textbooks/service.ts'
import { TextbookStore } from '../../src/student/textbooks/store.ts'
import { nodeStudyFiles } from '../../src/student/files/node.ts'
import { parseTextbookPage } from '../../src/student/textbooks/parser.ts'
import { processTextbook } from '../../src/student/textbooks/processing.ts'
import { question, REVIEW_MODEL } from '../../src/student/textbooks/reviewer.ts'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { organizeTextbook } from '../../src/student/textbooks/organizer.ts'

vi.mock('../../src/student/textbooks/parser.ts', () => ({ parseTextbookPage: vi.fn() }))
vi.mock('../../src/student/textbooks/organizer.ts', () => ({ organizeTextbook: vi.fn() }))
vi.mock('../../src/student/textbooks/processing.ts', async importOriginal => ({ ...await importOriginal<typeof import('../../src/student/textbooks/processing.ts')>(), processTextbook: vi.fn() }))

it('parses new uploads while a book is generating and keeps book processing serial', async () => {
  vi.stubEnv('TYPESAFE_API_KEY', '')
  onTestFinished(() => vi.unstubAllEnvs())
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
  const service = new StudentTextbooks(ctx, { host: '', port: 1, certFile: '', keyFile: '', parseTimeoutMs: 10000, pollIntervalMs: 60000, reviewBudgetUsd: 1, jevApiKey: { get: () => 'configured-key' } })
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
  await service.command(agent, { action: 'process', bookId: 'new-book', requestId: 'new-processing', retryUncertain: false })
  wake(owner)
  expect(processTextbook).toHaveBeenCalledTimes(1)
  release.resolve()
  await secondBook.promise
  expect(maxBooks).toBe(1)
  expect(parseTextbookPage).toHaveBeenCalledOnce()
})

async function retryFixture() {
  const cwd = await mkdtemp(join(tmpdir(), 'student-retry-')), ctx = new Context()
  const model = { provider: 'fixture', model: 'vision' }
  const current = vi.fn<Agent['model']['current']>(() => model)
  const agent = { id: 'learning', session: { header: { cwd } }, model: { current } } as Agent
  onTestFinished(async () => { await ctx.fiber.dispose(); vi.restoreAllMocks(); await rm(cwd, { recursive: true, force: true }) })
  await ctx.plugin(LocalFileSystem, { cwd })
  const files = nodeStudyFiles(cwd)
  files.write = async (path, content, intent, signal) => (await ctx.fs.writeText(await ctx.fs.resolve(path, { cwd, signal }), content, intent, signal)).version
  const records = new StudentRecordStore(join(cwd, 'records.sqlite'), cwd)
  onTestFinished(() => records.close())
  const store = new TextbookStore(cwd, records.files(files))
  vi.mocked(organizeTextbook).mockReset().mockImplementation(async (_ctx, _store, _route, input) => ({ pages: input.pages.filter(page => !page.excluded).map(page => ({ id: page.id, printedPage: page.printedPage, action: 'keep', replacementId: null, reason: '完整教材页，保留现有顺序' })), issues: [] }))
  await store.command({ action: 'create', id: 'book', title: 'English', subject: 'english', expectedPages: 1 }, model)
  const image = await sharp({ create: { width: 20, height: 20, channels: 3, background: '#fff' } }).png().toBuffer()
  await store.upload({ bookId: 'book', pageId: 'page', position: 1, printedPage: '', requestId: 'upload' }, image, model)
  vi.mocked(parseTextbookPage).mockReset()
  const create = (method = 'drain', config: Partial<TextbookConfig> = {}) => {
    const serviceCtx = new Context()
    onTestFinished(() => serviceCtx.fiber.dispose())
    const service = new StudentTextbooks(serviceCtx, { host: '', port: 1, certFile: '', keyFile: '', parseTimeoutMs: 10000, pollIntervalMs: 60000, autoProcess: true, reviewBudgetUsd: 1, ...config })
    Reflect.set(service, 'store', () => store)
    Reflect.set(service, 'agent', async () => agent)
    return () => Reflect.get(service, method).call(service, { workspace: cwd, sessionId: agent.id }) as Promise<void>
  }
  return { store, create, current, records }
}

it('waits for a main model and resumes page and book jobs with the current selection', async () => {
  const { store, create, current, records } = await retryFixture()
  const queued = await store.page('book', 'page')
  await store.command({ action: 'process', bookId: 'book', requestId: 'index', retryUncertain: false }, queued.job!.model)
  current.mockReturnValue(undefined)
  await create()()
  expect(parseTextbookPage).not.toHaveBeenCalled()
  expect(await store.page('book', 'page')).toEqual(queued)

  const parseModel = { provider: 'current', model: 'first' }
  current.mockReturnValue({ ...parseModel, reasoningEffort: brandString<ReasoningEffortId>('high') })
  vi.mocked(parseTextbookPage).mockImplementation(async (_ctx, _store, page) => { await store.parsed(page, '# English', [], []) })
  await create()()
  expect(vi.mocked(parseTextbookPage).mock.calls[0]![2].job!.model).toEqual(parseModel)

  const bookModel = { provider: 'next', model: 'second' }
  current.mockReturnValue(bookModel)
  vi.mocked(processTextbook).mockReset().mockImplementation(async (_store, job) => { await store.saveProcessing({ ...job, state: 'ready' }) })
  await create('processBooks', { jevApiKey: { get: () => 'fixture' } })()
  expect(vi.mocked(organizeTextbook).mock.calls[0]![2]).toEqual(bookModel)
  expect(vi.mocked(processTextbook).mock.calls[0]![1].model).toEqual(bookModel)
  const db = new DatabaseSync(records.path, { readOnly: true })
  try {
    expect(db.prepare('SELECT kind, model_json FROM textbook_jobs ORDER BY kind').all()).toEqual([
      { kind: 'index', model_json: JSON.stringify(bookModel) },
      { kind: 'parse', model_json: JSON.stringify(parseModel) },
    ])
  } finally { db.close() }
})

it('provides a secret Jev key field and rejects invalid review base URLs', () => {
  const defaults = textbookConfig({})
  expect(defaults.jevBaseUrl?.get()).toBe('https://api.typesafe.ai')
  expect(defaults.jevApiKey?.get()).toBe('')
  expect(textbookConfig.dict!.jevBaseUrl!.meta.volatile).toBe(true)
  expect(textbookConfig.dict!.jevApiKey!.meta.volatile).toBe(true)
  expect(textbookConfig.dict!.jevApiKey!.meta.role).toBe('secret')
  for (const jevBaseUrl of ['file:///tmp/review', 'https://user:secret@example.test', 'https://example.test?token=secret']) {
    expect(() => textbookConfig({ jevBaseUrl })).toThrow()
  }
})

it.each(['', 'environment-key'])('uses configured Jev connection when the environment key is %j', async environmentKey => {
  const { store, create } = await retryFixture()
  vi.stubEnv('TYPESAFE_API_KEY', environmentKey)
  onTestFinished(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals() })
  const transport = vi.fn<typeof fetch>(async () => new Response(JSON.stringify({ model: REVIEW_MODEL, usage: { input_tokens: 1 }, answers: { faithful: { type: 'noul', noul: 0.95 } } })))
  vi.stubGlobal('fetch', transport)
  const page = await store.page('book', 'page')
  await store.parsed(await store.savePage({ ...page, status: 'parsing' }, page.revision), '# English', [], [])
  vi.mocked(processTextbook).mockReset().mockImplementation(async (_store, job, deps) => {
    await deps.review({ model: REVIEW_MODEL, state: 'source', questions: { faithful: question('Faithful') } })
    await store.saveProcessing({ ...job, state: 'ready' })
  })
  await create('processBooks', { jevBaseUrl: { get: () => 'http://127.0.0.1:9999/review/' }, jevApiKey: { get: () => ' configured-key ' } })()
  expect(transport).toHaveBeenCalledWith('http://127.0.0.1:9999/review/v1/systemone', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer configured-key' }) }))
  expect(await store.processing('book')).toMatchObject({ state: 'ready' })
})

it('persists retry backoff and resumes after a service restart without duplicating a successful page', async () => {
  const { store, create } = await retryFixture()
  const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
  vi.mocked(parseTextbookPage).mockRejectedValueOnce(new Error('provider overloaded')).mockImplementation(async (_ctx, _store, page) => { await store.parsed(page, '# Recovered', [], []) })
  await create()()
  let page = await store.page('book', 'page')
  expect(page).toMatchObject({ status: 'queued', job: { attempts: 1, retryAt: 1_800_000_030_000 } })
  const restarted = create()
  await restarted()
  expect(parseTextbookPage).toHaveBeenCalledTimes(1)
  now.mockReturnValue(page.job!.retryAt!)
  await restarted()
  page = await store.page('book', 'page')
  expect(page).toMatchObject({ status: 'review', job: { attempts: 2 } })
  await restarted()
  expect(parseTextbookPage).toHaveBeenCalledTimes(2)
})

it('resumes automatically when credentials become available and bounds processing retries across restarts', async () => {
  const { store, create } = await retryFixture()
  vi.stubEnv('TYPESAFE_API_KEY', '')
  onTestFinished(() => vi.unstubAllEnvs())
  const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
  let page = await store.page('book', 'page')
  page = await store.savePage({ ...page, status: 'parsing' }, page.revision)
  await store.parsed(page, '# English', [], [])
  vi.mocked(processTextbook).mockReset().mockImplementation(async (_store, job) => { await store.saveProcessing({ ...job, state: 'uncertain' }) })
  await create('processBooks')()
  expect(await store.processing('book')).toMatchObject({ state: 'budget', attempts: 0 })
  expect(processTextbook).not.toHaveBeenCalled()
  vi.stubEnv('TYPESAFE_API_KEY', 'fixture')
  for (let attempt = 1; attempt <= 3; attempt++) {
    await create('processBooks')()
    const job = (await store.processing('book'))!
    expect(job.attempts).toBe(attempt)
    if (attempt < 3) {
      expect(job.state).toBe('queued')
      await create('processBooks')()
      expect(processTextbook).toHaveBeenCalledTimes(attempt)
      now.mockReturnValue(job.retryAt!)
    } else expect(job.state).toBe('uncertain')
  }
  await create('processBooks')()
  expect(processTextbook).toHaveBeenCalledTimes(3)
})

it('stops after three attempts and automatically recovers legacy failures only once', async () => {
  const { store, create } = await retryFixture()
  const page = await store.page('book', 'page')
  await store.savePage({ ...page, status: 'failed' }, page.revision)
  const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
  vi.mocked(parseTextbookPage).mockRejectedValue(new Error('provider unavailable'))
  await create()()
  const retry = await store.page('book', 'page')
  expect(retry).toMatchObject({ status: 'queued', job: { attempts: 2 } })
  now.mockReturnValue(retry.job!.retryAt!)
  await create()()
  expect(await store.page('book', 'page')).toMatchObject({ status: 'failed', job: { attempts: 3 } })
  await create()()
  expect(parseTextbookPage).toHaveBeenCalledTimes(2)
})

it('organizes without a total count, reuses its selection and still waits for completeness before review', async () => {
  const { store, create } = await retryFixture()
  await store.command({ action: 'configure', bookId: 'book', revision: 1, title: 'English', expectedPages: null }, { provider: 'fixture', model: 'vision' })
  const page = await store.page('book', 'page')
  await store.parsed(await store.savePage({ ...page, status: 'parsing' }, page.revision), '# English', [], [])
  vi.mocked(processTextbook).mockReset()
  await create('processBooks')()
  expect((await store.book('book')).organization?.state).toBe('ready')
  expect(organizeTextbook).toHaveBeenCalledOnce()
  expect(processTextbook).not.toHaveBeenCalled()
  await create('processBooks')()
  expect(organizeTextbook).toHaveBeenCalledOnce()
})

it('persists bounded organizer failures and never changes pages on an unsuccessful attempt', async () => {
  const { store, create } = await retryFixture()
  const page = await store.page('book', 'page')
  await store.parsed(await store.savePage({ ...page, status: 'parsing' }, page.revision), '# English', [], [])
  const original = await store.pages('book'), now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000)
  vi.mocked(organizeTextbook).mockRejectedValue(new Error('temporary failure'))
  for (let attempt = 1; attempt <= 3; attempt++) {
    await create('processBooks')()
    const book = await store.book('book')
    expect(book.organization).toMatchObject({ state: 'failed', attempts: attempt })
    expect(await store.pages('book')).toEqual(original)
    await create('processBooks')()
    expect(organizeTextbook).toHaveBeenCalledTimes(attempt)
    now.mockReturnValue(book.organization!.retryAt!)
  }
  await create('processBooks')()
  expect(organizeTextbook).toHaveBeenCalledTimes(3)
})
