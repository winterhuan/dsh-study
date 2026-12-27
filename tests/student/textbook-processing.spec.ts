import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import sharp from 'sharp'
import { expect, it, onTestFinished, vi } from 'vitest'
import { TextbookStore } from '../../src/student/textbooks/store.ts'
import { nodeStudyFiles } from '../../src/student/files/node.ts'
import { processTextbook, type ProcessingDependencies } from '../../src/student/textbooks/processing.ts'
import { createTextbookReviewer, digest, question, REVIEW_MODEL, REVIEW_RESERVE, reviewScores, transcriptionBlocks, type ReviewRequest } from '../../src/student/textbooks/reviewer.ts'
import { readKnowledge } from '../../src/student/knowledge/read.ts'
import { parseAdjudication } from '../../src/student/textbooks/adjudicator.ts'

const model = { provider: 'test', model: 'fixture' }
const signal = new AbortController().signal
const request: ReviewRequest = { model: REVIEW_MODEL, state: 'source', questions: { faithful: question('Faithful') } }

it('resumes a false source rejection through independent evidence without changing Jev scores', async () => {
  const { store, job, deps, cwd, files } = await fixture(), review = deps.review
  deps.review = async input => { const result = await review(input); if ('missing_text' in input.questions) result.scores.missing_text = 0.65; return result }
  const adjudicate = vi.fn(async () => ({ checks: [{ check: 'missing_text', verdict: 'accepted', originalEvidence: 'The top heading says Numbers; the middle contains the addition expression.', transcriptionEvidence: '# Numbers and the addition expression are both retained.', reason: 'All printed content on the original is present in the transcription.' }] }))
  Object.assign(deps, { adjudicate })
  await processTextbook(store, { ...job, automatic: true }, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'ready' })
  expect(deps.repair).not.toHaveBeenCalled()
  const catalog = await readKnowledge(cwd, files, { kind: 'catalog' }, signal)
  expect(catalog.kind === 'catalog' && catalog.books[0]).toMatchObject({ indexState: 'current', index: { review: { minimumScore: 0.65, uncontestedMinimumScore: 0.95, adjudications: [expect.any(String), expect.any(String)] } } })
  expect(adjudicate).toHaveBeenCalledTimes(2)
  if (catalog.kind !== 'catalog') throw new Error('Missing catalog')
  const id = catalog.books[0]!.index!.review.adjudications![0]!
  const path = `.study/textbooks/book/reviews/${id}.independent.json`
  expect((await store.record(path, value => value)).value).toMatchObject({ receipt: { rejectedScores: { missing_text: 0.65 }, result: { checks: [{ verdict: 'accepted' }] } } })
  await rm(join(cwd, path))
  const invalid = await readKnowledge(cwd, files, { kind: 'catalog' }, signal)
  expect(invalid.kind === 'catalog' && invalid.books[0]!.indexState).toBe('invalid')
})

it('reuses completed independent evidence after interruption and invalidates it on a source edit', async () => {
  const { store, job, deps } = await fixture(), review = deps.review, adjudicate = deps.adjudicate
  deps.review = async input => { const result = await review(input); if ('missing_text' in input.questions) result.scores.missing_text = 0.65; return result }
  deps.adjudicate = vi.fn(async (input, sessionId) => ({ checks: (await adjudicate(input, sessionId)).checks.map(check => ({ ...check, verdict: 'accepted' as const })) }))
  deps.generate = vi.fn(async () => { throw new Error('provider unavailable') })
  await processTextbook(store, { ...job, automatic: true }, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'uncertain' })
  await processTextbook(store, (await store.processing('book'))!, deps)
  expect(deps.adjudicate).toHaveBeenCalledTimes(2)
  const page = await store.page('book', 'page-1')
  await store.command({ action: 'edit', bookId: 'book', pageId: page.id, revision: page.revision, markdown: '# Revised source', printedPage: '1', position: 1, confirm: false, useCandidate: false }, model)
  const next = (await store.command({ action: 'process', bookId: 'book', requestId: 'next', retryUncertain: true }, model)).processing!
  await processTextbook(store, { ...next, automatic: true }, deps)
  expect(deps.adjudicate).toHaveBeenCalledTimes(3)
})

