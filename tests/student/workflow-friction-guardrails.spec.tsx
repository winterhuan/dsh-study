// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { ExamsPage } from '../../src/student/client/exams-view.tsx'
import { VocabularyPanel } from '../../src/student/client/vocabulary-panel.tsx'
import { examEn } from '../../src/student/client/exams-copy.ts'
import { en as studyEn } from '../../src/student/client/locales.ts'
import type { ExamAttemptView, ExamVersion } from '../../src/student/exams/schema.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { VocabularyEntry } from '../../src/student/types.ts'

afterEach(cleanup)

const sessionId = SessionId('guardrail-session')
const examT = (key: keyof typeof examEn) => examEn[key]
const studyT = (key: keyof typeof studyEn) => studyEn[key]

const draftVersion: ExamVersion = {
  paperId: 'paper-guard',
  title: 'Unit 1 Quick Check',
  subject: 'english',
  bookId: 'en-book',
  scopeTitle: 'Unit 1',
  totalPoints: 20,
  firstMode: 'paper',
  rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
  questions: [
    {
      id: 'q1', kind: 'short-answer', prompt: 'Spell apple.', options: [],
      acceptedAnswers: ['apple'], rubric: 'Exact spelling.', maxPoints: 10,
      concepts: [{ bookId: 'en-book', lessonId: 'l1', conceptId: 'c1', conceptTitle: 'Fruit', indexSha256: 'a'.repeat(64) }],
    },
    {
      id: 'q2', kind: 'short-answer', prompt: 'Spell pear.', options: [],
      acceptedAnswers: ['pear'], rubric: 'Exact spelling.', maxPoints: 10,
      concepts: [{ bookId: 'en-book', lessonId: 'l1', conceptId: 'c1', conceptTitle: 'Fruit', indexSha256: 'a'.repeat(64) }],
    },
  ],
}

it('saves and starts directly from the student preview tab and deduplicates per-question exam image RPCs', async () => {
  const paperAttempt: ExamAttemptView = {
    id: 'att-paper', code: 'PAP1', paperId: 'paper-guard', versionId: 'v1', versionNumber: 1,
    title: draftVersion.title, subject: 'english', scopeTitle: 'Unit 1', mode: 'paper', state: 'review',
    startedAt: Date.now(), submittedAt: null, expectedPageCount: 1, hintedQuestionIds: [], answers: [],
    review: [
      { questionId: 'q1', response: 'apple', status: 'correct', score: 10, reason: '' },
      { questionId: 'q2', response: 'pear', status: 'correct', score: 10, reason: '' },
    ],
    photos: [{ id: 'ph-1', pageNumber: 1, sha256: 'b'.repeat(64), mediaType: 'image/png', state: 'selected', createdAt: Date.now() }],
    rowRevision: 1,
  }

  // 1. The paper can be saved and started directly while viewing the Student Preview tab
  const command1 = vi.fn(async (_id, request) => {
    if (request.action === 'get-version') return { paperId: 'paper-guard', versionId: 'v1', versionNumber: 1, sealed: false, version: draftVersion, revision: 1 }
    if (request.action === 'save-draft') return { paperId: 'paper-guard', versionId: 'v1', versionNumber: 1, sealed: false, version: draftVersion, revision: 2 }
    if (request.action === 'start') return paperAttempt
    return paperAttempt
  })
  const session = { id: sessionId, cwd: '/workspace/study', projectionValues: { agentPreset: 'student' } }
  const useSessions = (selector: (state: { ids: typeof sessionId[]; byId: Record<string, typeof session> }) => unknown) => selector({ ids: [sessionId], byId: { [sessionId]: session } })
  const useResource1 = (address: string) => address.includes('student-exams')
    ? { status: 'live', value: { workspaceId: 'ws-1', attempts: [], papers: [{ id: 'paper-guard', title: draftVersion.title, subject: 'english', bookId: 'en-book', versionId: 'v1', versionNumber: 1, sealed: false, questionCount: 2, totalPoints: 20 }] } }
    : { status: 'live', value: { kind: 'catalog', books: [] } }
  const useNavigation = <T,>(selector: (value: { sequence: number }) => T) => selector({ sequence: 0 })

  render(<ExamsPage t={examT} useNavigation={useNavigation as never} useSessions={useSessions as never} useResource={useResource1 as never} examActions={{ command: command1, generate: vi.fn(), recognize: vi.fn(), image: vi.fn(), pair: vi.fn() }} onMistakes={vi.fn()} onProfile={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: examEn.edit }))
  await screen.findByText(examEn.answerGuide)
  fireEvent.click(screen.getByRole('tab', { name: examEn.studentPaper }))
  await screen.findByText(examEn.studentPrint)
  expect(screen.queryByRole('button', { name: /seal|new version/i })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: examEn.startPaper }))
  await screen.findByText(examEn.printHelp)
  const actions = command1.mock.calls.map(([, request]) => request.action)
  expect(actions.indexOf('save-draft')).toBeGreaterThanOrEqual(0)
  expect(actions.indexOf('start')).toBeGreaterThan(actions.indexOf('save-draft'))
  expect(actions).not.toContain('seal')
  expect(actions).not.toContain('new-version')

  cleanup()

  // 2. Paper review with 1 page + 2 questions (3 mounted ExamImage instances) calls actions.image only ONCE
  const image = vi.fn(async () => ({ data: 'AAAA', mediaType: 'image/png' }))
  const command2 = vi.fn(async (_id, request) => {
    if (request.action === 'get-attempt') return paperAttempt
    if (request.action === 'get-version') return { paperId: 'paper-guard', versionId: 'v1', versionNumber: 1, sealed: false, version: draftVersion, revision: 3 }
    return paperAttempt
  })
  const useResource2 = (address: string) => address.includes('student-exams')
    ? { status: 'live', value: { workspaceId: 'ws-1', attempts: [paperAttempt], papers: [] } }
    : { status: 'live', value: { kind: 'catalog', books: [] } }

  render(<ExamsPage t={examT} useNavigation={useNavigation as never} useSessions={useSessions as never} useResource={useResource2 as never} examActions={{ command: command2, generate: vi.fn(), recognize: vi.fn(), image, pair: vi.fn() }} onMistakes={vi.fn()} onProfile={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: examEn.manualReview }))
  await screen.findByText(examEn.reviewTitle)
  await waitFor(() => expect(image).toHaveBeenCalledTimes(1))
})

