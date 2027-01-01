// @vitest-environment jsdom
import { expect, it, onTestFinished } from 'vitest'
import { SlotTestRuntime } from '@deepseek-ai/dsh-client-test-runtime'
import { apply as applyResources, inject as resourcesInject } from '@deepseek-ai/dsh-client-resources/client'
import { RemoteStream, RemoteStreamCarrierError, type RemoteStreamOptions } from '@deepseek-ai/dsh-api-gateway/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import type { RemoteStreamHandle } from '@deepseek-ai/dsh-typert-protocol'
import type { StudentQueryResult, StudentWatchFrame } from '../../src/student/types.ts'
import { createStudentResourceOwner, studentResourceAddress, knowledgeProvider, knowledgeAddress } from '../../src/student/client/resource.ts'
import type { KnowledgeReply } from '../../src/student/knowledge/schema.ts'
import type { RemoteResult } from '@deepseek-ai/dsh-typert-protocol'
import { waitFor } from '@testing-library/react'
import type { ConnectionGeneration } from '@deepseek-ai/dsh-client-connection/client'

function snapshot(token: string): StudentQueryResult {
  return { status: 'valid', token, readAt: 100, refreshAfter: 1000, data: { nickname: token } }
}
it('retains visibly stale data after a current read failure and drops late frames after release', async () => {
  const runtime = await SlotTestRuntime.create()
  onTestFinished(() => runtime.dispose())
  await runtime.mount({ inject: resourcesInject, apply: applyResources })
  const generation = createSnapshotStore({ id: 1, host: { home: '/' } })
  let next = Promise.withResolvers<StudentWatchFrame>()
  const ended = Promise.withResolvers<void>()
  const remote = {
    $stream<T>(options: RemoteStreamOptions<T>) { return new RemoteStream({ generation }, options) },
    student: { watch(_id: SessionId, _request: object, signal?: AbortSignal): RemoteStreamHandle<StudentWatchFrame, never> {
      const source = (async function* () {
        try {
          yield { kind: 'snapshot' as const, value: snapshot('one') }
          while (!signal?.aborted) {
            const current = next
            const abort = Promise.withResolvers<undefined>()
            const listener = () => abort.resolve(undefined)
            signal?.addEventListener('abort', listener, { once: true })
            const frame = await Promise.race([current.promise, abort.promise])
            signal?.removeEventListener('abort', listener)
            if (!frame) return
            next = Promise.withResolvers<StudentWatchFrame>()
            yield frame
          }
        } finally { ended.resolve() }
      })()
      return { [Symbol.asyncIterator]: () => source, dispose() {}, end() {}, send() {} }
    } },
  }
  const owner = createStudentResourceOwner(remote)
  onTestFinished(() => owner.dispose())
  const release = runtime.ctx.resources.register(owner.provider)
  onTestFinished(release)
  const source = runtime.ctx.resources.source(studentResourceAddress(SessionId('s'), { kind: 'learning-content' }))
  const unsubscribe = source.subscribe(() => {})
  onTestFinished(unsubscribe)
  await waitFor(() => expect(source.getSnapshot()).toMatchObject({ status: 'live', value: { token: 'one' } }))
  next.resolve({ kind: 'failure', message: 'Current Student files are unavailable.' })
  await waitFor(() => expect(source.getSnapshot()).toMatchObject({ status: 'failed', value: { token: 'one' }, failure: { code: 'student/unavailable' } }))
  next.resolve({ kind: 'snapshot', value: snapshot('two') })
  await waitFor(() => expect(source.getSnapshot()).toMatchObject({ status: 'live', value: { token: 'two' } }))
  unsubscribe()
  await owner.dispose()
  await ended.promise
  next.resolve({ kind: 'snapshot', value: snapshot('late') })
  expect(source.getSnapshot()).toMatchObject({ status: 'loading', value: undefined })
})
it('marks a lost carrier stale and opens a fresh baseline after the native generation reconnects', async () => {
  const runtime = await SlotTestRuntime.create()
  onTestFinished(() => runtime.dispose())
  await runtime.mount({ inject: resourcesInject, apply: applyResources })
  const generation = createSnapshotStore<ConnectionGeneration | undefined>({ id: 1, host: { home: '/' } })
  const lose = Promise.withResolvers<void>()
  let opens = 0
  let closed = 0
  const remote = {
    $stream<T>(options: RemoteStreamOptions<T>) { return new RemoteStream({ generation }, options) },
    student: { watch(_id: SessionId, _request: object, signal?: AbortSignal): RemoteStreamHandle<StudentWatchFrame, never> {
      const current = ++opens
      const source = (async function* () {
        try {
          yield { kind: 'snapshot' as const, value: snapshot(`generation-${current}`) }
          if (current === 1) {
            const abort = () => lose.resolve()
            signal?.addEventListener('abort', abort, { once: true })
            try { if (!signal?.aborted) await lose.promise } finally { signal?.removeEventListener('abort', abort) }
            if (signal?.aborted) return
            generation.set(undefined); throw new RemoteStreamCarrierError('Carrier lost')
          }
          await new Promise<void>(resolve => { if (signal?.aborted) resolve(); else signal?.addEventListener('abort', () => resolve(), { once: true }) })
        } finally { closed++ }
      })()
      return { [Symbol.asyncIterator]: () => source, dispose() {}, end() {}, send() {} }
    } },
  }
  const owner = createStudentResourceOwner(remote)
  onTestFinished(() => owner.dispose())
  const release = runtime.ctx.resources.register(owner.provider)
  onTestFinished(release)
  const source = runtime.ctx.resources.source(studentResourceAddress(SessionId('s'), { kind: 'learning-content' }))
  const unsubscribe = source.subscribe(() => {})
  onTestFinished(unsubscribe)
  await waitFor(() => expect(source.getSnapshot()).toMatchObject({ status: 'live', value: { token: 'generation-1' } }))
  lose.resolve()
  await waitFor(() => expect(source.getSnapshot()).toMatchObject({ status: 'failed', value: { token: 'generation-1' }, failure: { code: 'student/unavailable' } }))
  expect(closed).toBe(1)
  generation.set({ id: 2, host: { home: '/' } })
  await waitFor(() => expect(source.getSnapshot()).toMatchObject({ status: 'live', value: { token: 'generation-2' } }))
  unsubscribe()
  await owner.dispose()
  expect(closed).toBe(2)
})

