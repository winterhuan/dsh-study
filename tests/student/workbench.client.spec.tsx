// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { LearningSidebar } from '../../src/student/client/workbench.tsx'
import { clearKnowledgeIntent, readKnowledgeIntent, clearKnowledgeSectionIntent, readKnowledgeSectionIntent } from '../../src/student/client/knowledge-intent.ts'
import { requestWorkbenchRoute } from '../../src/student/client/workbench-intent.ts'
import { LearningProfile } from '../../src/student/client/learning-profile.tsx'
import { en } from '../../src/student/client/locales.ts'
import type { LearningProfileView } from '../../src/student/profile/schema.ts'

afterEach(cleanup)
const t = (key: keyof typeof en) => en[key], sessionId = SessionId('main')
const selection = { kind: 'passage' as const, bookId: 'book', lessonId: 'lesson', indexSha256: 'a'.repeat(64) }
const dossier: LearningProfileView = {
  profile: { revision: 1, fields: { name: 'Student', grade: '2', progress: '', goal: '' }, notes: [], lastCourseId: 'course', courseProgress: { course: 'active' } },
  topics: [{ id: 'topic', title: 'Borrowing', lessonTitle: 'Subtraction', subject: 'math', status: 'weak', evidenceCount: 1, latestAt: 1, selection }],
  evidence: [{ id: 'answer', at: 1, sessionId, title: 'Subtraction', question: '43 − 17?', answer: '36', feedback: 'Check tens', recording: false, outcome: 'incorrect', hint: 'unknown', source: 'conversation', selection }],
  total: 1, offset: 0, partial: false, rewards: { settings: { revision: 0, theme: null, startedAt: null, agreement: null }, count: 0, receipts: [], pending: [], pendingTotal: 0, total: 0, offset: 0, agreementProgress: 0 },
}
const lesson = { id: 'course', learnerId: 'student', termId: 'term', title: 'Existing classroom', status: 'ready', createdAt: '2026-12-10T00:00:00Z', updatedAt: '2026-12-10T00:00:00Z', requirement: 'Subtraction' }
const catalog = { kind: 'catalog', books: [{ book: { id: 'book', title: 'Math book', subject: 'math' }, indexState: 'current', pages: [{ id: 'page', status: 'confirmed', hasContent: true }], index: { review: { candidateSha256: selection.indexSha256 }, lessons: [{ id: 'lesson', title: 'Subtraction', pageIds: ['page'], supplemental: false }], concepts: [] }, courses: [{ id: 'course', chapterId: 'lesson', title: 'Existing classroom', state: 'ready' }], audio: [] }] }
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name, exact: true }))
function show(viewData = dossier, lessons: (typeof lesson & { retryable?: boolean })[] = [lesson], pendingTopic = false) {
  const actions = {
    rewardCommand: vi.fn(), startTutoring: vi.fn(async () => {}), submitCourse: vi.fn(async () => {}), notify: vi.fn(),
    openLesson: vi.fn(async () => ({ status: 'opened' })), prepareLesson: vi.fn(async () => {}),
    openKnowledge: vi.fn(), draftTutoring: vi.fn(), profileActions: { update: vi.fn(), openSession: vi.fn(async () => {}) },
  }
  const addresses: string[] = []
  const resource = (address: string) => {
    addresses.push(address)
    if (!address) return { status: 'pending' }
    if (address.includes('student-profile')) {
      if (pendingTopic && address.includes('topicId')) return { status: 'pending' }
      return { status: 'live', value: viewData }
    }
    if (address.includes('student-knowledge')) return { status: 'live', value: catalog }
    if (address.includes('student-mistakes')) return { status: 'live', value: { rows: [] } }
    return { status: 'live', value: { status: 'valid', data: { learnerId: 'student', termId: 'term', catalog: { lessons } } } }
  }
  const props = { sessionId, visible: true, pending: false, running: false, t, useResource: resource, ...actions }
  const view = render(<LearningSidebar {...props} />)
  return { ...actions, addresses, update: (id = sessionId, visible = true) => view.rerender(<LearningSidebar {...props} sessionId={id} visible={visible} />) }
}
it('keeps unrelated answers out of a topic while its evidence is loading', () => {
  show(dossier, [lesson], true)
  click(en.wbProfile)
  click(en.wbEvidence)
  expect(screen.queryByText('43 − 17?')).toBeNull()
  expect(screen.getByLabelText(en.wbProfile).getAttribute('aria-busy')).toBe('true')
})

