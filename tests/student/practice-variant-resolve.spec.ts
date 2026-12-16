import { expect, it, vi } from 'vitest'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { PracticeVariantPrefetcher } from '../../src/student/practice/prefetch.ts'
import type { PracticePrepared } from '../../src/student/practice/schema.ts'
import type { StudentRecordStore } from '../../src/student/records/store.ts'

const { prepareLocalPracticeMock } = vi.hoisted(() => ({ prepareLocalPracticeMock: vi.fn() }))
vi.mock('../../src/student/practice/prepare.ts', () => ({ prepareLocalPractice: prepareLocalPracticeMock }))

import { resolvePracticeRecord } from '../../src/student/practice/resolve.ts'

const selection = {
  kind: 'mistakes' as const,
  questions: [{ mistakeId: 'm1', revision: 2 }, { mistakeId: 'm2', revision: 7 }],
  group: { bookId: 'book', lessonId: 'lesson' },
}

const prepared: PracticePrepared = {
  kind: 'items',
  title: '错题专项 · 2 题',
  subject: 'math',
  selection,
  items: [
    { id: 'mistake-m1', prompt: '27 + 8 = ?', checkKind: 'math-expr', acceptedAnswers: ['35'], hints: [], mistakeSource: { batchId: 'batch', mistakeId: 'm1', revision: 2, regions: [], linkedSummary: '' } },
    { id: 'mistake-m2', prompt: '42 - 17 = ?', checkKind: 'math-expr', acceptedAnswers: ['25'], hints: [], mistakeSource: { batchId: 'batch', mistakeId: 'm2', revision: 7, regions: [], linkedSummary: '' } },
  ],
}

const variant = {
  id: 'variant-m2',
  sourceMistakeId: 'm2',
  sourceRevision: 7,
  prompt: '44 - 19 = ?',
  checkKind: 'math-expr' as const,
  acceptedAnswers: ['25'],
  hints: ['先算个位。'],
}

it('resolves a grouped variant against its exact mistake identity and revision', async () => {
  prepareLocalPracticeMock.mockResolvedValue(prepared)
  const variants = new PracticeVariantPrefetcher()
  const cached = vi.spyOn(variants, 'cached').mockImplementation((workspace, mistakeId, revision, variantId) =>
    workspace === 'workspace' && mistakeId === 'm2' && revision === 7 && variantId === variant.id ? variant : undefined)
  const input = {
    requestId: 'attempt-2',
    source: { kind: 'variant' as const, selection, mistakeId: 'm2', revision: 7, variantId: variant.id },
    answer: '25',
    recording: false,
    usedHint: false,
  }

  const resolved = await resolvePracticeRecord(
    {} as Agent,
    {} as StudentRecordStore,
    'workspace',
    [],
    variants,
    input,
    new AbortController().signal,
  )

  expect(resolved).toMatchObject({ question: variant.prompt, acceptedAnswers: variant.acceptedAnswers, source: input.source })
  expect(cached).toHaveBeenCalledWith('workspace', 'm2', 7, variant.id)
})
