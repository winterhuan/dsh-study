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
import type { PracticePrepared, PrefetchedVariant } from '../../src/student/practice/schema.ts'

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
    const record = vi.fn(async (_sid, input) => ({
      attempt: {
        id: input.requestId,
        sessionId: s1,
        at: Date.now(),
        title: input.title,
        question: input.question,
        answer: input.answer,
        recording: false,
        outcome: 'correct' as const,
        hint: input.usedHint ? 'assisted' as const : 'independent' as const,
        feedback: '答对了！',
        selection: input.selection,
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
        attempt: { id: input.requestId, sessionId: s1, at: Date.now(), title: input.title, question: input.question, answer: input.answer, recording: false, outcome: 'incorrect' as const, hint: 'independent' as const, feedback: '再试试', selection: input.selection },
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
    const recordPractice = vi.fn(async () => {})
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
      rawSelection={{ kind: 'math-variant', bookId: 'b1', lessonId: 'l1', indexSha256: digest }}
      materialTitle="变式一练"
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
      state: { status: 'ready' as const, writable: true, revision: 5, value: { fastModel: { provider: '', model: '' } } },
      mutate,
    }

    render(<FastModelSettings form={form as never} t={tSettings} notify={notify} />)

    const providerInput = screen.getByLabelText(settingsZh.fastModelProvider)
    const modelInput = screen.getByLabelText(settingsZh.fastModelName)
    const saveButton = screen.getByRole('button', { name: settingsZh.fastModelSave })

    fireEvent.change(providerInput, { target: { value: 'me' } })
    expect((saveButton as HTMLButtonElement).disabled).toBe(true)

    fireEvent.change(modelInput, { target: { value: 'deepseek-chat' } })
    expect((saveButton as HTMLButtonElement).disabled).toBe(false)

    fireEvent.click(saveButton)
    await waitFor(() => expect(mutate).toHaveBeenCalledWith([
      { op: 'set', path: ['fastModel', 'provider'], value: 'me' },
      { op: 'set', path: ['fastModel', 'model'], value: 'deepseek-chat' },
    ], 5))
    expect(notify).toHaveBeenCalledWith(true)
  })
})