it('rejects incomplete, duplicate, unrelated and unsupported independent evidence', () => {
  const item = { check: 'missing_text', verdict: 'accepted', originalEvidence: 'The original heading is visible at the top.', transcriptionEvidence: '# Heading', reason: 'The heading is retained with the same printed characters.' }
  for (const checks of [[], [item, item], [{ ...item, check: 'unknown' }], [{ ...item, originalEvidence: '' }]]) expect(() => parseAdjudication({ checks }, ['missing_text'])).toThrow()
})

it('cannot publish if a source changes while independent review is running', async () => {
  const { store, job, deps } = await fixture(), review = deps.review, adjudicate = deps.adjudicate
  deps.review = async input => { const result = await review(input); if ('missing_text' in input.questions) result.scores.missing_text = 0.65; return result }
  deps.adjudicate = async (input, sessionId) => {
    await store.savePage({ ...input.page, printedPage: 'changed' }, input.page.revision)
    return adjudicate(input, sessionId)
  }
  await processTextbook(store, { ...job, automatic: true }, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'stale' })
  expect(deps.repair).not.toHaveBeenCalled()
  expect(deps.generate).not.toHaveBeenCalled()
})

it('bounds interrupted independent reviews without confirming or repairing unverified content', async () => {
  const { store, job, deps } = await fixture(), review = deps.review
  deps.review = async input => { const result = await review(input); if ('missing_text' in input.questions) result.scores.missing_text = 0.65; return result }
  deps.adjudicate = vi.fn(async () => { throw new Error('provider unavailable') })
  for (let i = 0; i < 4; i++) await processTextbook(store, { ...(await store.processing('book'))!, automatic: true }, deps)
  expect(await store.processing(job.bookId)).toMatchObject({ state: 'uncertain' })
  expect(deps.adjudicate).toHaveBeenCalledTimes(3)
  expect(deps.repair).not.toHaveBeenCalled()
  expect(deps.generate).not.toHaveBeenCalled()
})
async function fixture(markdown?: string) {
  const cwd = await mkdtemp(join(tmpdir(), 'student-processing-')), ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(cwd, { recursive: true, force: true }) })
  await ctx.plugin(LocalFileSystem, { cwd })
  const files = nodeStudyFiles(cwd)
  files.write = async (path, content, intent, signal) => (await ctx.fs.writeText(await ctx.fs.resolve(path, { cwd, signal }), content, intent, signal)).version
  const store = new TextbookStore(cwd, files)
  await store.command({ action: 'create', id: 'book', title: 'Math', subject: 'math', expectedPages: 2 }, model)
  for (let i = 1; i <= 2; i++) {
    const photo = await sharp({ create: { width: 100, height: 100, channels: 3, background: i === 1 ? '#fff' : '#eee' } }).png().toBuffer()
    let page = await store.upload({ bookId: 'book', pageId: `page-${i}`, position: i, printedPage: String(i) }, photo)
    page = (await store.command({ action: 'queue', bookId: 'book', pageId: page.id, revision: page.revision }, model)).page!
    page = await store.savePage({ ...page, status: 'parsing' }, page.revision)
    await store.parsed(page, markdown ?? `# Numbers\n\n${i} + 1`, [], markdown ? [{ left: 0, top: 0, width: 50, height: 50 }] : [])
  }
  const job = (await store.command({ action: 'process', bookId: 'book', requestId: 'job', retryUncertain: false }, model)).processing!
  const deps: ProcessingDependencies = {
    signal, commit: action => action(), repair: vi.fn(async () => {}),
    adjudicate: vi.fn(async input => ({ checks: input.rejected.map(check => ({ check, verdict: 'needs-correction' as const, originalEvidence: 'A printed passage is visible in the middle of the original photo.', transcriptionEvidence: 'The printed passage is absent from this draft.', reason: 'The draft must include the visible printed passage before acceptance.' })) })),
    review: vi.fn(async input => ({ id: digest(JSON.stringify(input)), scores: Object.fromEntries(Object.keys(input.questions).map(key => [key, key === 'unsupported' ? 0.05 : 0.95])) })),
    generate: vi.fn(async () => ({ unit: 'Numbers', title: 'Addition', supplemental: false, concepts: [{ name: 'Addition', definition: 'Combining numbers', example: '1 + 1', foundation: 'Counting', relatedNames: [] }] })),
  }
  return { store, job, deps, cwd, files }
}