it('prioritizes explicitly active courses, preserves existing courses, and enters focused practice with source identity', async () => {
  const f = show()
  expect(screen.getByText(en.wbContinue)).toBeTruthy()
  expect(screen.getByText(en.wbTarget)).toBeTruthy()
  expect(screen.getByText(en.wbSelf)).toBeTruthy()
  expect(screen.queryByText(en.wbGenerate)).toBeNull()
  click(en.wbResume)
  await waitFor(() => expect(f.openLesson).toHaveBeenCalledWith(sessionId, 'course'))
  click(en.wbPractice)
  await waitFor(() => expect(f.startTutoring).toHaveBeenCalledWith(sessionId, { ...selection, practice: {} }, expect.any(String)))
  click(en.wbCourses + ' · 1')
  expect(screen.getByText('Existing classroom')).toBeTruthy()
  expect(screen.getByRole('button', { name: en.contentOpenCourse })).toBeTruthy()
})
it('defers modes until a lesson is selected and preserves the generation draft through an existing course visit', async () => {
  const f = show()
  fireEvent.click(screen.getByRole('button', { name: new RegExp(en.wbLibrary) }))
  expect(screen.queryByText(en.wbGenerate)).toBeNull()
  click('Math book'); click('Subtraction')
  fireEvent.click(screen.getByRole('button', { name: new RegExp(en.wbGenerate) }))
  fireEvent.change(screen.getByRole('textbox', { name: en.teachingRequest }), { target: { value: 'Use sticks first' } })
  click('Existing classroom'); click(en.wbBack)
  expect(screen.getByRole('textbox', { name: en.teachingRequest }).value).toBe('Use sticks first')
  click(en.wbSubmitCourse)
  await waitFor(() => expect(f.submitCourse).toHaveBeenCalledOnce())
  expect(f.submitCourse.mock.calls[0]?.[1]).toMatchObject({ mode: 'course', target: { lessonId: 'lesson' }, requirement: 'Use sticks first' })
  expect(f.startTutoring).not.toHaveBeenCalled()
})
it('reuses an uncertain request identity and clears navigation on session changes', async () => {
  const f = show()
  f.startTutoring.mockRejectedValueOnce(new Error('Connection interrupted'))
  click(en.wbPractice)
  await screen.findByRole('alert')
  click(en.wbPractice)
  await waitFor(() => expect(f.startTutoring).toHaveBeenCalledTimes(2))
  expect(f.startTutoring.mock.calls[0]?.[2]).toBe(f.startTutoring.mock.calls[1]?.[2])
  click(en.wbProfile)
  expect(screen.getByRole('tab', { name: en.wbBasic })).toBeTruthy()
  f.update(SessionId('other'))
  expect(screen.queryByRole('tab', { name: en.wbBasic })).toBeNull()
  f.update(SessionId('other'), false)
  expect(f.addresses.slice(-2)).toEqual(['', ''])
})
it('retains drafts while evidence reloads and rejects overwriting a newer profile revision', async () => {
  const actions = { update: vi.fn(async () => ({ ...dossier.profile, revision: 3 })), openSession: vi.fn() }
  const props = { sessionId, data: dossier, available: true, actions, topicId: '', selectTopic: vi.fn(), page: 0, setPage: vi.fn(), practice: vi.fn(), openCourse: vi.fn(), notify: vi.fn(), t }
  const view = render(<LearningProfile {...props} />)
  fireEvent.click(screen.getByRole('tab', { name: en.wbBasic }))
  fireEvent.change(screen.getByRole('textbox', { name: en.wbGoal }), { target: { value: 'Explain tens' } })
  view.rerender(<LearningProfile {...props} data={undefined} available={false} />)
  view.rerender(<LearningProfile {...props} data={{ ...dossier, profile: { ...dossier.profile, revision: 2 } }} />)
  expect(screen.getByRole('textbox', { name: en.wbGoal }).value).toBe('Explain tens')
  expect(screen.getByRole('button', { name: en.wbSave }).disabled).toBe(true)
  click(en.wbRebase); click(en.wbSave)
  await waitFor(() => expect(actions.update).toHaveBeenCalledWith(sessionId, expect.objectContaining({ action: 'save', revision: 2, fields: expect.objectContaining({ goal: 'Explain tens' }) })))
})

