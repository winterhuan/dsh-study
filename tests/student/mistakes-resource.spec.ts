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