it('reviews arbitrary books, merges lesson continuations and publishes without learner mastery files', async () => {
  const { store, job, deps, cwd, files } = await fixture()
  await processTextbook(store, job, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'ready', completedPages: 2, sessionId: expect.stringMatching(/^textbook-knowledge-/u), pagePosition: 2 })
  expect(deps.generate).toHaveBeenLastCalledWith(expect.objectContaining({ page: expect.objectContaining({ position: 2 }) }), (await store.processing('book'))!.sessionId)
  const catalog = await readKnowledge(cwd, files, { kind: 'catalog' }, signal)
  expect(catalog.kind === 'catalog' && catalog.books[0]).toMatchObject({ indexState: 'current', index: { lessons: [{ pageIds: ['page-1', 'page-2'] }] } })
  expect(catalog.kind === 'catalog' && catalog.books[0]?.index?.concepts).toMatchObject([{ name: 'Addition', sources: [{ pageId: 'page-1' }, { pageId: 'page-2' }] }])
  expect((await store.pages('book')).every(page => page.status === 'confirmed')).toBe(true)
  expect((await files.list('.study', signal)).map(entry => entry.name)).toEqual(['textbooks'])
})

it('reuses confirmed sources and navigation but independently resolves a changed definition', async () => {
  const { store, job, deps, cwd, files } = await fixture()
  await processTextbook(store, job, deps)
  const rebuild = (await store.command({ action: 'process', bookId: 'book', requestId: 'recheck', retryUncertain: false }, job.model)).processing!
  const review = deps.review, generate = deps.generate, adjudicate = deps.adjudicate
  const checks: string[] = []
  deps.generate = async (...args) => {
    const candidate = await generate(...args)
    candidate.concepts[0]!.definition = 'Joining two quantities'
    return candidate
  }
  deps.review = async input => {
    checks.push(...Object.keys(input.questions))
    const result = await review(input)
    if ('definition' in input.questions) result.scores.definition = 0.33
    return result
  }
  deps.adjudicate = async (...args) => ({ checks: (await adjudicate(...args)).checks.map(check => ({ ...check, verdict: 'accepted' as const })) })
  await processTextbook(store, rebuild, deps)
  expect(checks).toContain('coverage')
  for (const key of ['title', 'boundary', 'missing_text', 'missing_illustration']) expect(checks).not.toContain(key)
  const catalog = await readKnowledge(cwd, files, { kind: 'catalog' }, signal)
  expect(catalog.kind === 'catalog' && catalog.books[0]).toMatchObject({ indexState: 'current', index: { review: { minimumScore: 0.33, uncontestedMinimumScore: 0.95 } } })
})

it('keeps the reviewed directory when a rebuild drops a skill from unchanged pages', async () => {
  const { store, job, deps } = await fixture()
  await processTextbook(store, job, deps)
  const read = () => store.record('.study/textbooks/book/knowledge.json', value => value)
  const previous = await read()
  const rebuild = (await store.command({ action: 'process', bookId: 'book', requestId: 'rebuild', retryUncertain: false }, job.model)).processing!
  deps.generate = vi.fn(async () => ({ unit: 'Numbers', title: 'Addition', supplemental: false, concepts: [] }))
  await processTextbook(store, rebuild, deps)
  expect(deps.generate).toHaveBeenCalledWith(expect.objectContaining({ reviewedSkills: ['Addition'] }), expect.any(String))
  expect(await store.processing('book')).toMatchObject({ state: 'needs-correction', message: expect.stringContaining('Addition') })
  expect((await read()).value).toEqual(previous.value)
})

