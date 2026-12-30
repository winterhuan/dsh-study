// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { requestKnowledgeSection } from '../../src/student/client/knowledge-intent.ts'
import { KnowledgeHome, LearningSidebar, LearningContentView } from '../../src/student/client/learning-content.tsx'
import { interactiveLessonsView } from '../../src/student/openmaic.ts'
import { tutoringPrompt } from '../../src/student/client/prompts.ts'
import { en } from '../../src/student/client/locales.ts'

afterEach(cleanup)
const t = (key: keyof typeof en) => en[key]
const sessionId = SessionId('content')
const owner = { learnerId: 'child', termId: 'term' }
const scope = { id: 'arrays', description: 'Build arrays', modality: 'performed' as const }
const mini = { id: 'dots', ...owner, subject: 'math' as const, revision: 'v1', goalIds: ['m.mul-meaning'], scope, purpose: 'explanation' as const, contentPath: 'dots.html', contentHash: 'a'.repeat(64), createdAt: 1 }
const lesson = { id: 'class', ...owner, status: 'ready' as const, blockId: 'block', learnerKey: 'key', classroomId: 'stage', title: 'Multiplication lesson', base: 'https://class.test', requirement: 'Teach arrays',
  feedback: { bindingId: 'binding', ...owner, blockId: 'block', goalId: 'm.mul-meaning', familyId: 'family', scope }, createdAt: '2026-01-01T01:00:00Z', updatedAt: '2026-01-01T01:00:00Z' }
const catalog = { ...interactiveLessonsView(undefined, [lesson]), miniLessons: [mini] }
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name, exact: true }))
function show(initial = catalog) {
  const openLesson = vi.fn(async () => ({ status: 'opened' as const, classroomUrl: '' }))
  const pollLesson = vi.fn(async () => ({ checkedAt: 1, result: { status: 'ready' } }))
  const prepareLesson = vi.fn(async () => {})
  const openKnowledge = vi.fn()
  const draftTutoring = vi.fn()
  const readResult = vi.fn(async () => ({ answers: [
    { id: 'snow', question: 'How does snow fall? A. Drop B. Strike C. Float', answer: ['B'], grade: 0, feedback: 'Compare the three verbs.' },
    { id: 'cloud', question: 'How do clouds form?', answer: 'I am unsure', grade: null, feedback: '' },
  ] }))
  const addresses: string[] = [], notify = vi.fn()
  function View({ content = initial, available = true, running = false }) {
    return <LearningContentView sessionId={sessionId} data={{ ...owner, catalog: content }} available={available} working={running} {...{ t, openLesson, prepareLesson, openKnowledge, draftTutoring, readResult, notify }} />
  }
  const { rerender, unmount } = render(<View />)
  return { notify, draftTutoring, readResult, openLesson, pollLesson, prepareLesson, openKnowledge, addresses, unmount, update: (content = initial, available = true, running = false) => rerender(<View {...{ content, available, running }} />) }
}

it('opens retained content directly without daily plans, arrangement controls or completion state', async () => {
  const f = show()
  expect(screen.queryByText(/today|arrange|completed/i)).toBeNull()
  click(en.contentOpenCourse)
  await vi.waitFor(() => expect(f.notify).toHaveBeenCalledWith(en.menuPlaying, true))
  expect(f.openLesson).toHaveBeenCalledWith(sessionId, lesson.id)
  expect(screen.queryByText(mini.scope.description)).toBeNull()
  expect(screen.queryByRole('button', { name: /finish|complete/i })).toBeNull()
})

it('shows newly saved content from the resource stream and keeps it after remount', async () => {
  const f = show({ ...catalog, lessons: [], miniLessons: [] })
  expect(screen.getByText(en.contentEmpty)).toBeTruthy()
  f.update({ ...catalog, lessons: [], miniLessons: [] }, true, true)
  expect(screen.getByRole('status').textContent).toBe(en.contentPreparing)
  f.update(catalog)
  expect(screen.getByText(lesson.title)).toBeTruthy()
  f.unmount()
  show(catalog)
  expect(screen.getByText(lesson.title)).toBeTruthy()
})

it('allows retry on failed courses and opens ready official classrooms', async () => {
  const f = show({ ...catalog, lessons: [
    { ...lesson, id: 'draft', title: 'Draft course', status: 'planned' },
    { ...lesson, id: 'preparing', title: 'Preparing course', status: 'generating' },
    { ...lesson, id: 'unreviewed', title: 'Unreviewed course', purpose: 'full', warning: 'One image failed.' },
    { ...lesson, id: 'failed', title: 'Failed course', status: 'failed', retryable: true },
  ] })
  expect(screen.getByRole('button', { name: en.contentOpenCourse })).toBeTruthy()
  expect(screen.queryByText('Content awaiting review')).toBeNull()
  expect(screen.getByText('One image failed.')).toBeTruthy()
  expect(screen.getByText(en.openmaicFailed)).toBeTruthy()
  fireEvent.click(within(screen.getAllByRole('article')[0]!).getByRole('button', { name: en.contentPrepare }))
  expect(f.prepareLesson).toHaveBeenCalledWith(sessionId, 'draft', false)
  const retry = await screen.findByRole('button', { name: en.contentRetryStep })
  await vi.waitFor(() => expect(retry.disabled).toBe(false))
  fireEvent.click(retry)
  expect(f.prepareLesson).toHaveBeenCalledWith(sessionId, 'failed', true)
  f.update({ ...catalog, lessons: [{ ...lesson, status: 'failed', retryable: false }] })
  expect(screen.getByRole('button', { name: en.contentPrepare }).disabled).toBe(true)
  expect(f.openLesson).not.toHaveBeenCalled()
})

