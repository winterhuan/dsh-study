import { expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { mistakeAddress, mistakeProvider } from '../../src/student/client/mistakes-resource.ts'

it('publishes notebook rows without requesting textbook association pages', async () => {
  const remote = {
    mistakes: vi.fn(async () => ({ ok: true as const, value: { workspaceId: 'workspace', rows: [], cursor: 0, more: false } })),
    mistakeImage: vi.fn(),
    mistakePreview: vi.fn(),
  }
  const controller = new AbortController()
  const iterator = mistakeProvider(remote).open(mistakeAddress(SessionId('library')), { signal: controller.signal })[Symbol.asyncIterator]()
  try {
    expect(await iterator.next()).toMatchObject({ value: { ok: true, value: { rows: [] } } })
    expect(remote.mistakes).toHaveBeenCalledTimes(1)
    expect(remote.mistakes).toHaveBeenCalledWith('library', { action: 'changes', after: 0 }, controller.signal)
  } finally { controller.abort(); await iterator.return?.() }
})

it('skips redundant snapshots when incremental polls return no changes', async () => {
  vi.useFakeTimers()
  try {
    let calls = 0
    const remote = {
      mistakes: vi.fn(async (_session, cmd: { action: string; after?: number }) => {
        calls++
        if (calls === 1) {
          return {
            ok: true as const,
            value: { workspaceId: 'w', rows: [{ key: 'batch/b1', revision: 1, operationId: 'op1', value: null }], cursor: 1, more: false },
          }
        }
        if (calls === 2) {
          return { ok: true as const, value: { workspaceId: 'w', rows: [], cursor: 1, more: false } }
        }
        return {
          ok: true as const,
          value: { workspaceId: 'w', rows: [{ key: 'batch/b2', revision: 2, operationId: 'op2', value: null }], cursor: 2, more: false },
        }
      }),
      mistakeImage: vi.fn(),
      mistakePreview: vi.fn(),
      examImage: vi.fn(),
    }
    const controller = new AbortController()
    const iterator = mistakeProvider(remote).open(mistakeAddress(SessionId('library')), { signal: controller.signal })[Symbol.asyncIterator]()
    try {
      const first = await iterator.next()
      expect(first.value).toMatchObject({ ok: true, value: { rows: [] } })
      const secondPromise = iterator.next()
      // First 5s poll returns empty changes — must not yield a duplicate snapshot
      await vi.advanceTimersByTimeAsync(5000)
      expect(calls).toBe(2)
      // Second 5s poll returns a real change — now yields
      await vi.advanceTimersByTimeAsync(5000)
      const second = await secondPromise
      expect(calls).toBe(3)
      expect(second.value).toMatchObject({ ok: true })
    } finally { controller.abort(); await iterator.return?.() }
  } finally { vi.useRealTimers() }
})