it('retains rejected candidates and publishes nothing when concept review fails', async () => {
  const { store, job, deps } = await fixture(), review = deps.review
  deps.review = async input => { const result = await review(input); if ('definition' in input.questions) result.scores.definition = 0.2; return result }
  await processTextbook(store, job, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'needs-correction' })
  expect((await store.record('.study/textbooks/book/knowledge.json', value => value)).value).toBeUndefined()
  expect((await store.record('.study/textbooks/book/processing/job/knowledge-candidate.json', value => value)).value).toBeDefined()
  expect((await store.pages('book')).every(page => page.status === 'review')).toBe(true)
})

it('rejects a blanket acceptance reviewer before generating concepts', async () => {
  const { store, job, deps } = await fixture()
  deps.review = async input => ({ id: digest(JSON.stringify(input)), scores: Object.fromEntries(Object.keys(input.questions).map(key => [key, 1])) })
  await processTextbook(store, job, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'needs-correction' })
  expect(deps.generate).not.toHaveBeenCalled()
})

it('reviews marked uncertainties instead of stopping before looking at the original', async () => {
  const { store, job, deps } = await fixture()
  const page = await store.page('book', 'page-1')
  await store.savePage({ ...page, content: { ...page.content!, issues: ['Decorative handwriting is unreadable and marked in the draft.'] } }, page.revision)
  await processTextbook(store, job, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'ready' })
  expect(deps.review).toHaveBeenCalledWith(expect.objectContaining({ state: expect.objectContaining({ issues: ['Decorative handwriting is unreadable and marked in the draft.'] }) }))
})

it('regenerates a rejected knowledge candidate with feedback before publication', async () => {
  const { store, job, deps } = await fixture(), review = deps.review
  let rejected = false
  deps.review = async input => {
    const result = await review(input)
    if ('definition' in input.questions && !rejected) { rejected = true; result.scores.definition = 0.1 }
    return result
  }
  await processTextbook(store, { ...job, automatic: true }, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'queued' })
  await processTextbook(store, (await store.processing('book'))!, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'ready' })
  expect(deps.generate).toHaveBeenCalledWith(expect.objectContaining({ feedback: expect.stringContaining('definition') }), expect.any(String))
})

it('repairs empty teaching chapters and stops after three rejected candidates', async () => {
  const { store, job, deps } = await fixture()
  deps.generate = vi.fn(async () => ({ unit: 'Numbers', title: 'Addition', supplemental: false, concepts: [] }))
  await processTextbook(store, { ...job, automatic: true }, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'queued' })
  await processTextbook(store, (await store.processing('book'))!, deps)
  await processTextbook(store, (await store.processing('book'))!, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'needs-correction', message: expect.stringContaining('目录修正仍未通过') })
  expect(deps.generate).toHaveBeenCalledTimes(4)
  expect(deps.generate).toHaveBeenLastCalledWith(expect.objectContaining({ feedback: expect.stringContaining('知识点候选') }), expect.any(String))
  expect((await store.record('.study/textbooks/book/knowledge.json', value => value)).value).toBeUndefined()
})

it('rejects an invalid review proxy before reserving any budget', async () => {
  const { store } = await fixture()
  const review = createTextbookReviewer(store, { budget: 1, job: 'job', retryUncertain: false, apiKey: 'fixture', signal, proxyUrl: 'http://proxy/path' })
  await expect(review(request)).rejects.toMatchObject({ state: 'failed', message: expect.stringContaining('jevProxyUrl') })
  expect((await store.record('.study/textbooks/.review/ledger.json', value => value)).value).toBeUndefined()
})

