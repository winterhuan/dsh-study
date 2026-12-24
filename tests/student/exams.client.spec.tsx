import { AttemptSession } from '../../src/student/client/exams-attempt-session.ts'
// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { ExamDraftEditor, ExamSetup } from '../../src/student/client/exams-setup.tsx'
import { ExamsPage } from '../../src/student/client/exams-view.tsx'
import { examEn } from '../../src/student/client/exams-copy.ts'
import type { ExamAttemptView, ExamVersion } from '../../src/student/exams/schema.ts'
import { WORKBOOK_ORAL_DONE_ANSWER } from '../../src/student/exams/workbook-paper.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks() })
const t = (key: keyof typeof examEn) => examEn[key]
const sessionId = SessionId('exam-main')

const baseVersion: ExamVersion = {
  paperId: 'paper-1', title: 'Unit 1 English Quiz', subject: 'english', bookId: 'en-book', firstMode: 'online', scopeTitle: 'Unit 1',
  rules: { kind: 'quiz', feedback: 'per-question', hintsAllowed: true, timeLimitMinutes: null }, totalPoints: 10,
  questions: [{
    id: 'q1', kind: 'fill', prompt: 'Spell the opposite of small.', options: [], acceptedAnswers: ["don't", 'big-cat'],
    hint: 'Think of animals.', maxPoints: 10, rubric: 'Accept exact word.', normalizeSpaces: true, caseSensitive: false,
    answerRules: { caseSensitive: false, ignoreSpaces: true, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false },
    concepts: [{ bookId: 'en-book', indexSha256: 'a'.repeat(64), conceptId: 'c1', conceptTitle: 'Adjectives', lessonId: 'u1', pageId: 'p1', contentSha256: 'b'.repeat(64) }],
  }],
}

it('edits all five answer matching rules in draft mode and locks them when sealed', () => {
  const change = vi.fn()
  const view = render(<ExamDraftEditor version={baseVersion} change={change} t={t} />)
  expect((screen.getByLabelText(examEn.ruleIgnoreCase) as HTMLInputElement).checked).toBe(true)
  expect((screen.getByLabelText(examEn.ruleIgnoreSpaces) as HTMLInputElement).checked).toBe(true)
  expect((screen.getByLabelText(examEn.ruleIgnorePunctuation) as HTMLInputElement).checked).toBe(false)
  expect((screen.getByLabelText(examEn.ruleIgnoreHyphen) as HTMLInputElement).checked).toBe(false)
  expect((screen.getByLabelText(examEn.ruleIgnoreContractions) as HTMLInputElement).checked).toBe(false)

  fireEvent.click(screen.getByLabelText(examEn.ruleIgnorePunctuation))
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({
    questions: [expect.objectContaining({ answerRules: expect.objectContaining({ ignorePunctuation: true }) })],
  }))

  fireEvent.click(screen.getByLabelText(examEn.ruleIgnoreCase))
  expect(change).toHaveBeenLastCalledWith(expect.objectContaining({
    questions: [expect.objectContaining({ caseSensitive: true, answerRules: expect.objectContaining({ caseSensitive: true }) })],
  }))

  view.rerender(<ExamDraftEditor version={baseVersion} change={change} disabled t={t} />)
  expect((screen.getByLabelText(examEn.ruleIgnorePunctuation) as HTMLInputElement).disabled).toBe(true)
  expect((screen.getByLabelText(examEn.ruleIgnoreContractions) as HTMLInputElement).disabled).toBe(true)
})