it('opens profile reactively from external route intents and steps back from topic evidence before leaving profile', async () => {
  show()
  requestWorkbenchRoute('profile')
  await waitFor(() => expect(screen.getByRole('tab', { name: en.wbTopics })).toBeTruthy())
  fireEvent.click(screen.getByRole('button', { name: /Borrowing/ }))
  expect(screen.getAllByRole('button', { name: en.wbBack })).toHaveLength(1)
  click(en.wbBack)
  expect(screen.getByRole('button', { name: /Borrowing/ })).toBeTruthy()
  expect(screen.getByRole('tab', { name: en.wbTopics })).toBeTruthy()
})

it('shows cold-start onboarding with direct textbook management jump when no confirmed book exists, and reads results directly from the home course card', async () => {
  const openKnowledge = vi.fn()
  const emptyDossier: LearningProfileView = { ...dossier, topics: [] }
  const useEmptyResource = (address: string) => {
    if (!address) return { status: 'pending' }
    if (address.includes('student-profile')) return { status: 'live', value: emptyDossier }
    if (address.includes('student-knowledge')) return { status: 'live', value: { kind: 'catalog', books: [] } }
    return { status: 'live', value: { status: 'valid', data: { learnerId: 'student', termId: 'term', catalog: { lessons: [] } } } }
  }
  render(<LearningSidebar sessionId={sessionId} visible pending={false} running={false} t={t} useResource={useEmptyResource as never} rewardCommand={vi.fn()} startTutoring={vi.fn(async () => {})} submitCourse={vi.fn(async () => {})} notify={vi.fn()} openLesson={vi.fn(async () => ({ status: 'opened' }))} prepareLesson={vi.fn(async () => {})} openKnowledge={openKnowledge} draftTutoring={vi.fn()} profileActions={{ update: vi.fn(), openSession: vi.fn(async () => {}) }} />)
  expect(screen.getByRole('article', { name: en.wbStartTitle })).toBeTruthy()
  click(en.compActOnboarding)
  expect(openKnowledge).toHaveBeenCalledOnce()
  const intent = readKnowledgeSectionIntent()
  expect(intent?.section).toBe('manage')
  if (intent) clearKnowledgeSectionIntent(intent)
  cleanup()

  // Ready course card reads official results in place without leaving Home
  const readResult = vi.fn(async () => ({ cached: false, answers: [{ id: 'a1', question: '43 - 17 = ?', answer: '26', grade: 100, feedback: 'Great job' }] }))
  const draftTutoring = vi.fn()
  const useReadyResource = (address: string) => {
    if (!address) return { status: 'pending' }
    if (address.includes('student-profile')) return { status: 'live', value: dossier }
    if (address.includes('student-knowledge')) return { status: 'live', value: catalog }
    return { status: 'live', value: { status: 'valid', data: { learnerId: 'student', termId: 'term', catalog: { lessons: [lesson] } } } }
  }
  render(<LearningSidebar sessionId={sessionId} visible pending={false} running={false} t={t} useResource={useReadyResource as never} rewardCommand={vi.fn()} startTutoring={vi.fn(async () => {})} submitCourse={vi.fn(async () => {})} notify={vi.fn()} openLesson={vi.fn(async () => ({ status: 'opened' }))} prepareLesson={vi.fn(async () => {})} readResult={readResult} openKnowledge={vi.fn()} draftTutoring={draftTutoring} profileActions={{ update: vi.fn(), openSession: vi.fn(async () => {}) }} />)
  expect(screen.queryByRole('article', { name: en.wbStartTitle })).toBeNull()
  click(en.contentAnswers)
  await screen.findByText('43 - 17 = ?')
  click(en.tutorQuestionAction)
  expect(draftTutoring).toHaveBeenCalledOnce()

  // Sidebar learning mode lists Interactive learning first as recommended
  fireEvent.click(screen.getByRole('button', { name: new RegExp(en.wbLibrary) }))
  click('Math book'); click('Subtraction')
  const modeButtons = screen.getAllByRole('button').map(b => b.textContent ?? '')
  expect(modeButtons.findIndex(text => text.includes(en.wbInteractive))).toBeLessThan(modeButtons.findIndex(text => text.includes(en.wbGenerate)))
})