it('retains HTTP status for network diagnosis without exposing the response body', async () => {
  const { store } = await fixture()
  const transport = vi.fn<typeof fetch>(async () => new Response('private response', { status: 451 }))
  const review = createTextbookReviewer(store, { budget: 1, job: 'job', retryUncertain: false, apiKey: 'fixture', signal, fetch: transport })
  await expect(review(request)).rejects.toMatchObject({ state: 'uncertain', message: expect.stringContaining('HTTP 451') })
  expect(transport).toHaveBeenCalledOnce()
  expect(transport).toHaveBeenCalledWith('https://api.typesafe.ai/v1/systemone', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer fixture' }) }))
})

it('rejects source edits during generation and cannot overwrite a replacement job', async () => {
  const { store, job, deps } = await fixture(), generate = deps.generate
  deps.generate = async (input, sessionId) => {
    const page = await store.page('book', 'page-1')
    await store.savePage({ ...page, printedPage: 'changed' }, page.revision)
    return generate(input, sessionId)
  }
  await processTextbook(store, job, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'stale' })
  const successor = (await store.command({ action: 'process', bookId: 'book', requestId: 'successor', retryUncertain: false }, model)).processing!
  await expect(store.saveProcessing({ ...job, state: 'ready' })).rejects.toMatchObject({ code: 'conflict' })
  expect(await store.processing('book')).toEqual(successor)
})

it('resumes completed generation checkpoints but never silently repeats interrupted generation', async () => {
  const { store, job, deps } = await fixture()
  await store.saveRecord('.study/textbooks/book/processing/job/page-1.json', { state: 'done', candidate: await deps.generate({ textbook: '', page: { id: '', position: 1, text: '' } }, 'fixture-session') }, undefined)
  await store.saveRecord('.study/textbooks/book/processing/job/page-2.json', { state: 'pending' }, undefined)
  vi.mocked(deps.generate).mockClear()
  await processTextbook(store, job, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'uncertain' })
  expect(deps.generate).not.toHaveBeenCalled()
})

it('requires every answer and rejects malformed confidence and usage', () => {
  const response = { model: REVIEW_MODEL, usage: { input_tokens: 10 }, answers: { faithful: { type: 'noul', noul: 0.9 } } }
  expect(reviewScores(request, response).values).toEqual({ faithful: 0.9 })
  expect(() => reviewScores(request, { ...response, answers: {} })).toThrow()
  expect(() => reviewScores(request, { ...response, answers: { faithful: { type: 'noul', noul: 2 } } })).toThrow()
  expect(() => reviewScores(request, { ...response, usage: { input_tokens: -1 } })).toThrow()
})

it('normalizes missing-content probabilities without accepting absent answers', () => {
  const input: ReviewRequest = { ...request, questions: { faithful: question('Faithful'), missing_text: question('Missing text?'), missing_illustration: question('Missing illustration?') } }
  const response = { model: REVIEW_MODEL, usage: { input_tokens: 10 }, answers: { faithful: { type: 'noul', noul: 0.9 }, missing_text: { type: 'noul', noul: 0.1 }, missing_illustration: { type: 'noul', noul: 0.8 } } }
  expect(reviewScores(input, response).values).toEqual({ faithful: 0.9, missing_text: 0.9, missing_illustration: expect.closeTo(0.2) })
  expect(() => reviewScores(input, { ...response, answers: { faithful: response.answers.faithful } })).toThrow('Missing review answer')
})

it.each(['missing_text', 'missing_illustration'])('routes %s findings to source correction with explicit polarity', async key => {
  const { store, job, deps } = await fixture()
  deps.review = createTextbookReviewer(store, { budget: 1, job: job.id, retryUncertain: false, signal, apiKey: 'fixture', fetch: async (_url, options) => {
    const input = JSON.parse(String(options!.body)) as ReviewRequest
    return Response.json({ model: REVIEW_MODEL, usage: { input_tokens: 10 }, answers: Object.fromEntries(Object.keys(input.questions).map(name => [name, { type: 'noul', noul: name === key ? 0.9 : name === 'unsupported' || name.startsWith('missing_') ? 0.05 : 0.95 }])) })
  } })
  await processTextbook(store, { ...job, automatic: true }, deps)
  expect(deps.repair).toHaveBeenCalledWith(expect.anything(), expect.stringContaining(`"check":"${key}"`))
  expect(deps.repair).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('"expected":false'))
  expect(deps.generate).not.toHaveBeenCalled()
  expect((await store.record('.study/textbooks/book/knowledge.json', value => value)).value).toBeUndefined()
})