it('shows sealed answer rules on the review page and invalidates score suggestions when the response changes', async () => {
  const sealedVersion: ExamVersion = {
    ...baseVersion,
    questions: [{
      ...baseVersion.questions[0]!,
      answerRules: { caseSensitive: false, ignoreSpaces: true, ignorePunctuation: true, ignoreHyphen: false, contractionInsensitive: true },
    }],
  }
  const reviewAttempt: ExamAttemptView = {
    id: 'attempt-1', code: 'AB12CD', paperId: 'paper-1', versionId: 'ver-1', versionNumber: 1,
    title: sealedVersion.title, subject: 'english', scopeTitle: 'Unit 1', mode: 'online', state: 'review',
    startedAt: 100, expectedPageCount: 1, submittedAt: 200,
    hintedQuestionIds: [], answers: [{ questionId: 'q1', response: 'big-cat', hintCount: 0, updatedAt: 150 }],
    review: [{ questionId: 'q1', response: 'big-cat', status: 'correct', score: 10, reason: 'Matched rule' }],
    photos: [], rowRevision: 2,
  }
  const command = vi.fn(async (_id, request) => {
    if (request.action === 'get-version') return { paperId: 'paper-1', versionId: 'ver-1', versionNumber: 1, sealed: true, version: sealedVersion, revision: 1 }
    if (request.action === 'get-attempt') return reviewAttempt
    return reviewAttempt
  })
  const sessions = [{ id: sessionId, cwd: '/workspace/study', projectionValues: { agentPreset: 'student' } }]
  const useSessions = (selector: (state: { ids: typeof sessionId[]; byId: Record<string, typeof sessions[0]> }) => unknown) => selector({ ids: [sessionId], byId: { [sessionId]: sessions[0]! } })
  const useResource = (address: string) => {
    if (address.includes('student-exams')) return { status: 'failed', failure: { message: 'Records temporarily unavailable' }, value: { workspaceId: 'ws-1', papers: [], attempts: [reviewAttempt] } }
    return { status: 'live', value: { kind: 'catalog', books: [] } }
  }

  const useNavigation = <T,>(selector: (value: { sequence: number }) => T) => selector({ sequence: 0 })
  render(<ExamsPage t={t} useNavigation={useNavigation as never} useSessions={useSessions as never} useResource={useResource as never} examActions={{ command, generate: vi.fn(), recognize: vi.fn(), image: vi.fn(), pair: vi.fn() }} onMistakes={vi.fn()} onProfile={vi.fn()} />)
  expect(screen.getByRole('alert').textContent).toBe('Records temporarily unavailable')
  expect(screen.queryByText(examEn.empty)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: examEn.manualReview }))
  await screen.findByText(examEn.reviewTitle)

  expect(screen.getByText(`Accepted answer: ${sealedVersion.questions[0]!.acceptedAnswers.join(' / ')}`)).toBeTruthy()
  expect(screen.getByText(`Scoring guide: ${sealedVersion.questions[0]!.rubric}`)).toBeTruthy()
  expect(command.mock.calls.some(([, request]) => request.action === 'start')).toBe(false)
  expect(screen.getByText(new RegExp(`${examEn.answerRules}:.*${examEn.ruleIgnorePunctuation}.*${examEn.ruleIgnoreContractions}`))).toBeTruthy()
  const confirmButton = screen.getByRole('button', { name: examEn.confirm }) as HTMLButtonElement
  expect(confirmButton.disabled).toBe(false)

  fireEvent.change(screen.getByLabelText(examEn.response), { target: { value: 'edited answer' } })
  await waitFor(() => expect(confirmButton.disabled).toBe(true))
  expect((screen.getByLabelText(examEn.status) as HTMLSelectElement).value).toBe('pending')
})

