import { describe, expect, it, vi } from 'vitest'
import type { Context } from '@deepseek-ai/cordis'
import { isCurrentBook, StudentRpcContext, StudentRpcState } from '../../src/student/rpc/context.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { StudentSessionId } from '../../src/student/types.ts'

describe('StudentRpcContext and StudentRpcState', () => {
  it('enforces maxWireBytes on wire() and wireJson()', () => {
    const state = new StudentRpcState({ refreshIntervalMs: 3000, maxWireBytes: 1024 })
    const rpc = new StudentRpcContext({} as Context, state, vi.fn())
    expect(rpc.wire({ ok: true })).toEqual({ ok: true })
    expect(rpc.wireJson({ a: 1, b: undefined })).toEqual({ a: 1 })
    expect(() => rpc.wire({ data: 'x'.repeat(2000) })).toThrow('Student JSON exceeds the configured limit')
  })

  it('routes readCatalog through the supplied virtual knowledge reader', async () => {
    const state = new StudentRpcState({ refreshIntervalMs: 3000, maxWireBytes: 1_048_576 })
    const knowledge = vi.fn(async () => ({ kind: 'catalog' as const, books: [] }))
    const rpc = new StudentRpcContext({} as Context, state, knowledge)
    const signal = new AbortController().signal
    const result = await rpc.readCatalog('ses-1' as StudentSessionId, signal)
    expect(result).toEqual({ kind: 'catalog', books: [] })
    expect(knowledge).toHaveBeenCalledWith('ses-1', { kind: 'catalog' }, signal)
  })

  it('checks current book eligibility by index state, enabled flag, and optional subject', () => {
    const baseBook = {
      book: { id: 'b1', title: '数学', subject: 'math', enabled: true, revision: 1 },
      indexState: 'current',
      index: { review: { candidateSha256: 'abc' }, lessons: [], concepts: [] },
      pages: [],
    } as unknown as KnowledgeBook

    expect(isCurrentBook(baseBook)).toBe(true)
    expect(isCurrentBook(baseBook, 'math')).toBe(true)
    expect(isCurrentBook(baseBook, 'english')).toBe(false)
    expect(isCurrentBook({ ...baseBook, book: { ...baseBook.book, enabled: false } } as KnowledgeBook, 'math')).toBe(false)
    expect(isCurrentBook({ ...baseBook, indexState: 'stale' } as KnowledgeBook, 'math')).toBe(false)
  })
})