it('keeps readable text and hydrated images after an asset failure, then retries with a fresh address', async () => {
  const runtime = await SlotTestRuntime.create()
  onTestFinished(() => runtime.dispose())
  await runtime.mount({ inject: resourcesInject, apply: applyResources })
  let fail = true
  const page = { id: 'p', bookId: 'book', revision: 2, content: { assets: [{ path: 'pages/p/assets/one.png' }, { path: 'pages/p/assets/two.png' }] } }
  const provider = knowledgeProvider({ async knowledge(_id, request): Promise<RemoteResult<KnowledgeReply>> {
    if (request.kind === 'page') return { ok: true, value: { kind: 'page', page: page as never, markdown: 'Readable text' } }
    if (request.kind === 'image' && request.index === 1 && fail) throw new Error('Image connection failed')
    return { ok: true, value: { kind: 'image', mediaType: 'image/png', data: 'AA==' } }
  } })
  onTestFinished(runtime.ctx.resources.register(provider))
  const request = { kind: 'page', bookId: 'book', pageId: 'p', revision: 2 } as const
  const first = runtime.ctx.resources.source(knowledgeAddress(SessionId('s'), request))
  const unsubscribe = first.subscribe(() => {})
  onTestFinished(unsubscribe)
  await waitFor(() => expect(first.getSnapshot()).toMatchObject({ status: 'failed', value: { markdown: 'Readable text', images: { '../assets/one.png': 'data:image/png;base64,AA==' } }, failure: { message: 'Image connection failed' } }))
  fail = false
  const retry = runtime.ctx.resources.source(knowledgeAddress(SessionId('s'), request, 1))
  onTestFinished(retry.subscribe(() => {}))
  await waitFor(() => expect(retry.getSnapshot()).toMatchObject({ status: 'live', value: { images: { '../assets/two.png': 'data:image/png;base64,AA==' } } }))
})

it('drops late knowledge results after selection cancellation', async () => {
  const pending = Promise.withResolvers<RemoteResult<KnowledgeReply>>()
  const provider = knowledgeProvider({ knowledge: () => pending.promise })
  const controller = new AbortController()
  const iterator = provider.open(knowledgeAddress(SessionId('s'), { kind: 'catalog' }), { signal: controller.signal })[Symbol.asyncIterator]()
  const result = iterator.next()
  controller.abort()
  pending.resolve({ ok: true, value: { kind: 'catalog', books: [] } })
  expect(await result).toEqual({ done: true, value: undefined })
})

