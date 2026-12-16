import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { createToolResultMessage, ToolCallId } from '@deepseek-ai/dsh-llm'
import { SessionSeq, type SessionEvent } from '@deepseek-ai/dsh-session'
import { describe, expect, it } from 'vitest'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import { practiceCommandSchema, type PracticeRecordInput } from '../../src/student/practice/schema.ts'
import { PracticeVariantPrefetcher } from '../../src/student/practice/prefetch.ts'
import { resolvePracticeRecord } from '../../src/student/practice/resolve.ts'
import { PRACTICE_PACK_TOOL_NAME } from '../../src/practice-pack-meta.ts'

const digest = 'a'.repeat(64)

type PracticeSessionEvents = Pick<Agent['session'], 'readEvents'>

function makeAgent(events: readonly SessionEvent[] = []): Agent {
  return { session: { readEvents: async () => events } as PracticeSessionEvents } as Agent
}

function recordInput(source: PracticeRecordInput['source'], answer: string): PracticeRecordInput {
  return { requestId: 'attempt-1', source, answer, recording: false, usedHint: false }
}

describe('Host-resolved practice evidence', () => {
  it('rebuilds objective answer standards from the current confirmed mistake and rejects client-provided standards', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'study-practice-resolve-'))
    const store = new StudentRecordStore(join(dir, 'student.sqlite'), dir)
    try {
      store.mistakes.write('batch/b1', 0, 'batch-op', {}, () => ({ id: 'b1', title: 'Unit 1', subject: 'math', date: '', closed: false, pages: [] }))
      const row = store.mistakes.write('question/m1', 0, 'question-op', {}, () => ({
        id: 'm1', batchId: 'b1', number: '1', stem: '27 + 8 = ?', answer: '34', reference: '35', note: '',
        judgment: 'wrong', grading: 'parent', confirmed: true, links: [],
        regions: [{ pageId: 'page-1', x: 0, y: 0, width: 1, height: 1 }],
      }))
      const selection = { kind: 'mistake' as const, mistakeId: 'm1', revision: row.revision }
      const input = recordInput({ kind: 'prepared-item', selection, itemId: 'mistake-m1' }, '34')
      const command = { action: 'record' as const, input }
      const malicious = { ...command, input: { ...input, checkKind: 'exact', acceptedAnswers: ['34'] } }
      expect(practiceCommandSchema.safeParse(malicious).success).toBe(false)

      const resolved = await resolvePracticeRecord(
        makeAgent(), store, dir, [], new PracticeVariantPrefetcher(), input, new AbortController().signal,
      )
      expect(resolved).toMatchObject({
        selection,
        title: '27 + 8 = ?',
        question: '27 + 8 = ?',
        checkKind: 'math-expr',
        acceptedAnswers: ['35'],
      })
      const attempt = store.practice.record(JSON.stringify(store.courseOwner()), 'session-1', resolved)
      expect(attempt.attempt.outcome).toBe('incorrect')

      store.mistakes.write('question/m1', row.revision, 'question-update', {}, () => ({
        id: 'm1', batchId: 'b1', number: '1', stem: 'Updated question', answer: '34', reference: '36', note: '',
        judgment: 'wrong', grading: 'parent', confirmed: true, links: [],
        regions: [{ pageId: 'page-1', x: 0, y: 0, width: 1, height: 1 }],
      }))
      expect(store.practice.retry(JSON.stringify(store.courseOwner()), 'session-1', input)).toEqual({
        attempt: attempt.attempt,
        duplicated: true,
      })
      expect(() => store.practice.retry(JSON.stringify(store.courseOwner()), 'session-1', { ...input, answer: '35' }))
        .toThrow('该作答请求身份已用于不同的练习内容')
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('requires a successful pack result in the current session and derives its item from persisted result meta', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'study-practice-pack-resolve-'))
    const store = new StudentRecordStore(join(dir, 'student.sqlite'), dir)
    try {
      const meta = {
        kind: 'study-practice-pack',
        title: 'Model pack',
        subject: 'math',
        items: [{ id: 'q1', prompt: '27 + 8 = ?', kind: 'calc', checkKind: 'math-expr', acceptedAnswers: ['35'], hints: [] }],
      }
      const callId = ToolCallId('pack-1')
      const callSeq = SessionSeq(0)
      const events: SessionEvent[] = [
        {
          type: 'tool/call',
          seq: callSeq,
          time: 0,
          data: { turn: 1, step: 1, callId, name: PRACTICE_PACK_TOOL_NAME, arguments: '{}' },
        },
        {
          type: 'tool/result',
          seq: SessionSeq(1),
          time: 1,
          data: {
            meta,
            message: createToolResultMessage({ callId, content: [{ type: 'text', text: 'Practice pack created.' }], isError: false }),
            turn: 1,
            step: 1,
          },
          surfaceOp: 'append',
          sourceEventSeqs: [callSeq],
        },
      ]
      const input = recordInput({ kind: 'pack', callId: callId, itemId: 'q1' }, '34')
      const material = {
        owner: store.courseOwner(),
        title: 'Unit 2',
        selection: { kind: 'passage' as const, bookId: 'b1', lessonId: 'l1', indexSha256: digest },
      }
      const resolved = await resolvePracticeRecord(
        makeAgent(events), store, dir, [], new PracticeVariantPrefetcher(), input, new AbortController().signal, material,
      )
      expect(resolved).toMatchObject({ title: 'Unit 2', question: '27 + 8 = ?', acceptedAnswers: ['35'] })

      const failedEvents: SessionEvent[] = [
        events[0]!,
        {
          type: 'tool/result',
          seq: SessionSeq(1),
          time: 1,
          data: {
            meta,
            message: createToolResultMessage({ callId, content: [{ type: 'text', text: 'Practice pack failed.' }], isError: true }),
            turn: 1,
            step: 1,
          },
          surfaceOp: 'append',
          sourceEventSeqs: [callSeq],
        },
      ]
      await expect(resolvePracticeRecord(
        makeAgent(failedEvents), store, dir, [], new PracticeVariantPrefetcher(), input, new AbortController().signal, material,
      )).rejects.toThrow('练习题已失效')
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('preserves validated conceptId and targetId on practice packs and drops out-of-scope ids', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'study-practice-pack-scope-'))
    const store = new StudentRecordStore(join(dir, 'student.sqlite'), dir)
    try {
      const book: KnowledgeBook = {
        book: { id: 'b1', title: 'Math 3A', subject: 'math', pageCount: 1, confirmed: true, createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z' },
        pages: [{ id: 'p1', position: 1, printedPage: '1', revision: 1, status: 'confirmed', hasContent: true, contentSha256: digest }],
        indexState: 'current',
        index: {
          format: 1,
          bookId: 'b1',
          pages: [{ id: 'p1', sha256: digest, contentSha256: digest, contentPath: 'p1.md', position: 1 }],
          lessons: [{ id: 'l1', unit: 'Unit 1', title: 'Carry addition', pageIds: ['p1'], supplemental: false }],
          concepts: [{ id: 'c1', name: 'Carry', definition: 'Add ones', example: '27 + 8', foundation: 'Place value', sources: [{ lessonId: 'l1', pageId: 'p1' }], related: [] }],
          review: { model: 'jev-test', candidateSha256: digest, at: '2026-01-01T00:00:00.000Z', requests: [digest], minimumScore: 0.9, threshold: 0.8 },
        },
      }
      const callId = ToolCallId('pack-scope-1')
      const callSeq = SessionSeq(0)
      const meta = {
        kind: 'study-practice-pack',
        title: 'Carry drills',
        subject: 'math',
        items: [
          { id: 'q1', prompt: '27 + 8 = ?', kind: 'calc', checkKind: 'math-expr', acceptedAnswers: ['35'], hints: [], conceptId: 'c1', targetId: 'm1' },
          { id: 'q2', prompt: '19 + 6 = ?', kind: 'calc', checkKind: 'math-expr', acceptedAnswers: ['25'], hints: [], conceptId: 'wrong-concept', targetId: 'wrong-target' },
        ],
      }
      const events: SessionEvent[] = [
        { type: 'tool/call', seq: callSeq, time: 0, data: { turn: 1, step: 1, callId, name: PRACTICE_PACK_TOOL_NAME, arguments: '{}' } },
        {
          type: 'tool/result',
          seq: SessionSeq(1),
          time: 1,
          data: { meta, message: createToolResultMessage({ callId, content: [{ type: 'text', text: 'ok' }], isError: false }), turn: 1, step: 1 },
          surfaceOp: 'append',
          sourceEventSeqs: [callSeq],
        },
      ]
      const passageMaterial = {
        owner: store.courseOwner(),
        title: 'Carry addition',
        selection: { kind: 'passage' as const, bookId: 'b1', lessonId: 'l1', indexSha256: digest },
      }
      const resolvedValidConcept = await resolvePracticeRecord(
        makeAgent(events), store, dir, [book], new PracticeVariantPrefetcher(),
        recordInput({ kind: 'pack', callId, itemId: 'q1' }, '35'),
        new AbortController().signal, passageMaterial,
      )
      expect(resolvedValidConcept.conceptId).toBe('c1')
      expect(resolvedValidConcept.targetId).toBeUndefined()

      const resolvedInvalidConcept = await resolvePracticeRecord(
        makeAgent(events), store, dir, [book], new PracticeVariantPrefetcher(),
        recordInput({ kind: 'pack', callId, itemId: 'q2' }, '25'),
        new AbortController().signal, passageMaterial,
      )
      expect(resolvedInvalidConcept.conceptId).toBeUndefined()
      expect(resolvedInvalidConcept.targetId).toBeUndefined()

      const mistakesMaterial = {
        owner: store.courseOwner(),
        title: 'Grouped mistakes',
        selection: { kind: 'mistakes' as const, questions: [{ mistakeId: 'm1', revision: 1 }], group: { bookId: 'b1', lessonId: 'l1' } },
      }
      const resolvedTarget = await resolvePracticeRecord(
        makeAgent(events), store, dir, [book], new PracticeVariantPrefetcher(),
        recordInput({ kind: 'pack', callId, itemId: 'q1' }, '35'),
        new AbortController().signal, mistakesMaterial,
      )
      expect(resolvedTarget.targetId).toBe('m1')
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('rejects cross-session and cross-owner retries in PracticeStore.retry', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'study-practice-retry-'))
    const store = new StudentRecordStore(join(dir, 'student.sqlite'), dir)
    try {
      store.mistakes.write('batch/b1', 0, 'batch-op', {}, () => ({ id: 'b1', title: 'Unit 1', subject: 'math', date: '', closed: false, pages: [] }))
      const row = store.mistakes.write('question/m1', 0, 'question-op', {}, () => ({
        id: 'm1', batchId: 'b1', number: '1', stem: '27 + 8 = ?', answer: '34', reference: '35', note: '',
        judgment: 'wrong', grading: 'parent', confirmed: true, links: [],
        regions: [{ pageId: 'page-1', x: 0, y: 0, width: 1, height: 1 }],
      }))
      const input = recordInput({ kind: 'prepared-item', selection: { kind: 'mistake', mistakeId: 'm1', revision: row.revision }, itemId: 'mistake-m1' }, '35')
      const resolved = await resolvePracticeRecord(
        makeAgent(), store, dir, [], new PracticeVariantPrefetcher(), input, new AbortController().signal,
      )
      const owner = JSON.stringify(store.courseOwner())
      store.practice.record(owner, 'session-1', resolved)

      expect(() => store.practice.retry(owner, 'session-2', input)).toThrow('不同的练习内容')
      expect(() => store.practice.retry(JSON.stringify({ learnerId: 'other', termId: 'other' }), 'session-1', input)).toThrow('其他学习档案')
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