it('renders vocabulary panel progressively with 1-click single-word practice and top-placed batch bar', async () => {
  const indexSha = 'a'.repeat(64)
  const book = {
    book: { format: 1, id: 'en-book', title: 'English 3A', subject: 'english', revision: 1, expectedPages: 1 },
    pages: [{ id: 'p1', position: 1, printedPage: '1', status: 'confirmed', hasContent: true, contentSha256: 'b'.repeat(64), revision: 1 }],
    indexState: 'current',
    index: {
      format: 1, bookId: 'en-book', pages: [],
      lessons: [{ id: 'l1', unit: 'U1', title: 'Animals', pageIds: ['p1'], supplemental: false }],
      concepts: [],
      review: { model: 'fixture', candidateSha256: indexSha, at: '2026-12-23T00:00:00Z', requests: [], minimumScore: 1, threshold: 0.7 },
    },
  } as KnowledgeBook

  const entries: VocabularyEntry[] = Array.from({ length: 35 }, (_, i) => ({
    id: `w${i}`, revision: 1, term: `cat${i}`, meaning: `meaning ${i}`, reading: '', note: '',
    createdAt: Date.now() - i * 1000, updatedAt: Date.now() - i * 1000,
    sources: [{ bookId: 'en-book', lessonId: 'l1', pageId: 'p1', indexSha256: indexSha, contentSha256: 'b'.repeat(64), sentence: '' }],
  }))
  const startTutoring = vi.fn(async () => {})
  const actions = { command: vi.fn(async () => ({ entries })) }
  const useResource = () => ({ status: 'live', value: { kind: 'catalog', books: [book] } })

  render(<VocabularyPanel
    sessionId={sessionId}
    visible
    active
    useResource={useResource as never}
    actions={actions as never}
    states={{}}
    startTutoring={startTutoring}
    notify={vi.fn()}
    t={studyT}
  />)

  // Progressive pagination: renders 30 of 35 initially with Show more button
  await screen.findByText('cat0')
  expect(screen.queryByText('cat34')).toBeNull()
  expect(screen.getByRole('button', { name: `${studyEn.listShowMore} · 30/35` })).toBeTruthy()

  // 1-click single-word practice directly on card
  const practiceButtons = screen.getAllByRole('button', { name: studyEn.practiceOne })
  fireEvent.click(practiceButtons[0]!)
  await waitFor(() => expect(startTutoring).toHaveBeenCalledTimes(1))
  expect(startTutoring.mock.calls[0]?.[1]).toMatchObject({ kind: 'vocabulary', entryIds: ['w0'] })
})