it('renders true-false choices as radios, tracks progress with unanswered submit guard, defaults sealed papers to student view, and notifies on save', async () => {
  const tfVersion: ExamVersion = {
    ...baseVersion,
    rules: { kind: 'quiz', feedback: 'per-question', hintsAllowed: true, timeLimitMinutes: 15 },
    totalPoints: 20,
    questions: [
      { ...baseVersion.questions[0]!, id: 'q1', kind: 'true-false', prompt: 'Ice is cold.', options: [], acceptedAnswers: ['True'], maxPoints: 10 },
      { ...baseVersion.questions[0]!, id: 'q2', kind: 'fill', prompt: 'Opposite of hot.', options: [], acceptedAnswers: ['cold'], maxPoints: 10 },
    ],
  }
  const activeAttempt: ExamAttemptView = {
    id: 'attempt-tf', code: 'TF1234', paperId: 'paper-1', versionId: 'ver-tf', versionNumber: 1,
    title: tfVersion.title, subject: 'english', scopeTitle: 'Unit 1', mode: 'online', state: 'in-progress',
    startedAt: Date.now() - 5000, expectedPageCount: 1, submittedAt: null,
    hintedQuestionIds: [], answers: [], review: [], photos: [], rowRevision: 1,
  }
  const submittedAttempt: ExamAttemptView = { ...activeAttempt, state: 'review', submittedAt: Date.now(), review: tfVersion.questions.map(q => ({ questionId: q.id, response: '', status: 'pending', score: null, reason: '' })) }
  const command = vi.fn(async (_id, request) => {
    if (request.action === 'get-version') return { paperId: 'paper-1', versionId: 'ver-tf', versionNumber: 1, sealed: true, version: tfVersion, revision: 1 }
    if (request.action === 'get-attempt') return activeAttempt
    if (request.action === 'answer') return { ...activeAttempt, answers: [request.answer] }
    if (request.action === 'submit') return submittedAttempt
    if (request.action === 'review') return submittedAttempt
    return submittedAttempt
  })
  const notify = vi.fn()
  const sessions = [{ id: sessionId, cwd: '/workspace/study', projectionValues: { agentPreset: 'student' } }]
  const useSessions = (selector: (state: { ids: typeof sessionId[]; byId: Record<string, typeof sessions[0]> }) => unknown) => selector({ ids: [sessionId], byId: { [sessionId]: sessions[0]! } })
  const useResource = (address: string) => address.includes('student-exams')
    ? { status: 'live', value: { workspaceId: 'ws-1', papers: [{ id: 'paper-1', title: tfVersion.title, subject: 'english', bookId: 'en-book', versionId: 'ver-tf', versionNumber: 1, sealed: true, state: 'in-progress', questionCount: 2, totalPoints: 20, latestAttemptId: 'attempt-tf' }], attempts: [activeAttempt] } }
    : { status: 'live', value: { kind: 'catalog', books: [] } }
  const useNavigation = <T,>(selector: (value: { sequence: number }) => T) => selector({ sequence: 0 })
  render(<ExamsPage t={t} notify={notify} useNavigation={useNavigation as never} useSessions={useSessions as never} useResource={useResource as never} examActions={{ command, generate: vi.fn(), recognize: vi.fn(), image: vi.fn(), pair: vi.fn() }} onMistakes={vi.fn()} onProfile={vi.fn()} />)

  // Sealed paper opens on Student paper tab instead of leaking the scoring guide
  fireEvent.click(screen.getByRole('button', { name: examEn.preview }))
  await screen.findByText(examEn.studentPrint)
  expect(screen.getByRole('tab', { name: examEn.studentPaper }).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(screen.getByRole('button', { name: examEn.startOnline }))
  expect(screen.getByText(examEn.retakeHelp)).toBeTruthy()
  expect(document.activeElement).toBe(screen.getByRole('button', { name: examEn.confirmStart }))
  expect(command.mock.calls.some(([, request]) => request.action === 'start')).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: examEn.cancel }))
  expect(screen.queryByText(examEn.retakeHelp)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: examEn.startOnline }))
  fireEvent.click(screen.getByRole('button', { name: `${examEn.continueAnswering} · ${activeAttempt.code}` }))
  await screen.findByText(examEn.timeLimitHint.replace('{n}', '15'))
  expect(command.mock.calls.some(([, request]) => request.action === 'start')).toBe(false)
  fireEvent.click(screen.getByRole('button', { name: examEn.back }))

  // Online attempt renders true-false radios, progress, and suggested time limit copy
  const startButton = await screen.findByRole('button', { name: examEn.continueAnswering })
  await waitFor(() => expect((startButton as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(startButton)
  await screen.findByText(examEn.timeLimitHint.replace('{n}', '15'))
  expect(screen.getByText(examEn.answeredProgress.replace('{done}', '0').replace('{total}', '2'))).toBeTruthy()
  fireEvent.click(screen.getByRole('radio', { name: 'True' }))
  expect(screen.getByText(examEn.answeredProgress.replace('{done}', '1').replace('{total}', '2'))).toBeTruthy()

  // Unanswered question prompts confirmation before submitting
  fireEvent.click(screen.getByRole('button', { name: examEn.submit }))
  expect(screen.getByText(examEn.unansweredWarn.replace('{n}', '1'))).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: examEn.submitConfirm }))
  await screen.findByText(examEn.reviewTitle)
  fireEvent.click(screen.getByRole('button', { name: examEn.saveReview }))
  await waitFor(() => expect(notify).toHaveBeenCalledWith(examEn.reviewSavedNotice, true))
})

