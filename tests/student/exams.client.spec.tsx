// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { ExamDraftEditor } from '../../src/student/client/exams-setup.tsx'
import { ExamsPage } from '../../src/student/client/exams-view.tsx'
import { examEn } from '../../src/student/client/exams-copy.ts'
import type { ExamAttemptView, ExamVersion } from '../../src/student/exams/schema.ts'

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
    answers: [{ questionId: 'q1', response: 'big-cat', hintCount: 0, updatedAt: 150 }],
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
    if (address.includes('student-exams')) return { status: 'live', value: { workspaceId: 'ws-1', papers: [], attempts: [reviewAttempt] } }
    return { status: 'live', value: { kind: 'catalog', books: [] } }
  }

  const useNavigation = <T,>(selector: (value: { sequence: number }) => T) => selector({ sequence: 0 })
  render(<ExamsPage t={t} useNavigation={useNavigation as never} useSessions={useSessions as never} useResource={useResource as never} examActions={{ command, generate: vi.fn(), recognize: vi.fn(), image: vi.fn(), pair: vi.fn() }} onMistakes={vi.fn()} onProfile={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: examEn.start }))
  await screen.findByText(examEn.reviewTitle)

  expect(screen.getByText(new RegExp(`${examEn.answerRules}:.*${examEn.ruleIgnorePunctuation}.*${examEn.ruleIgnoreContractions}`))).toBeTruthy()
  const confirmButton = screen.getByRole('button', { name: examEn.confirm }) as HTMLButtonElement
  expect(confirmButton.disabled).toBe(false)

  fireEvent.change(screen.getByLabelText(examEn.response), { target: { value: 'edited answer' } })
  await waitFor(() => expect(confirmButton.disabled).toBe(true))
  expect((screen.getByLabelText(examEn.status) as HTMLSelectElement).value).toBe('pending')
})
