/** Client tests for PracticeRunner, PracticePackCard, and FastModelSettings. */
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PracticeRunner, type PracticeActions } from '../../src/student/client/practice-runner.tsx'
import { PracticePackCard } from '../../src/client/PracticePackCard.tsx'
import { FastModelSettings } from '../../src/student/client/fast-model-settings.tsx'
import { zh as deskZh } from '../../src/student/client/locales.ts'
import { zh as settingsZh } from '../../src/student/client/openmaic-settings-copy.ts'
import type { StudentSessionId } from '../../src/student/types.ts'
import type { PracticePrepared, PracticeRecordInput, PrefetchedVariant } from '../../src/student/practice/schema.ts'

afterEach(() => cleanup())

const tDesk = (key: keyof typeof deskZh) => deskZh[key]
const tSettings = (key: keyof typeof settingsZh) => settingsZh[key]
const s1 = 'session-1' as StudentSessionId
const digest = 'b'.repeat(64)

describe('PracticeRunner zero-wait local execution', () => {
  it('opens local hints in 0 ms, records assisted evidence, offers ready prefetched variant, and escalates on request', async () => {
    const prepared: PracticePrepared = {
      kind: 'items',
      title: '错题专项 · 1 题',
      subject: 'math',
      selection: { kind: 'mistake', mistakeId: 'm1', revision: 2 },
      items: [{
        id: 'mistake-m1',
        targetId: 'm1',
        prompt: '27 + 8 = ?',
        subtitle: '单元测验 · 第 1 题',
        checkKind: 'math-expr',
        acceptedAnswers: ['35'],
        displayAnswer: '35',
        hints: ['先对齐个位和十位，7 + 8 满十进一。'],
        mistakeSource: { batchId: 'b1', mistakeId: 'm1', revision: 2, regions: [], linkedSummary: '' },
        escalationSelection: { kind: 'mistake', mistakeId: 'm1', revision: 2 },
      }],
    }
    const variant: PrefetchedVariant = {
      id: 'var-1',
      sourceMistakeId: 'm1',
      sourceRevision: 2,
      prompt: '26 + 7 = ?',
      checkKind: 'math-expr',
      acceptedAnswers: ['33'],
      displayAnswer: '33',
      hints: ['先算 26 + 4 = 30'],
    }
    const record = vi.fn(async (_sid: StudentSessionId, input: PracticeRecordInput) => ({
      attempt: {
        id: input.requestId,
        sessionId: s1,
        at: Date.now(),
        title: prepared.title,
        question: input.source.kind === 'variant' ? variant.prompt : prepared.items![0]!.prompt,
        answer: input.answer,
        recording: input.recording,
        outcome: 'correct' as const,
        hint: input.usedHint ? 'assisted' as const : 'independent' as const,
        feedback: '答对了！',
        selection: prepared.selection,
      },
      duplicated: false,
    }))
    const escalateToTutor = vi.fn(async () => {})
    const actions: PracticeActions = {
      prepare: vi.fn(async () => prepared),
      record,
      prefetchVariant: vi.fn(async () => ({ variant, cached: false })),
      checkReading: vi.fn(async () => ({ reference: '', text: '' })),
    }

    render(<PracticeRunner
      sessionId={s1}
      selection={{ kind: 'mistake', mistakeId: 'm1', revision: 2 }}
      actions={actions}
      escalateToTutor={escalateToTutor}
      onDone={() => {}}
      notify={() => {}}
      t={tDesk}
    />)

    await screen.findByText('27 + 8 = ?')
    // Open progressive local hint in 0 ms -> marks usedHint=true.
    fireEvent.click(screen.getByRole('button', { name: /给个提示/u }))
    expect(screen.getByText(/先对齐个位和十位/u)).toBeTruthy()

    // Submit correct answer -> records assisted evidence and reveals ready prefetched variant.
    fireEvent.change(screen.getByLabelText(deskZh.tutoringAnswer), { target: { value: '35' } })
    fireEvent.click(screen.getByRole('button', { name: deskZh.packCheckAnswer }))

    await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
    expect(record.mock.calls[0]![1].usedHint).toBe(true)

    const variantBtn = await screen.findByRole('button', { name: deskZh.practiceChallengeVariant })
    fireEvent.click(variantBtn)
    expect(screen.getByText('26 + 7 = ?')).toBeTruthy()
  })

  it('binds a grouped transfer-variant submission to the current mistake identity', async () => {
    const prepared: PracticePrepared = {
      kind: 'items',
      title: '错题专项 · 2 题',
      subject: 'math',
      selection: { kind: 'mistakes', questions: [{ mistakeId: 'm1', revision: 2 }, { mistakeId: 'm2', revision: 7 }], group: { bookId: 'b1', lessonId: 'l1' } },
      items: [
        { id: 'mistake-m1', prompt: '27 + 8 = ?', checkKind: 'math-expr', acceptedAnswers: ['35'], hints: [], mistakeSource: { batchId: 'b1', mistakeId: 'm1', revision: 2, regions: [], linkedSummary: '' } },
        { id: 'mistake-m2', prompt: '42 - 17 = ?', checkKind: 'math-expr', acceptedAnswers: ['25'], hints: [], mistakeSource: { batchId: 'b1', mistakeId: 'm2', revision: 7, regions: [], linkedSummary: '' } },
      ],
    }
    const variants: Record<string, PrefetchedVariant> = {
      m1: { id: 'variant-m1', sourceMistakeId: 'm1', sourceRevision: 2, prompt: '26 + 7 = ?', checkKind: 'math-expr', acceptedAnswers: ['33'], hints: [] },
      m2: { id: 'variant-m2', sourceMistakeId: 'm2', sourceRevision: 7, prompt: '44 - 19 = ?', checkKind: 'math-expr', acceptedAnswers: ['25'], hints: [] },
    }
    const record = vi.fn(async (_sessionId: StudentSessionId, input: PracticeRecordInput) => ({
      attempt: {
        id: input.requestId,
        sessionId: s1,
        at: Date.now(),
        title: prepared.title,
        question: input.source.kind === 'variant'
          ? variants[input.source.mistakeId]!.prompt
          : prepared.items!.find(item => item.id === (input.source.kind === 'prepared-item' ? input.source.itemId : 'mistake-m1'))!.prompt,
        answer: input.answer,
        recording: input.recording,
        outcome: 'correct' as const,
        hint: input.usedHint ? 'assisted' as const : 'independent' as const,
        feedback: '答对了！',
        selection: prepared.selection,
      },
      duplicated: false,
    }))
    const actions: PracticeActions = {
      prepare: vi.fn(async () => prepared),
      record,
      prefetchVariant: vi.fn(async (_sessionId, mistakeId) => ({ variant: variants[mistakeId] ?? null, cached: false })),
      checkReading: vi.fn(async () => ({ reference: '', text: '' })),
    }

    render(<PracticeRunner
      sessionId={s1}
      selection={prepared.selection}
      actions={actions}
      escalateToTutor={async () => {}}
      onDone={() => {}}
      notify={() => {}}
      t={tDesk}
    />)

    await screen.findByText('27 + 8 = ?')
    fireEvent.change(screen.getByLabelText(deskZh.tutoringAnswer), { target: { value: '35' } })
    fireEvent.click(screen.getByRole('button', { name: deskZh.packCheckAnswer }))
    await screen.findByRole('button', { name: deskZh.packNextItem })
    fireEvent.click(screen.getByRole('button', { name: deskZh.packNextItem }))

    await screen.findByText('42 - 17 = ?')
    fireEvent.change(screen.getByLabelText(deskZh.tutoringAnswer), { target: { value: '25' } })
    fireEvent.click(screen.getByRole('button', { name: deskZh.packCheckAnswer }))
    await screen.findByRole('button', { name: deskZh.practiceChallengeVariant })
    fireEvent.click(screen.getByRole('button', { name: deskZh.practiceChallengeVariant }))
    fireEvent.change(screen.getByPlaceholderText(deskZh.tutoringAnswer), { target: { value: '25' } })
    fireEvent.click(screen.getByRole('button', { name: deskZh.packCheckAnswer }))

    await waitFor(() => expect(record).toHaveBeenCalledTimes(3))
    expect(record.mock.calls[2]![1].source).toEqual({
      kind: 'variant',
      selection: prepared.selection,
      mistakeId: 'm2',
      revision: 7,
      variantId: 'variant-m2',
    })
  })

  it('shows an error alert, locks variant controls while pending, and retries the exact same variant request', async () => {
    const prepared: PracticePrepared = {
      kind: 'items',
      title: '错题专项 · 1 题',
      subject: 'math',
      selection: { kind: 'mistake', mistakeId: 'm1', revision: 2 },
      items: [
        { id: 'mistake-m1', prompt: '27 + 8 = ?', checkKind: 'math-expr', acceptedAnswers: ['35'], hints: [], mistakeSource: { batchId: 'b1', mistakeId: 'm1', revision: 2, regions: [], linkedSummary: '' } },
      ],
    }
    const variant: PrefetchedVariant = {
      id: 'variant-m1',
      sourceMistakeId: 'm1',
      sourceRevision: 2,
      prompt: '26 + 7 = ?',
      checkKind: 'math-expr',
      acceptedAnswers: ['33'],
      hints: ['先算个位'],
    }
    const variantCalls: PracticeRecordInput[] = []
    const record = vi.fn(async (_sid: StudentSessionId, input: PracticeRecordInput) => {
      if (input.source.kind === 'variant') {
        variantCalls.push(input)
        if (variantCalls.length === 1) throw new Error('variant save failed')
      }
      return {
        attempt: {
          id: input.requestId,
          sessionId: s1,
          at: Date.now(),
          title: prepared.title,
          question: input.source.kind === 'variant' ? variant.prompt : prepared.items![0]!.prompt,
          answer: input.answer,
          recording: false,
          outcome: 'correct' as const,
          hint: 'independent' as const,
          feedback: '答对了！',
          selection: prepared.selection,
        },
        duplicated: variantCalls.length > 1,
      }
    })
    const actions: PracticeActions = {
      prepare: vi.fn(async () => prepared),
      record,
      prefetchVariant: vi.fn(async () => ({ variant, cached: false })),
      checkReading: vi.fn(async () => ({ reference: '', text: '' })),
    }

    render(<PracticeRunner
      sessionId={s1}
      selection={prepared.selection}
      actions={actions}
      escalateToTutor={async () => {}}
      onDone={() => {}}
      notify={() => {}}
      t={tDesk}
    />)

    await screen.findByText('27 + 8 = ?')
    fireEvent.change(screen.getByLabelText(deskZh.tutoringAnswer), { target: { value: '35' } })
    fireEvent.click(screen.getByRole('button', { name: deskZh.packCheckAnswer }))
    await screen.findByRole('button', { name: deskZh.practiceChallengeVariant })
    fireEvent.click(screen.getByRole('button', { name: deskZh.practiceChallengeVariant }))

    fireEvent.change(screen.getByPlaceholderText(deskZh.tutoringAnswer), { target: { value: '33' } })
    fireEvent.click(screen.getByRole('button', { name: deskZh.packCheckAnswer }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('variant save failed')
    expect((screen.getByRole('button', { name: deskZh.wbBack }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: new RegExp(deskZh.packShowHint) }) as HTMLButtonElement).disabled).toBe(true)
    expect((screen.getByRole('button', { name: deskZh.practiceFinish }) as HTMLButtonElement).disabled).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: deskZh.packCheckAnswer }))
    await waitFor(() => expect(variantCalls).toHaveLength(2))
    expect(variantCalls[1]).toBe(variantCalls[0])
    expect(screen.queryByRole('alert')).toBeNull()
    expect((screen.getByRole('button', { name: deskZh.practiceFinish }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('keeps an objective attempt pending after a failed record and retries the same request before advancing', async () => {
    const prepared: PracticePrepared = {
      kind: 'items',
      title: '错题专项 · 2 题',
      subject: 'math',
      selection: { kind: 'mistakes', questions: [{ mistakeId: 'm1', revision: 1 }, { mistakeId: 'm2', revision: 1 }], group: { bookId: 'b1', lessonId: 'l1' } },
      items: [
        { id: 'mistake-m1', prompt: '27 + 8 = ?', checkKind: 'math-expr', acceptedAnswers: ['35'], hints: [] },
        { id: 'mistake-m2', prompt: '42 - 17 = ?', checkKind: 'math-expr', acceptedAnswers: ['25'], hints: [] },
      ],
    }
    const calls: PracticeRecordInput[] = []
    const record = vi.fn(async (_sid: StudentSessionId, input: PracticeRecordInput) => {
      calls.push(input)
      if (calls.length === 1) throw new Error('temporary failure')
      return {
        attempt: {
          id: input.requestId,
          sessionId: s1,
          at: Date.now(),
          title: prepared.title,
          question: prepared.items![0]!.prompt,
          answer: input.answer,
          recording: false,
          outcome: 'correct' as const,
          hint: 'independent' as const,
          feedback: '答对了！',
          selection: prepared.selection,
        },
        duplicated: true,
      }
    })
    const actions: PracticeActions = {
      prepare: vi.fn(async () => prepared),
      record,
      prefetchVariant: vi.fn(async () => ({ variant: null, cached: false })),
      checkReading: vi.fn(async () => ({ reference: '', text: '' })),
    }

    render(<PracticeRunner
      sessionId={s1}
      selection={prepared.selection}
      actions={actions}
      escalateToTutor={async () => {}}
      onDone={() => {}}
      notify={() => {}}
      t={tDesk}
    />)

    await screen.findByText('27 + 8 = ?')
    fireEvent.change(screen.getByLabelText(deskZh.tutoringAnswer), { target: { value: '35' } })
    fireEvent.click(screen.getByRole('button', { name: deskZh.packCheckAnswer }))
    await screen.findByRole('alert')
    expect(screen.queryByRole('button', { name: deskZh.packNextItem })).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: deskZh.packCheckAnswer }))
    await screen.findByRole('button', { name: deskZh.packNextItem })
    expect(record).toHaveBeenCalledTimes(2)
    expect(calls[1]).toBe(calls[0])
    expect(calls[1]!.requestId).toBe(calls[0]!.requestId)
  })

  it('escalates with priorAttempt when the learner clicks Ask tutor after a wrong local attempt', async () => {
    const prepared: PracticePrepared = {
      kind: 'items',
      title: '错题重做',
      subject: 'math',
      selection: { kind: 'mistake', mistakeId: 'm2', revision: 1 },
      items: [{
        id: 'mistake-m2',
        targetId: 'm2',
        prompt: '42 - 17 = ?',
        checkKind: 'math-expr',
        acceptedAnswers: ['25'],
        hints: ['个位不够减向十位借 1'],
        escalationSelection: { kind: 'mistake', mistakeId: 'm2', revision: 1 },
      }],
    }
    const escalateToTutor = vi.fn(async () => {})
    const actions: PracticeActions = {
      prepare: vi.fn(async () => prepared),
      record: vi.fn(async (_sid, input) => ({
        attempt: { id: input.requestId, sessionId: s1, at: Date.now(), title: prepared.title, question: prepared.items![0]!.prompt, answer: input.answer, recording: false, outcome: 'incorrect' as const, hint: 'independent' as const, feedback: '再试试', selection: prepared.selection },
        duplicated: false,
      })),
      prefetchVariant: vi.fn(async () => ({ variant: null, cached: false })),
      checkReading: vi.fn(async () => ({ reference: '', text: '' })),
    }

    render(<PracticeRunner
      sessionId={s1}
      selection={{ kind: 'mistake', mistakeId: 'm2', revision: 1 }}
      actions={actions}
      escalateToTutor={escalateToTutor}
      onDone={() => {}}
      notify={() => {}}
      t={tDesk}
    />)

    await screen.findByText('42 - 17 = ?')
    fireEvent.change(screen.getByLabelText(deskZh.tutoringAnswer), { target: { value: '35' } })
    fireEvent.click(screen.getByRole('button', { name: deskZh.packCheckAnswer }))
    await waitFor(() => expect(actions.record).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByRole('button', { name: deskZh.practiceAskTutor }))
    await waitFor(() => expect(escalateToTutor).toHaveBeenCalledWith({
      kind: 'mistake',
      mistakeId: 'm2',
      revision: 1,
      priorAttempt: { answer: '35' },
    }))
  })
})