it('shows profile overview stats, filters topics by focus state, filters records by source/outcome, and supports discarding profile edits', async () => {
  const practice = vi.fn(async () => {})
  const richDossier: LearningProfileView = {
    ...dossier,
    profile: { ...dossier.profile, fields: { name: 'Qiqi', grade: 'Grade 2', progress: 'Unit 8', goal: 'Speak politely' } },
    topics: [
      { id: 't1', title: 'Borrowing', lessonTitle: 'Subtraction', subject: 'math', status: 'weak', evidenceCount: 2, latestAt: 1_700_000_000_000, selection },
      { id: 't2', title: 'Polite requests', lessonTitle: 'Yummy fruit', subject: 'english', status: 'stable', evidenceCount: 3, latestAt: 1_700_000_000_000, selection },
    ],
    evidence: [
      { id: 'e1', at: 1, sessionId, title: 'Subtraction', question: '43 − 17?', answer: '36', feedback: 'Check tens', recording: false, outcome: 'incorrect', hint: 'unknown', source: 'conversation', selection },
      { id: 'e2', at: 2, sessionId, title: 'Quiz 1', question: '2 + 3?', answer: '5', feedback: 'Good', recording: false, outcome: 'correct', hint: 'independent', source: 'exam', selection },
    ],
    total: 2,
  }
  render(<LearningProfile sessionId={sessionId} data={richDossier} available actions={{ update: vi.fn(), openSession: vi.fn(async () => {}) }} topicId="" selectTopic={vi.fn()} page={0} setPage={vi.fn()} practice={practice} openCourse={vi.fn()} notify={vi.fn()} t={t} />)

  // Profile overview hero renders real goal and counts
  const hero = screen.getByRole('region', { name: en.wbProfile })
  expect(within(hero).getByText(/Speak politely/)).toBeTruthy()
  expect(within(hero).getByText(en.wbStatFocus)).toBeTruthy()
  expect(within(hero).getByText(en.wbStatStable)).toBeTruthy()

  // Filter topics to Needs focus -> hides stable topic, supports quick practice directly from card
  fireEvent.click(screen.getByRole('button', { name: en.wbStateFocus }))
  expect(screen.getByText('Borrowing')).toBeTruthy()
  expect(screen.queryByText('Polite requests')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.wbPractice }))
  await waitFor(() => expect(practice).toHaveBeenCalledWith(richDossier.topics[0]))

  // Records tab filters by source and outcome
  fireEvent.click(screen.getByRole('tab', { name: en.wbRecords }))
  expect(screen.getByText('43 − 17?')).toBeTruthy()
  expect(screen.getByText('2 + 3?')).toBeTruthy()
  fireEvent.change(screen.getByLabelText(en.wbRecords), { target: { value: 'exam' } })
  expect(screen.queryByText('43 − 17?')).toBeNull()
  expect(screen.getByText('2 + 3?')).toBeTruthy()

  // Basic tab uses single-line input for name and supports discarding unsaved edits
  fireEvent.click(screen.getByRole('tab', { name: en.wbBasic }))
  const nameInput = screen.getByLabelText(en.wbName) as HTMLInputElement
  expect(nameInput.tagName).toBe('INPUT')
  fireEvent.change(nameInput, { target: { value: 'Changed' } })
  fireEvent.click(screen.getByRole('button', { name: en.wbDiscardChanges }))
  expect(nameInput.value).toBe('Qiqi')
})

