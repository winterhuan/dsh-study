import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { SessionId } from '@deepseek-ai/dsh-session'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { assistMock, resolveRouteMock } = vi.hoisted(() => ({
  assistMock: vi.fn(),
  resolveRouteMock: vi.fn(),
}))

vi.mock('../../src/student/tutoring/assist.ts', () => ({ assist: assistMock }))
vi.mock('../../src/student/fast-model/service.ts', () => ({ resolveFastOrMainModel: resolveRouteMock }))

import { PracticeVariantPrefetcher } from '../../src/student/practice/prefetch.ts'
import type { Mistake } from '../../src/student/mistakes/schema.ts'

const modelOutput = {
  prompt: '27 + 8 = ?',
  checkKind: 'math-expr',
  acceptedAnswers: ['35'],
  displayAnswer: '35',
  hints: ['先算个位'],
}

function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>(done => { resolve = done })
  return { promise, resolve }
}

function mistake(id: string): Pick<Mistake, 'id' | 'number' | 'stem' | 'reference' | 'errorTags' | 'note'> {
  return {
    id,
    number: '1',
    stem: '19 + 8 = ?',
    reference: '27',
    errorTags: [],
    note: '',
  }
}

const context = new Context()
const agent = { id: SessionId('practice-prefetch-test') } as Agent

function generate(
  prefetcher: PracticeVariantPrefetcher,
  options: { workspace?: string; mistakeId?: string; revision?: number } = {},
  signal = new AbortController().signal,
) {
  const mistakeId = options.mistakeId ?? 'mistake-1'
  return prefetcher.getOrGenerate(context, agent, {
    workspace: options.workspace ?? 'workspace-1',
    mistake: mistake(mistakeId),
    revision: options.revision ?? 3,
    subject: 'math',
    timeoutMs: 1_000,
  }, signal)
}

beforeEach(() => {
  assistMock.mockReset()
  resolveRouteMock.mockReset().mockReturnValue({ provider: 'fast', model: 'small' })
})

afterEach(() => vi.restoreAllMocks())

describe('PracticeVariantPrefetcher lifecycle', () => {
  it('rejects an aborted caller before returning a cache hit', async () => {
    assistMock.mockResolvedValue(modelOutput)
    const prefetcher = new PracticeVariantPrefetcher()
    const generated = await generate(prefetcher)
    const variant = generated.variant!
    const controller = new AbortController()
    controller.abort()

    await expect(generate(prefetcher, {}, controller.signal)).rejects.toMatchObject({ name: 'AbortError' })
    expect(prefetcher.cached('workspace-1', 'mistake-1', 3, variant.id)).toBe(variant)
    expect(assistMock).toHaveBeenCalledTimes(1)
  })

  it('keeps one caller cancellation from aborting another caller sharing generation', async () => {
    const model = deferred<typeof modelOutput>()
    assistMock.mockReturnValue(model.promise)
    const prefetcher = new PracticeVariantPrefetcher()
    const firstController = new AbortController()
    const secondController = new AbortController()
    const first = generate(prefetcher, {}, firstController.signal)
    const second = generate(prefetcher, {}, secondController.signal)

    expect(assistMock).toHaveBeenCalledTimes(1)
    firstController.abort()
    await expect(first).rejects.toMatchObject({ name: 'AbortError' })
    expect(assistMock.mock.calls[0]![3].aborted).toBe(false)

    model.resolve(modelOutput)
    const result = await second
    expect(result.variant).toMatchObject({ sourceMistakeId: 'mistake-1', sourceRevision: 3 })
    expect(prefetcher.cached('workspace-1', 'mistake-1', 3, result.variant!.id)).toBe(result.variant)
  })

  it('does not let cleared work cache or remove a newer in-flight task', async () => {
    const stale = deferred<typeof modelOutput>()
    const current = deferred<typeof modelOutput>()
    let calls = 0
    assistMock.mockImplementation(() => (++calls === 1 ? stale.promise : current.promise))
    const prefetcher = new PracticeVariantPrefetcher()
    const oldRequest = generate(prefetcher)

    prefetcher.clear()
    const currentRequest = generate(prefetcher)
    expect(assistMock).toHaveBeenCalledTimes(2)

    stale.resolve(modelOutput)
    await expect(oldRequest).resolves.toEqual({ variant: null, cached: false })
    expect(prefetcher.cached('workspace-1', 'mistake-1', 3, 'any')).toBeUndefined()

    const joinedRequest = generate(prefetcher)
    expect(assistMock).toHaveBeenCalledTimes(2)
    current.resolve(modelOutput)
    const [currentResult, joinedResult] = await Promise.all([currentRequest, joinedRequest])
    expect(joinedResult.variant).toBe(currentResult.variant)
    expect(prefetcher.cached('workspace-1', 'mistake-1', 3, currentResult.variant!.id)).toBe(currentResult.variant)
  })

  it('waits for canceled generation cleanup during disposal', async () => {
    const model = deferred<typeof modelOutput>()
    assistMock.mockReturnValue(model.promise)
    const prefetcher = new PracticeVariantPrefetcher()
    const request = generate(prefetcher)
    let disposed = false

    const teardown = prefetcher.dispose().then(() => { disposed = true })
    await Promise.resolve()

    expect(assistMock.mock.calls[0]![3].aborted).toBe(true)
    expect(disposed).toBe(false)

    model.resolve(modelOutput)
    await Promise.all([request, teardown])

    expect(disposed).toBe(true)
    await expect(request).resolves.toEqual({ variant: null, cached: false })
  })

  it('uses tuple cache keys and validates cached source identity', async () => {
    assistMock.mockResolvedValue(modelOutput)
    const prefetcher = new PracticeVariantPrefetcher()
    const first = await generate(prefetcher, { workspace: 'a:b', mistakeId: 'c', revision: 1 })
    const firstVariant = first.variant!

    const second = await generate(prefetcher, { workspace: 'a', mistakeId: 'b:c', revision: 1 })
    expect(assistMock).toHaveBeenCalledTimes(2)
    expect(prefetcher.cached('a:b', 'c', 1, firstVariant.id)).toBe(firstVariant)
    expect(prefetcher.cached('a:b', 'c', 1, 'different-variant')).toBeUndefined()
    expect(prefetcher.cached('a:b', 'wrong-mistake', 1, firstVariant.id)).toBeUndefined()
    expect(prefetcher.cached('a:b', 'c', 2, firstVariant.id)).toBeUndefined()
    expect(prefetcher.cached('a', 'b:c', 1, second.variant!.id)).toBe(second.variant)
  })

  it('expires cached variants at the TTL boundary', async () => {
    let now = 10_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    assistMock.mockResolvedValue(modelOutput)
    const prefetcher = new PracticeVariantPrefetcher()
    const { variant } = await generate(prefetcher)

    expect(prefetcher.cached('workspace-1', 'mistake-1', 3, variant!.id)).toBe(variant)
    now += 15 * 60 * 1_000
    expect(prefetcher.cached('workspace-1', 'mistake-1', 3, variant!.id)).toBeUndefined()
  })
})