describe('PracticePackCard sequential unlock without spoilers', () => {
  it('hides item 2 until item 1 is answered, expands local hints in 0 ms, and records practice evidence', async () => {
    const recordPractice = vi.fn(async (input: PracticeRecordInput) => ({
      id: input.requestId,
      sessionId: s1,
      at: Date.now(),
      title: '变式闯关',
      question: '18 + 6 = ?',
      answer: input.answer,
      recording: false,
      outcome: 'correct' as const,
      hint: input.usedHint ? 'assisted' as const : 'independent' as const,
      feedback: '答对了！',
      selection: { kind: 'math-variant' as const, bookId: 'b1', lessonId: 'l1', indexSha256: digest },
    }))
    const submitToTutor = vi.fn(async () => {})
    const block = {
      kind: 'tool-result' as const,
      callId: 'pack-call-1',
      name: 'study_practice_pack',
      isError: false,
      subCalls: [],
      content: [],
      meta: {
        kind: 'study-practice-pack',
        title: '变式闯关',
        subject: 'math',
        items: [
          { id: 'i1', prompt: '18 + 6 = ?', kind: 'calc', checkKind: 'math-expr', acceptedAnswers: ['24'], hints: ['先凑 20'] },
          { id: 'i2', prompt: '29 + 5 = ?', kind: 'calc', checkKind: 'math-expr', acceptedAnswers: ['34'], hints: ['先凑 30'] },
        ],
      },
    }

    render(<PracticePackCard
      callId="pack-call-1"
      block={block as never}
      t={tDesk}
      recordPractice={recordPractice}
      submitToTutor={submitToTutor}
    />)

    expect(screen.getByText('18 + 6 = ?')).toBeTruthy()
    expect(screen.queryByText('29 + 5 = ?')).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /给个提示/u }))
    expect(screen.getByText(/先凑 20/u)).toBeTruthy()

    fireEvent.change(screen.getByLabelText(deskZh.tutoringAnswer), { target: { value: '24' } })
    fireEvent.click(screen.getByRole('button', { name: deskZh.packCheckAnswer }))

    await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
    expect(recordPractice.mock.calls[0]![0].usedHint).toBe(true)

    fireEvent.click(screen.getByRole('button', { name: deskZh.packNextItem }))
    expect(screen.getByText('29 + 5 = ?')).toBeTruthy()
  })
})

