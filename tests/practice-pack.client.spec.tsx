// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PracticePackCard } from '../src/client/PracticePackCard.tsx'
import { practicePackMetaSchema } from '../src/practice-pack-meta.ts'
import type { PersistedPracticeAttempt, PracticeRecordInput } from '../src/student/practice/schema.ts'
import { en } from '../src/student/client/locales.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const t = (key: keyof typeof en) => en[key]
const selection = {
  kind: 'passage',
  bookId: 'book-1',
  lessonId: 'lesson-1',
  indexSha256: 'a'.repeat(64),
} as const

function item(id: string, options: { kind?: 'choice' | 'fill' | 'calc'; answers?: string[]; choices?: string[] } = {}) {
  return {
    id,
    prompt: '2 + 2 = ?',
    kind: options.kind ?? 'fill',
    checkKind: 'exact',
    acceptedAnswers: options.answers ?? ['4'],
    ...(options.choices ? { options: options.choices } : {}),
    hints: [],
  }
}

function meta(items: ReturnType<typeof item>[]) {
  return practicePackMetaSchema.parse({ kind: 'study-practice-pack', title: 'Quick practice', items })
}

function mountPack({
  callId = 'pack-call',
  items = [item('q1')],
  recordPractice,
  onLocalCorrect = vi.fn(),
}: {
  callId?: string
  items?: ReturnType<typeof item>[]
  recordPractice: (input: PracticeRecordInput) => Promise<PersistedPracticeAttempt>
  onLocalCorrect?: () => void
}) {
  return render(
    <PracticePackCard
      callId={callId}
      block={{ kind: 'tool/result', isError: false, content: [], meta: meta(items) } as never}
      t={t}
      recordPractice={recordPractice}
      onLocalCorrect={onLocalCorrect}
    />,
  )
}

function submitTextAnswer(answer = '4') {
  fireEvent.change(screen.getByLabelText(en.tutoringAnswer), { target: { value: answer } })
  fireEvent.click(screen.getByRole('button', { name: en.packCheckAnswer }))
}

function recordSource(input: PracticeRecordInput) {
  return input.source
}

function persisted(input: PracticeRecordInput, outcome: PersistedPracticeAttempt['outcome'] = 'correct'): PersistedPracticeAttempt {
  return {
    id: input.requestId,
    sessionId: 'session-1',
    at: 1,
    title: 'Quick practice',
    question: '2 + 2 = ?',
    answer: input.answer,
    recording: input.recording,
    outcome,
    hint: input.usedHint ? 'assisted' : outcome === 'unknown' ? 'unknown' : 'independent',
    feedback: outcome === 'correct' ? '答对了！' : outcome === 'incorrect' ? '答案还不一致。' : '等待核对。',
    selection,
  }
}

it('retries a failed persistence call with the exact frozen submission and waits for acknowledgement to complete', async () => {
  const recordPractice = vi.fn<(input: PracticeRecordInput) => Promise<PersistedPracticeAttempt>>()
    .mockRejectedValueOnce(new Error('temporary failure'))
    .mockImplementationOnce(input => Promise.resolve(persisted(input)))
  const onLocalCorrect = vi.fn()
  mountPack({ items: [item('q1'), item('q2')], recordPractice, onLocalCorrect })

  submitTextAnswer()
  await screen.findByRole('alert')

  expect(recordPractice).toHaveBeenCalledTimes(1)
  expect(onLocalCorrect).not.toHaveBeenCalled()
  expect(screen.queryByRole('button', { name: en.packNextItem })).toBeNull()
  expect(screen.queryByText(en.packCompleted.replace('{n}', '2'))).toBeNull()
  expect((screen.getByLabelText(en.tutoringAnswer) as HTMLTextAreaElement).disabled).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: en.packCheckAnswer }))
  await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(2))
  await screen.findByRole('button', { name: en.packNextItem })

  const first = recordPractice.mock.calls[0]![0]
  const retry = recordPractice.mock.calls[1]![0]
  expect(retry).toBe(first)
  expect(Object.isFrozen(first)).toBe(true)
  expect(Object.isFrozen(first.source)).toBe(true)
  expect(first.requestId).toMatch(/^[a-zA-Z0-9_-]{1,160}$/u)
  expect(recordSource(first)).toEqual({ kind: 'pack', callId: 'pack-call', itemId: 'q1' })
  expect(onLocalCorrect).toHaveBeenCalledTimes(1)
})

it('uses a fresh request id for a new submission after the previous attempt was acknowledged', async () => {
  const recordPractice = vi.fn(async (input: PracticeRecordInput) => persisted(input))
  const props = { callId: 'same-call', items: [item('q1')], recordPractice }
  const firstMount = mountPack(props)

  submitTextAnswer()
  await screen.findByText(en.packCompleted.replace('{n}', '1'))
  const firstId = recordPractice.mock.calls[0]![0].requestId
  firstMount.unmount()

  mountPack(props)
  submitTextAnswer()
  await screen.findByText(en.packCompleted.replace('{n}', '1'))

  expect(recordPractice).toHaveBeenCalledTimes(2)
  expect(recordPractice.mock.calls[1]![0].requestId).not.toBe(firstId)
})

it('uses a distinct request id when the learner changes a choice after an acknowledged answer', async () => {
  const recordPractice = vi.fn<(input: PracticeRecordInput) => Promise<PersistedPracticeAttempt>>()
    .mockImplementationOnce(input => Promise.resolve(persisted(input, 'incorrect')))
    .mockImplementationOnce(input => Promise.resolve(persisted(input)))
  mountPack({ items: [item('q1', { kind: 'choice', answers: ['B'], choices: ['A', 'B'] })], recordPractice })

  fireEvent.click(screen.getByRole('button', { name: 'A. A' }))
  await waitFor(() => expect(recordPractice).toHaveBeenCalledTimes(1))
  fireEvent.click(screen.getByRole('button', { name: 'B. B' }))
  await screen.findByText(en.packCompleted.replace('{n}', '1'))

  expect(recordPractice).toHaveBeenCalledTimes(2)
  expect(recordPractice.mock.calls[0]![0].requestId).not.toBe(recordPractice.mock.calls[1]![0].requestId)
  expect(recordPractice.mock.calls[0]![0].answer).toBe('A')
  expect(recordPractice.mock.calls[1]![0].answer).toBe('B')
})

it('rejects duplicate practice item ids', () => {
  const result = practicePackMetaSchema.safeParse({
    kind: 'study-practice-pack',
    title: 'Quick practice',
    items: [item('same'), item('same')],
  })

  expect(result.success).toBe(false)
  if (!result.success) expect(result.error.issues.some(issue => issue.path.join('.') === 'items.1.id')).toBe(true)
})