it('preserves courses on playback failure and disables playback when unavailable', async () => {
  const f = show()
  f.openLesson.mockRejectedValueOnce(new Error('Connection unavailable'))
  click(en.contentOpenCourse)
  expect((await screen.findByRole('alert')).textContent).toBe('Connection unavailable')
  expect(screen.getByText(lesson.title)).toBeTruthy()
  f.update(catalog, false)
  expect(screen.getByRole('button', { name: en.contentOpenCourse }).disabled).toBe(true)
})

it('does not show another learner or term and keeps the knowledge library focused on books', () => {
  show({ ...catalog, lessons: [{ ...lesson, learnerId: 'other' }], miniLessons: [{ ...mini, termId: 'old' }] })
  expect(screen.getByText(en.contentEmpty)).toBeTruthy()
  cleanup()
  render(<KnowledgeHome t={t} useSessions={() => [{ id: sessionId, cwd: '/books' }]} useResource={() => ({ status: 'live', value: { profile: { revision: 1, fields: { name: '', grade: '', progress: '', goal: '' }, notes: [], lastCourseId: null }, topics: [], evidence: [], total: 0, offset: 0, partial: false, rewards: { settings: { theme: 'forest', revision: 0, agreement: '' }, stages: [], pendingTotal: 0, receipts: [], totalReceipts: 0, offset: 0 } } })} renderSlot={() => null} />)
  expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual([en.menuShelf, en.menuGraph, en.menuBank, en.menuMistakeShelf, en.menuManageBooks, en.menuReadingShelf])
  expect(screen.queryByText(lesson.title)).toBeNull()
})

it('queries an existing generation job without starting a tutor turn, then prepares the result', async () => {
  const f = show({ ...catalog, lessons: [{ ...lesson, status: 'generating' }] })
  click(en.openmaicQuery)
  expect(f.prepareLesson).toHaveBeenCalledWith(sessionId, lesson.id, false)
  f.update(catalog)
  await screen.findByRole('button', { name: en.contentOpenCourse })
})

it('shows setup guidance instead of loading forever when a workspace has no profile', () => {
  render(<LearningSidebar sessionId={sessionId} visible pending={false} running={false} t={t} useResource={(address: string) => address.includes('student-profile') ? { status: 'pending' } : ({ status: 'live', value: { status: 'missing', versions: [], issues: [] } })} />)
  expect(screen.getByRole('alert').textContent).toBe(en.setupFirst)
  expect(screen.queryByLabelText(en.menuLoading)).toBeNull()
})

it('shows course guidance when only retained problem activities exist', () => {
  show({ ...catalog, lessons: [] })
  expect(screen.getByText(en.contentEmpty)).toBeTruthy()
  expect(screen.queryByText(mini.scope.description)).toBeNull()
  expect(screen.queryByRole('article')).toBeNull()
})

it('opens textbook management from the single navigation tab without duplicating the action', () => {
  const session = SessionId('subject-filter')
  const renderSlot = vi.fn((slot: string) => slot === 'student.knowledge.textbooks' ? <div>Textbook shelf</div> : <div>Mistake shelf</div>)
  const textbookOwner = () => renderSlot.mock.calls.filter(([slot]) => slot === 'student.knowledge.textbooks').at(-1)?.[1]
  render(<KnowledgeHome t={t} useSessions={() => [{ id: session, cwd: '/books' }]} useResource={() => ({ status: 'live' })} renderSlot={renderSlot as never} />)
  expect(textbookOwner()).toMatchObject({ maintenance: false, workspaceSessionId: session })
  expect(screen.queryByRole('button', { name: en.menuManageBooks })).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: en.menuManageBooks }))
  expect(textbookOwner()).toMatchObject({ maintenance: true, workspaceSessionId: session })
  requestKnowledgeSection('mistakes')
  return waitFor(() => expect(screen.getByRole('tab', { name: en.menuMistakeShelf }).getAttribute('aria-selected')).toBe('true'))
})


it('drafts course and question context for the current session without opening or generating a classroom', async () => {
  const f = show()
  click(en.tutorCourseAction)
  expect(f.draftTutoring).toHaveBeenLastCalledWith(sessionId, tutoringPrompt(t, lesson))
  click(en.contentAnswers)
  await screen.findByText('Compare the three verbs.', { exact: false })
  const buttons = screen.getAllByRole('button', { name: en.tutorQuestionAction })
  fireEvent.click(buttons[0]!)
  const prompt = f.draftTutoring.mock.calls.at(-1)![1]
  expect(prompt).toContain('How does snow fall? A. Drop B. Strike C. Float')
  expect(prompt).toContain('Original answer: B')
  expect(prompt).toContain('Official score: 0')
  expect(prompt).toContain('Official feedback: Compare the three verbs.')
  fireEvent.click(buttons[1]!)
  expect(f.draftTutoring.mock.calls.at(-1)![1]).toContain('Official score: Ungraded')
  expect(f.draftTutoring.mock.calls.at(-1)![1]).not.toContain('Official feedback:')
  expect(f.openLesson).not.toHaveBeenCalled()
  expect(f.prepareLesson).not.toHaveBeenCalled()
  f.update(catalog, false)
  expect(screen.getByRole('button', { name: en.tutorCourseAction }).disabled).toBe(true)
})