it('offers a direct textbook-management recovery action in ExamSetup when no confirmed textbook exists', () => {
  const onManageBooks = vi.fn()
  render(<ExamSetup books={[]} busy={false} generate={vi.fn()} onManageBooks={onManageBooks} t={t} />)
  expect(screen.getByText(examEn.noBook)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: examEn.openManageBooks }))
  expect(onManageBooks).toHaveBeenCalledOnce()
})

it('starts a first-time paper sitting in one click without an extra confirmation gate', async () => {
  const attempt: ExamAttemptView = {
    id: 'new-attempt', code: 'NEW123', paperId: 'paper-1', versionId: 'ver-1', versionNumber: 1,
    title: baseVersion.title, subject: 'english', scopeTitle: 'Unit 1', mode: 'paper', state: 'in-progress',
    startedAt: Date.now(), submittedAt: null, expectedPageCount: 1, hintedQuestionIds: [], answers: [], review: [], photos: [], rowRevision: 1,
  }
  const command = vi.fn(async (_id, request) => request.action === 'get-version'
    ? { paperId: 'paper-1', versionId: 'ver-1', versionNumber: 1, sealed: true, version: baseVersion, revision: 1 }
    : attempt)
  const session = { id: sessionId, cwd: '/workspace/study', projectionValues: { agentPreset: 'student' } }
  const useSessions = (selector: (state: { ids: typeof sessionId[]; byId: Record<string, typeof session> }) => unknown) => selector({ ids: [sessionId], byId: { [sessionId]: session } })
  const useResource = (address: string) => address.includes('student-exams')
    ? { status: 'live', value: { workspaceId: 'ws-1', attempts: [], papers: [{ id: 'paper-1', title: baseVersion.title, subject: 'english', bookId: 'en-book', versionId: 'ver-1', versionNumber: 1, sealed: true, questionCount: 1, totalPoints: 10 }] } }
    : { status: 'live', value: { kind: 'catalog', books: [] } }
  const useNavigation = <T,>(selector: (value: { sequence: number }) => T) => selector({ sequence: 0 })
  render(<ExamsPage t={t} useNavigation={useNavigation as never} useSessions={useSessions as never} useResource={useResource as never} examActions={{ command, generate: vi.fn(), recognize: vi.fn(), image: vi.fn(), pair: vi.fn() }} onMistakes={vi.fn()} onProfile={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: examEn.preview }))
  await screen.findByText(examEn.studentPrint)
  fireEvent.click(screen.getByRole('button', { name: examEn.startPaper }))
  await screen.findByText(examEn.printHelp)
  expect(command.mock.calls.filter(([, request]) => request.action === 'start')).toEqual([[sessionId, expect.objectContaining({ paperId: 'paper-1', versionId: 'ver-1', mode: 'paper' })]])
  expect(screen.queryByRole('button', { name: examEn.confirmStart })).toBeNull()
})

it('restores only pending input on the same workspace, attempt and revision', async () => {
  const current = { id: 'a', state: 'in-progress', mode: 'online', rowRevision: 1 } as ExamAttemptView
  const write = vi.fn(async () => ({ ...current, rowRevision: 2 }))
  const open = (workspace = 'w', attempt = current) => new AttemptSession(workspace, attempt, write, vi.fn(), vi.fn())
  const first = open()
  first.edit('q', 'local')
  first.close()
  expect(open('other').dirty).toBe(false)
  expect(open('w', { ...current, id: 'b' }).dirty).toBe(false)
  const resumed = open()
  expect(resumed.drafts).toEqual({ q: 'local' })
  const saved = resumed.flush()
  resumed.edit('q', 'new')
  await saved
  resumed.close()
  expect(write).toHaveBeenCalledTimes(2)
  expect(write).toHaveBeenLastCalledWith('a', expect.objectContaining({ answer: expect.objectContaining({ response: 'new' }) }))
  const next = open()
  next.edit('q', 'outdated')
  next.close()
  expect(open('w', { ...current, rowRevision: 3 }).dirty).toBe(false)
  expect(open().dirty).toBe(false)
})