it('keeps a large review ledger readable within the record limit without dropping reservations', async () => {
  const { store } = await fixture(), path = '.study/textbooks/.review/ledger.json'
  const response = { model: REVIEW_MODEL, usage: { input_tokens: 100 }, answers: { faithful: { type: 'noul', noul: 0.95 } } }
  const requests = Object.fromEntries(Array.from({ length: 6000 }, (_, i) => [digest(String(i)), i === 0 ? { job: 'previous', state: 'pending' } : { job: 'previous', state: 'done', response }]))
  const ledger = { spent: 1.44, requests }
  expect(Buffer.byteLength(JSON.stringify(ledger, null, 2))).toBeGreaterThan(2 * 1024 * 1024)
  expect(Buffer.byteLength(JSON.stringify(ledger))).toBeLessThan(1_500_000)
  await store.saveRecord(path, ledger, undefined)
  expect((await store.record(path, value => value)).value).toEqual(ledger)
})

it('caches completed reviews and refuses calls beyond the cumulative budget', async () => {
  const { store } = await fixture()
  const transport = vi.fn<typeof fetch>(async () => Response.json({ model: REVIEW_MODEL, usage: { input_tokens: 100 }, answers: { faithful: { type: 'noul', noul: 0.95 } } }))
  const review = createTextbookReviewer(store, { budget: REVIEW_RESERVE, job: 'job', retryUncertain: false, apiKey: 'fixture', signal, fetch: transport })
  const first = await review(request)
  expect(await review(request)).toEqual(first)
  await expect(review({ ...request, state: 'different' })).rejects.toMatchObject({ state: 'budget' })
  expect(transport).toHaveBeenCalledTimes(1)
})

it('reserves ambiguous charges across restarts and requires an explicit new retry', async () => {
  const { store } = await fixture()
  const transport = vi.fn<typeof fetch>().mockRejectedValueOnce(new Error('lost response')).mockResolvedValue(Response.json({ model: REVIEW_MODEL, usage: { input_tokens: 100 }, answers: { faithful: { type: 'noul', noul: 0.95 } } }))
  const options = { budget: 1, job: 'job', retryUncertain: false, apiKey: 'fixture', signal, fetch: transport }
  await expect(createTextbookReviewer(store, options)(request)).rejects.toMatchObject({ state: 'uncertain' })
  await expect(createTextbookReviewer(store, { ...options, job: 'restart' })(request)).rejects.toMatchObject({ state: 'uncertain' })
  expect(transport).toHaveBeenCalledTimes(1)
  await createTextbookReviewer(store, { ...options, job: 'explicit-retry', retryUncertain: true })(request)
  const ledger = await store.record('.study/textbooks/.review/ledger.json', value => value as { spent: number })
  expect(ledger.value!.spent).toBeGreaterThan(REVIEW_RESERVE)
  expect(transport).toHaveBeenCalledTimes(2)
})

it('concurrent reviewers cannot dispatch twice for the same reservation', async () => {
  const { store } = await fixture()
  let release!: () => void
  const barrier = new Promise<void>(resolve => { release = resolve })
  const read = store.record.bind(store)
  let arrived = 0
  vi.spyOn(store, 'record').mockImplementation(async (path, parse) => { const value = await read(path, parse); if (path.endsWith('ledger.json') && ++arrived <= 2) { if (arrived === 2) release(); await barrier } return value })
  const transport = vi.fn<typeof fetch>(async () => Response.json({ model: REVIEW_MODEL, usage: { input_tokens: 100 }, answers: { faithful: { type: 'noul', noul: 0.95 } } }))
  const options = { budget: 1, retryUncertain: false, apiKey: 'fixture', signal, fetch: transport }
  const outcomes = await Promise.allSettled(['one', 'two'].map(job => createTextbookReviewer(store, { ...options, job })(request)))
  expect(outcomes.filter(value => value.status === 'fulfilled')).toHaveLength(1)
  expect(transport).toHaveBeenCalledTimes(1)
})