it('offers new classrooms newest first alongside the active one and keeps generation actions separate', async () => {
  const f = show(dossier, [lesson, { ...lesson, id: 'old', title: 'Old' }, { ...lesson, id: 'new', title: 'New', createdAt: '2026-12-26T01:00:00Z' },
    { ...lesson, id: 'job', title: 'Job', status: 'generating' }, { ...lesson, id: 'retry', title: 'Retry', status: 'failed', retryable: true }])
  expect(screen.getByText(en.wbContinue)).toBeTruthy()
  fireEvent.click(screen.getAllByRole('button', { name: en.wbStartCourse })[0]!)
  await waitFor(() => expect(f.openLesson).toHaveBeenCalledWith(sessionId, 'new'))
  click(en.openmaicQuery)
  await waitFor(() => expect(f.prepareLesson).toHaveBeenCalledWith(sessionId, 'job', false))
  click(en.contentRetryStep)
  await waitFor(() => expect(f.prepareLesson).toHaveBeenCalledWith(sessionId, 'retry', true))
  expect(f.profileActions.update).not.toHaveBeenCalled()
})
it('keeps completed classrooms available for review only in the catalog', async () => {
  const f = show({ ...dossier, profile: { ...dossier.profile, courseProgress: { course: 'done' } } })
  expect(screen.queryByText('Existing classroom')).toBeNull()
  click(en.wbCourses + ' · 1')
  click(en.wbReplay)
  await waitFor(() => expect(f.openLesson).toHaveBeenCalledWith(sessionId, 'course'))
  expect(f.profileActions.update).not.toHaveBeenCalled()
})
it('finishes the active classroom without marking its lesson or reading official results', async () => {
  const f = show()
  click(en.wbCourseDone)
  await waitFor(() => expect(f.profileActions.update).toHaveBeenCalledWith(sessionId, { action: 'course-progress', id: 'course', state: 'done', revision: 1 }))
  expect(f.openLesson).not.toHaveBeenCalled()
})

it('shows a parent choice alongside focused practice and opens the linked workbook tab', async () => {
  const source = { ...dossier.topics[0]!, textbook: { title: 'Math book', order: 0, remaining: 3, courses: [] } }
  const f = show({ ...dossier, topics: [source], profile: { ...dossier.profile, currentLessons: { math: source.id } } })
  expect(screen.getByText(en.wbPlanTitle)).toBeTruthy()
  expect(screen.getByText(en.wbTarget)).toBeTruthy()
  fireEvent.click(screen.getByText(en.wbSyncRemaining.replace('{n}', '3')))
  expect(f.openKnowledge).toHaveBeenCalledOnce()
  const intent = readKnowledgeIntent()
  expect(intent).toMatchObject({ sessionId, bookId: 'book', lessonId: 'lesson', workbook: true })
  if (intent) clearKnowledgeIntent(intent)
  const section = readKnowledgeSectionIntent()
  if (section) clearKnowledgeSectionIntent(section)
  click(en.wbLessonDone)
  await waitFor(() => expect(f.profileActions.update).toHaveBeenCalledWith(sessionId, { action: 'lesson-progress', subject: 'math', id: source.id, state: 'done', revision: 1 }))
})

it('lets a parent assign a reviewed lesson from personal details and undo the choice', async () => {
  const source = { ...dossier.topics[0]!, textbook: { title: 'Math book', order: 0, remaining: 0, courses: [] } }
  const f = show({ ...dossier, topics: [source] })
  f.profileActions.update.mockResolvedValueOnce({ ...dossier.profile, revision: 2, currentLessons: { math: source.id } })
  click(en.wbProfile)
  fireEvent.click(screen.getByRole('tab', { name: en.wbBasic }))
  fireEvent.change(screen.getByRole('combobox', { name: en.wbLessonPlan }), { target: { value: source.id } })
  click(en.wbSetCurrent)
  await screen.findByRole('option', { name: 'Math book · Borrowing · ' + en.wbAssigned })
  expect(f.profileActions.update).toHaveBeenCalledWith(sessionId, { action: 'lesson-progress', subject: 'math', id: source.id, state: 'active', revision: 1 })
  click(en.wbClearProgress)
  await waitFor(() => expect(f.profileActions.update).toHaveBeenLastCalledWith(sessionId, { action: 'lesson-progress', subject: 'math', id: source.id, state: 'clear', revision: 2 }))
})