it('renders an oral workbook question with a badge, one-tap completion and a lazy-loaded workbook scan', async () => {
  const oralVersion: ExamVersion = {
    ...baseVersion,
    questions: [{
      ...baseVersion.questions[0]!, id: 'q-oral', kind: 'short-answer', prompt: 'Read aloud: apple, banana.',
      acceptedAnswers: ['已完成口头练习'],
      workbookRef: { workbookId: 'wb-1', pageId: 'wp-1', photoId: 'ph-1', pageNumber: 3, printedPage: 'P12', mode: 'oral' },
    }],
  }
  const attempt: ExamAttemptView = {
    id: 'attempt-oral', code: 'ORAL01', paperId: 'paper-1', versionId: 'ver-oral', versionNumber: 1,
    title: oralVersion.title, subject: 'english', scopeTitle: 'Unit 1', mode: 'online', state: 'in-progress',
    startedAt: Date.now(), submittedAt: null, expectedPageCount: 1, hintedQuestionIds: [], answers: [], review: [], photos: [], rowRevision: 1,
  }
  const command = vi.fn(async (_id, request) => {
    if (request.action === 'get-version') return { paperId: 'paper-1', versionId: 'ver-oral', versionNumber: 1, sealed: true, version: oralVersion, revision: 1 }
    if (request.action === 'get-attempt') return attempt
    if (request.action === 'answer') return { ...attempt, answers: [request.answer] }
    if (request.action === 'start') return attempt
    return attempt
  })
  const workbookImage = vi.fn(async () => ({ data: 'AA==', mediaType: 'image/png' }))
  const session = { id: sessionId, cwd: '/workspace/study', projectionValues: { agentPreset: 'student' } }
  const useSessions = (selector: (state: { ids: typeof sessionId[]; byId: Record<string, typeof session> }) => unknown) => selector({ ids: [sessionId], byId: { [sessionId]: session } })
  const useResource = (address: string) => address.includes('student-exams')
    ? { status: 'live', value: { workspaceId: 'ws-1', attempts: [attempt], papers: [{ id: 'paper-1', title: oralVersion.title, subject: 'english', bookId: 'en-book', versionId: 'ver-oral', versionNumber: 1, sealed: true, questionCount: 1, totalPoints: 10 }] } }
    : { status: 'live', value: { kind: 'catalog', books: [] } }
  const useNavigation = <T,>(selector: (value: { sequence: number }) => T) => selector({ sequence: 0 })
  render(<ExamsPage t={t} useNavigation={useNavigation as never} useSessions={useSessions as never} useResource={useResource as never} examActions={{ command, generate: vi.fn(), recognize: vi.fn(), image: vi.fn(), pair: vi.fn(), workbookImage }} onMistakes={vi.fn()} onProfile={vi.fn()} />)

  const startButton = await screen.findByRole('button', { name: examEn.continueAnswering })
  await waitFor(() => expect((startButton as HTMLButtonElement).disabled).toBe(false))
  fireEvent.click(startButton)
  await screen.findByText(examEn.wbOralTag)
  expect(screen.queryByText(examEn.wbVisualTag)).toBeNull()
  expect(workbookImage).not.toHaveBeenCalled()
  expect(screen.queryByRole('img', { name: examEn.wbShowScan })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: examEn.wbShowScan }))
  await waitFor(() => expect(workbookImage).toHaveBeenCalledWith(sessionId, 'wp-1', 'ph-1'))
  const scan = await screen.findByRole('img', { name: examEn.wbShowScan })
  expect(scan.getAttribute('src')).toBe('data:image/png;base64,AA==')
  expect(workbookImage).toHaveBeenCalledTimes(1)

  const done = screen.getByRole('button', { name: examEn.wbMarkOralDone })
  fireEvent.click(done)
  await screen.findByRole('button', { name: examEn.wbMarkedDone })
  await waitFor(() => expect(command.mock.calls.some(([, request]) => request.action === 'answer' && request.answer?.questionId === 'q-oral' && request.answer?.response === WORKBOOK_ORAL_DONE_ANSWER)).toBe(true))
  fireEvent.click(screen.getByRole('button', { name: examEn.wbMarkedDone }))
  await waitFor(() => expect(command.mock.calls.some(([, request]) => request.action === 'answer' && request.answer?.questionId === 'q-oral' && request.answer?.response === '')).toBe(true))
})