it('queues an automatic source correction and resumes to a confirmed book', async () => {
  const { store, job, deps } = await fixture(), review = deps.review
  const old = await store.page('book', 'page-1'), original = await store.bytes(old.content!.path)
  deps.review = async input => { const result = await review(input); if ('missing_text' in input.questions && !(await store.page('book', 'page-1')).job?.correction) result.scores.missing_text = 0.1; return result }
  deps.repair = vi.fn(async (page, feedback) => {
    const queued = (await store.command({ action: 'queue', bookId: page.bookId, pageId: page.id, revision: page.revision }, model)).page!
    await store.savePage({ ...queued, job: { ...queued.job!, correction: { attempt: 1, feedback } } }, queued.revision)
  })
  await processTextbook(store, { ...job, automatic: true }, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'queued', attempts: 0 })
  let page = await store.page('book', 'page-1')
  page = await store.savePage({ ...page, status: 'parsing' }, page.revision)
  await store.parsed(page, '# Corrected numbers\n\n1 + 1', [], [])
  await processTextbook(store, (await store.processing('book'))!, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'ready' })
  expect((await store.book('book')).confirmedAt).toBeDefined()
  expect(await store.bytes(`.study/textbooks/book/pages/page-1/content/revision-${page.revision}.md`)).toEqual(original)
  expect((await store.page('book', 'page-1')).candidate).toBeUndefined()
})

it('keeps manual corrections without publishing rejected content', async () => {
  const { store, job, deps } = await fixture(), review = deps.review
  const page = await store.page('book', 'page-1')
  await store.command({ action: 'edit', bookId: page.bookId, pageId: page.id, revision: page.revision, markdown: '# Human text', position: 1, printedPage: '1', confirm: true, useCandidate: false }, model)
  deps.review = async input => { const result = await review(input); if ('missing_text' in input.questions) result.scores.missing_text = 0.1; return result }
  await processTextbook(store, { ...job, automatic: true }, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'needs-correction', message: expect.stringContaining('第 1 张') })
  expect(deps.repair).not.toHaveBeenCalled()
  expect((await store.bytes(page.content!.path)).toString()).toBe('# Human text')
  expect((await store.record('.study/textbooks/book/knowledge.json', value => value)).value).toBeUndefined()
})

it('stops after two source corrections and preserves the rejected draft', async () => {
  const { store, job, deps } = await fixture(), review = deps.review
  const page = await store.page('book', 'page-1')
  await store.savePage({ ...page, job: { ...page.job!, correction: { attempt: 2, feedback: 'previous review' } } }, page.revision)
  deps.review = async input => { const result = await review(input); if ('missing_text' in input.questions) result.scores.missing_text = 0.1; return result }
  await processTextbook(store, { ...job, automatic: true }, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'needs-correction', message: expect.stringContaining('第 1 张') })
  expect(deps.repair).not.toHaveBeenCalled()
  expect((await store.record('.study/textbooks/book/knowledge.json', value => value)).value).toBeUndefined()
})

it('automatically resumes pending generation while retaining completed checkpoints', async () => {
  const { store, job, deps } = await fixture()
  const candidate = await deps.generate({ textbook: '', page: { id: '', position: 1, text: '' } }, 'fixture-session')
  await store.saveRecord('.study/textbooks/book/processing/job/page-1.json', { state: 'done', candidate, attempts: 1 }, undefined)
  await store.saveRecord('.study/textbooks/book/processing/job/page-2.json', { state: 'pending', attempts: 1 }, undefined)
  vi.mocked(deps.generate).mockClear()
  await processTextbook(store, { ...job, automatic: true }, deps)
  expect(await store.processing('book')).toMatchObject({ state: 'ready' })
  expect(deps.generate).toHaveBeenCalledTimes(1)
  expect(deps.generate).toHaveBeenCalledWith(expect.objectContaining({ page: expect.objectContaining({ id: 'page-2' }) }), expect.any(String))
})