it('yields a typed invalid-address result for a malformed profile resource address', async () => {
  const { createProfileResourceOwner } = await import('../../src/student/client/profile-resource.ts')
  let opened = 0
  const owner = createProfileResourceOwner({
    $stream<T>(options: RemoteStreamOptions<T>) { return new RemoteStream({ generation: createSnapshotStore({ id: 1, host: { home: '/' } }) }, options) },
    studentProfile: { watch(_id, _query, signal) {
      opened++
      const source = (async function* () {
        yield { value: { profile: { revision: 1, fields: { name: 'Child', grade: '', progress: '', goal: '' }, lastCourseId: null, notes: [] }, topics: [], evidence: [], total: 0, offset: 0, partial: false } }
        await new Promise<void>(resolve => { if (signal?.aborted) resolve(); else signal?.addEventListener('abort', () => resolve(), { once: true }) })
      })()
      return { [Symbol.asyncIterator]: () => source, dispose() {}, end() {}, send() {} }
    } },
  })
  onTestFinished(() => owner.dispose())
  try {
    const iterator = owner.provider.open('dsh-resource://student-profile/bad?query=%7B', { signal: new AbortController().signal })[Symbol.asyncIterator]()
    const results = []
    for (let next = await iterator.next(); !next.done; next = await iterator.next()) results.push(next.value)
    expect(results).toEqual([{ ok: false, error: expect.objectContaining({ code: 'student/invalid-address' }) }])
    expect(results[0]).toMatchObject({ ok: false, error: { name: 'RemoteError', code: 'student/invalid-address' } })
    expect(opened).toBe(0)
  } finally { await owner.dispose() }
})

it('cancels profile evidence streams on owner disposal and reports carrier failures with retained evidence', async () => {
  const { createProfileResourceOwner, profileAddress } = await import('../../src/student/client/profile-resource.ts')
  const runtime = await SlotTestRuntime.create()
  onTestFinished(() => runtime.dispose())
  await runtime.mount({ inject: resourcesInject, apply: applyResources })
  const generation = createSnapshotStore<ConnectionGeneration | undefined>({ id: 1, host: { home: '/' } })
  const lose = Promise.withResolvers<void>()
  let closed = 0, opens = 0
  const owner = createProfileResourceOwner({
    $stream<T>(options: RemoteStreamOptions<T>) { return new RemoteStream({ generation }, options) },
    studentProfile: { watch(_id, _query, signal) {
      const current = ++opens
      const source = (async function* () {
        try {
          yield { value: { profile: { revision: current, fields: { name: 'Child', grade: '', progress: '', goal: '' }, lastCourseId: null, notes: [] }, topics: [], evidence: [], total: 0, offset: 0, partial: false } }
          if (current > 1) {
            await new Promise<void>(resolve => { if (signal?.aborted) resolve(); else signal?.addEventListener('abort', () => resolve(), { once: true }) })
            return
          }
          const abort = () => lose.resolve()
          signal?.addEventListener('abort', abort, { once: true })
          try { if (!signal?.aborted) await lose.promise } finally { signal?.removeEventListener('abort', abort) }
          if (signal?.aborted) return
          generation.set(undefined)
          throw new RemoteStreamCarrierError('Carrier lost')
        } finally { closed++ }
      })()
      return { [Symbol.asyncIterator]: () => source, dispose() {}, end() {}, send() {} }
    } },
  })
  onTestFinished(() => owner.dispose())
  onTestFinished(runtime.ctx.resources.register(owner.provider))
  const source = runtime.ctx.resources.source(profileAddress(SessionId('s'), {}))
  const unsubscribe = source.subscribe(() => {})
  onTestFinished(unsubscribe)
  await waitFor(() => expect(source.getSnapshot()).toMatchObject({ status: 'live', value: { profile: { fields: { name: 'Child' } } } }))
  lose.resolve()
  await waitFor(() => expect(source.getSnapshot()).toMatchObject({ status: 'failed', value: { profile: { fields: { name: 'Child' } } }, failure: { code: 'student/unavailable' } }))
  generation.set({ id: 2, host: { home: '/' } })
  await waitFor(() => expect(source.getSnapshot()).toMatchObject({ status: 'live', value: { profile: { revision: 2 } } }))
  await owner.dispose()
  expect(closed).toBe(2)
})