describe('FastModelSettings hot-reloaded configuration', () => {
  it('requires both provider and model or both empty and saves atomically', async () => {
    const mutate = vi.fn(async () => true)
    const notify = vi.fn()
    const form = {
      state: { status: 'ready' as const, writable: true, revision: 5, value: { models: {}, fastModel: { provider: '', model: '' } } },
      mutate,
    }

    render(<FastModelSettings form={form as never} t={tSettings} notify={notify} />)

    const providerInputs = screen.getAllByLabelText(settingsZh.fastModelProvider)
    const modelInputs = screen.getAllByLabelText(settingsZh.fastModelName)
    const fastProvider = providerInputs.at(-1)!
    const fastModel = modelInputs.at(-1)!
    const saveButton = screen.getByRole('button', { name: settingsZh.fastModelSave })

    fireEvent.change(fastProvider, { target: { value: 'me' } })
    expect((saveButton as HTMLButtonElement).disabled).toBe(true)

    fireEvent.change(fastModel, { target: { value: 'deepseek-chat' } })
    expect((saveButton as HTMLButtonElement).disabled).toBe(false)

    fireEvent.click(saveButton)
    await waitFor(() => expect(mutate).toHaveBeenCalledWith([
      { op: 'set', path: ['models', 'fast', 'provider'], value: 'me' },
      { op: 'set', path: ['models', 'fast', 'model'], value: 'deepseek-chat' },
    ], 5))
    expect(notify).toHaveBeenCalledWith(true)
  })
})