it('reviews source text separately from image paths and unreadable annotations without dropping adjacent text', async () => {
  const markdown = `# Numbers\n\nBefore ![Flower [待核对]](asset:1) after.\n\n![Flower](asset:1)\n\n| ![Flower](asset:1) | |\n\n---\n\n***\n\n[待核对]\n\n$1 + 1$\n\n${'Long source text. '.repeat(60)}`
  const { store, job, deps } = await fixture(markdown)
  const page = await store.page('book', 'page-1'), original = await store.bytes(page.content!.path)
  await processTextbook(store, job, deps)
  const requests = vi.mocked(deps.review).mock.calls.map(([input]) => input)
  const request = requests.find(input => 'text_0' in input.questions)!
  const completeness = requests.find(input => 'missing_text' in input.questions)!
  const blocks = Object.entries(request.questions).filter(([key]) => key.startsWith('text_')).map(([, value]) => value.instructions)
  expect(JSON.stringify(blocks)).not.toMatch(/assets|Flower|待核对|---|\*\*\*/u)
  expect(blocks).toContainEqual(expect.objectContaining({ block: expect.stringMatching(/^Before +image-[a-f0-9]{64} +after\.$/u) }))
  const images = JSON.stringify(blocks).match(/image-[a-f0-9]{64}/gu)!
  expect(images).toHaveLength(1)
  expect(request.assets![images[0]!]).toMatchObject({ type: 'image' })
  expect(JSON.stringify(blocks)).toContain('$1 + 1$')
  expect(JSON.stringify(blocks)).toContain('Long source text.')
  expect(request).toMatchObject({ state: { transcription: original.toString() }, questions: { uncertainty: expect.anything() } })
  expect(request.state).not.toHaveProperty('illustrations')
  expect(request.questions).not.toHaveProperty('missing_text')
  expect(completeness).toMatchObject({ state: { transcription: original.toString(), illustrations: [expect.anything()] } })
  expect(completeness.state).not.toHaveProperty('issues')
  expect(Object.keys(completeness.questions)).toEqual(['missing_text', 'missing_illustration'])
  for (const input of [request, completeness]) for (const id of Object.keys(input.assets!)) expect(JSON.stringify({ state: input.state, questions: input.questions })).toContain(id)
  expect(await store.bytes(page.content!.path)).toEqual(original)
})

it('gives automatic corrections the rejected block and review criterion', async () => {
  const { store, job, deps } = await fixture(), review = deps.review
  deps.review = async input => { const result = await review(input); if ('text_0' in input.questions) result.scores.text_0 = 0.1; return result }
  await processTextbook(store, { ...job, automatic: true }, deps)
  expect(deps.repair).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('Numbers'))
  expect(deps.repair).toHaveBeenCalledWith(expect.anything(), expect.stringContaining('0.1'))
})


it('keeps table rows and long prose words intact during literal review', () => {
  const rows = Array.from({ length: 12 }, (_, i) => `| Unit ${i} | A complete lesson name with its page reference (p. ${i + 1}) |`)
  expect(transcriptionBlocks(['| Unit | Lesson |', '| :--- | ---: |', ...rows].join('\n'))).toEqual(['| Unit | Lesson |', ...rows])
  const prose = 'textbook '.repeat(150), blocks = transcriptionBlocks(prose)
  expect(blocks.join('')).toBe(prose)
  expect(blocks.every(block => block.length <= 600 && /textbook $/u.test(block))).toBe(true)
})

it('excludes empty table and quote markup left after removing images', () => {
  expect(transcriptionBlocks('|  |  |\n| --- | --- |\n| ![red](asset:1) | ![blue](asset:2) |\n> ![diagram](asset:3)\n>\n| black | white |\n\\>')).toEqual(['| black | white |', '\\>'])
})
