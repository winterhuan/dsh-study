// @vitest-environment jsdom
import { StrictMode, type ComponentProps } from 'react'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { LearningSidebar } from '../../src/student/client/workbench.tsx'
import { LearningProfile } from '../../src/student/client/learning-profile.tsx'
import { RecitationPractice } from '../../src/student/client/recitation-practice.tsx'
import { TutoringAnswerForm } from '../../src/student/client/tutoring-answer.tsx'
import { deriveCompanionGuide } from '../../src/student/client/companion/companion-guide.ts'
import { readListeningResume, saveListeningResume } from '../../src/student/client/listening-resume.ts'
import { readRecitationResume, saveRecitationResume } from '../../src/student/client/recitation-resume.ts'
import { TeachingAids } from '../../src/student/client/teaching-aids.tsx'
import { MistakePanel } from '../../src/student/client/mistakes-view.tsx'
import { KnowledgeContent } from '../../src/student/client/knowledge/library.tsx'
import { en } from '../../src/student/client/locales.ts'
import { en as mistakeEn } from '../../src/student/client/mistakes-copy.ts'
import { en as knowledgeEn } from '../../src/student/client/knowledge/copy.ts'
import type { LearningProfileView } from '../../src/student/profile/schema.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'

afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks() })

const t = (key: keyof typeof en) => en[key]
const mt = (key: keyof typeof mistakeEn) => mistakeEn[key]
const kt = (key: keyof typeof knowledgeEn) => knowledgeEn[key]
const s1 = SessionId('session-1')
const s2 = SessionId('session-2')
const hashA = 'a'.repeat(64)

it('prioritizes onboarding and active learning tasks ahead of pending rewards in companion guidance', () => {
  expect(deriveCompanionGuide({
    working: false, listening: false, speaking: false, pendingRewards: 3, showOnboarding: true,
    inProgressExamTitle: 'Quiz 1', resumeListeningSentence: 2, recommendedTopicTitle: 'Topic', readyCourseTitle: 'Course',
  }, t).action?.kind).toBe('onboarding')

  expect(deriveCompanionGuide({
    working: false, listening: false, speaking: false, pendingRewards: 3, showOnboarding: false,
    inProgressExamTitle: 'Quiz 1', resumeListeningSentence: 2, recommendedTopicTitle: 'Topic', readyCourseTitle: 'Course',
  }, t).action?.kind).toBe('exam')

  expect(deriveCompanionGuide({
    working: false, listening: false, speaking: false, pendingRewards: 3, showOnboarding: false,
    resumeListeningSentence: 2, resumeRecitationSentence: 4, recommendedTopicTitle: 'Topic', readyCourseTitle: 'Course',
  }, t).action?.kind).toBe('listening')

  expect(deriveCompanionGuide({
    working: false, listening: false, speaking: false, pendingRewards: 3, showOnboarding: false,
    resumeRecitationSentence: 4, recommendedTopicTitle: 'Topic', readyCourseTitle: 'Course',
  }, t).action?.kind).toBe('recitation')

  expect(deriveCompanionGuide({
    working: false, listening: false, speaking: false, pendingRewards: 3, showOnboarding: false,
  }, t).action?.kind).toBe('rewards')
})

it('persists listening and recitation resume across sessions and clears automatically upon completion', () => {
  const recording = { workspace: '/one', sessionId: s1, bookId: 'b1', lessonId: 'l1', indexSha256: hashA, audioId: 'a1', sha256: hashA, title: 'Dialogue', revision: 1, index: 2, total: 5, completedCount: 2, updatedAt: 100 }
  saveListeningResume(recording)
  expect(readListeningResume(s2, '/one')?.index).toBe(2)
  expect(readListeningResume(s2, '/two')).toBeUndefined()
  expect(readListeningResume(s2)).toBeUndefined()
  saveListeningResume({ ...recording, workspace: '/two', sessionId: s2 })
  saveListeningResume({ ...recording, completedCount: 5 })
  expect(readListeningResume(s1, '/one')).toBeUndefined()
  expect(readListeningResume(s2, '/two')?.index).toBe(2)

  const recitation = { workspace: '/one', sessionId: s1, bookId: 'b1', lessonId: 'l1', indexSha256: hashA, contentSha256: hashA, title: 'Poem', index: 3, maskMode: 'clue' as const, total: 4, completedCount: 2, updatedAt: 100 }
  saveRecitationResume(recitation)
  expect(readRecitationResume(s2, '/one')).toMatchObject({ index: 3, maskMode: 'clue' })
  expect(readRecitationResume(s2, '/two')).toBeUndefined()
  saveRecitationResume({ ...recitation, sessionId: s2, completedCount: 4 })
  expect(readRecitationResume(s1, '/one')).toBeUndefined()
})

it('distinguishes unsaved assessments from recorded unknown outcomes, drafts recovery in original session, and renders Parent Overview', async () => {
  const openSession = vi.fn(async () => {})
  const draftTutoring = vi.fn()
  const openExamAttempt = vi.fn()
  const openKnowledgeLesson = vi.fn()
  const openMistakes = vi.fn()
  const openManageBooks = vi.fn()

  const dossier: LearningProfileView = {
    profile: { revision: 1, fields: { name: 'Leo', grade: 'Grade 3', progress: 'Unit 2', goal: 'Fluency' }, notes: [], lastCourseId: null },
    topics: [],
    evidence: [
      { id: `${s1}/att-unsaved`, at: 200, sessionId: s1, title: 'Unit 1', question: 'Q1', answer: 'blue', feedback: 'Feedback failed', recording: false, source: 'conversation', outcome: 'unknown', hint: 'unknown', assessed: false, selection: { kind: 'passage', bookId: 'b1', lessonId: 'l1', indexSha256: hashA } },
      { id: `${s1}/att-audio`, at: 100, sessionId: s1, title: 'Unit 1 Audio', question: 'S1', answer: '', feedback: 'Recorded', recording: true, source: 'conversation', outcome: 'unknown', hint: 'unknown', assessed: true },
    ],
    total: 2, offset: 0, partial: false, unassessedCount: 1,
    rewards: { settings: { revision: 0, theme: null, startedAt: null, agreement: null }, count: 0, receipts: [], pending: [], pendingTotal: 0, total: 0, offset: 0, agreementProgress: 0 },
    examSummary: { inProgress: [], awaitingReview: [{ attemptId: 'ex-1', code: 'AB12', title: 'Unit 1 Quiz', subject: 'english', mode: 'paper', state: 'review', sourceSessionId: s1, startedAt: 10 }] },
    parentOverview: {
      awaitingExams: 1, openMistakeBatches: 1, unconfirmedMistakes: 2, pendingTextbookPages: 3, pendingAudioTranscripts: 1, unassessedAttempts: 1,
      pendingAudio: [{ bookId: 'b1', bookTitle: 'English 3A', lessonId: 'l1', lessonTitle: 'Unit 1', audioId: 'aud-1', title: 'Track 1', state: 'none' }],
    },
  }

  const setFilters = vi.fn(), setPage = vi.fn()
  render(<LearningProfile
    setFilters={setFilters}
    sessionId={s2}
    data={dossier}
    available
    actions={{ update: vi.fn(), openSession, recoverAssessment: draftTutoring }}
    topicId=""
    selectTopic={vi.fn()}
    page={0}
    setPage={setPage}
    practice={vi.fn(async () => {})}
    openCourse={vi.fn()}
    openExamAttempt={openExamAttempt}
    openMistakes={openMistakes}
    openManageBooks={openManageBooks}
    openKnowledgeLesson={openKnowledgeLesson}
    notify={vi.fn()}
    t={t}
  />)

  // Records tab separates "Assessment not saved" from "Recorded · needs verification" and drafts recovery.
  fireEvent.click(screen.getByRole('tab', { name: en.wbRecords }))
  expect(screen.getAllByText(en.wbUnassessedPending).length).toBeGreaterThan(0)
  expect(screen.getAllByText(en.wbVerifiedUnknown).length).toBeGreaterThan(0)
  fireEvent.click(screen.getByRole('button', { name: en.wbRecoverAssessment }))
  await waitFor(() => expect(draftTutoring).toHaveBeenCalledWith(s1, en.wbRecoverAssessmentPrompt.replace('{id}', 'att-unsaved')))
  fireEvent.change(screen.getByRole('combobox', { name: en.wbTopics }), { target: { value: 'unknown' } })
  expect(screen.queryByText('Q1')).toBeNull()
  fireEvent.change(screen.getByRole('combobox', { name: en.wbRecords }), { target: { value: 'exam' } })

  // Parent overview tab aggregates all todos and triggers direct jumps.
  fireEvent.click(screen.getByRole('tab', { name: en.wbParentTab }))
  fireEvent.click(screen.getByRole('button', { name: en.wbExamReview }))
  expect(openExamAttempt).toHaveBeenCalledWith(s1, 'ex-1')
  fireEvent.click(screen.getByRole('button', { name: en.wbParentGoMistakes }))
  expect(openMistakes).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: en.wbParentGoBooks }))
  expect(openManageBooks).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: en.wbParentGoAudio }))
  expect(openKnowledgeLesson).toHaveBeenCalledWith(s2, 'b1', 'l1', 'aud-1')
  fireEvent.click(screen.getByRole('button', { name: en.wbParentGoRecords }))
  expect(setFilters).toHaveBeenLastCalledWith({ unassessedOnly: true })
  expect(setPage).toHaveBeenLastCalledWith(0)
  expect(screen.getByText('Q1')).toBeTruthy()
})

it('renders session summary, exam todos, classroom sync reminder, recent activities and school-progress suggestion on workbench home', async () => {
  const openExamAttempt = vi.fn()
  const openSession = vi.fn(async () => {})
  const startTutoring = vi.fn(async () => {})
  const selection = { kind: 'passage' as const, bookId: 'b1', lessonId: 'l2', indexSha256: hashA }
  const dossier: LearningProfileView = {
    profile: { revision: 1, fields: { name: 'Leo', grade: 'Grade 3', progress: 'Unit 2 Animals', goal: '' }, notes: [], lastCourseId: 'c1', courseProgress: { c1: 'active' }, courseOpenedAt: { c1: 500 }, courseSyncedAt: { c1: 100 } },
    topics: [{ id: 't2', title: 'Unit 2 Animals', lessonTitle: 'Unit 2 Animals', subject: 'english', status: 'unknown', evidenceCount: 0, latestAt: null, selection }],
    evidence: [{ id: `${s1}/e1`, at: 100, sessionId: s1, title: 'Unit 1', question: 'Q1', answer: 'A', feedback: 'Good', recording: false, source: 'conversation', outcome: 'correct', hint: 'independent', assessed: true }],
    total: 1, offset: 0, partial: false,
    sessionSummary: { total: 31, independent: 1, assisted: 0, incorrect: 0, pending: 30 },
    rewards: { settings: { revision: 0, theme: null, startedAt: null, agreement: null }, count: 0, receipts: [], pending: [], pendingTotal: 0, total: 0, offset: 0, agreementProgress: 0 },
    examSummary: {
      inProgress: [{ attemptId: 'ex-in', code: 'Q1', title: 'Midterm Quiz', subject: 'math', mode: 'online', state: 'in-progress', sourceSessionId: s1, startedAt: 10 }],
      awaitingReview: [],
    },
    recentActivities: [{ id: `${s1}/act-1`, sessionId: s1, at: 300, title: 'Unit 1 Listening', hasAttempt: false }],
  }
  const lesson = { id: 'c1', learnerId: 'l1', termId: 't1', title: 'Unit 1 Classroom', status: 'ready', createdAt: '2026-12-10T00:00:00Z', updatedAt: '2026-12-10T00:00:00Z', requirement: '' }
  const useResource = (address: string) => {
    if (!address) return { status: 'pending' }
    if (address.includes('student-profile')) return { status: 'live', value: dossier }
    return { status: 'live', value: { status: 'valid', data: { learnerId: 'l1', termId: 't1', catalog: { lessons: [lesson] } } } }
  }

  render(<LearningSidebar
    workspace="/one"
    sessionId={s1}
    visible
    pending={false}
    running={false}
    t={t}
    useResource={useResource as never}
    rewardCommand={vi.fn()}
    startTutoring={startTutoring}
    submitCourse={vi.fn(async () => {})}
    notify={vi.fn()}
    openLesson={vi.fn(async () => ({ status: 'opened' as const, classroomUrl: 'http://localhost' }))}
    prepareLesson={vi.fn(async () => {})}
    openKnowledge={vi.fn()}
    openExamAttempt={openExamAttempt}
    draftTutoring={vi.fn()}
    profileActions={{ update: vi.fn(), openSession }}
  />)

  // Session summary lives in Parent view so learner Today stays uncluttered
  expect(screen.queryByRole('article', { name: en.wbSessionSummaryTitle })).toBeNull()
  const recording = { sessionId: s2, workspace: '/one', bookId: 'b1', lessonId: 'l1', indexSha256: hashA, audioId: 'a1', sha256: hashA, title: 'Dialogue', revision: 1, index: 2, total: 5, completedCount: 2, updatedAt: 100 }
  act(() => saveListeningResume(recording))
  expect(screen.getByText('Dialogue')).toBeTruthy()
  act(() => saveListeningResume({ ...recording, completedCount: 5 }))
  expect(screen.queryByText('Dialogue')).toBeNull()
  expect(screen.getByText(en.wbCourseResultsPending)).toBeTruthy()
  expect(screen.getByText('Unit 2 Animals')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: en.compActExam }))
  expect(openExamAttempt).toHaveBeenCalledWith(s1, 'ex-in')

  fireEvent.click(screen.getByRole('button', { name: en.wbOpenSession }))
  await waitFor(() => expect(openSession).toHaveBeenCalledWith(s1))

  fireEvent.click(screen.getByRole('button', { name: en.wbStartLessonAction }))
  await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(s1, selection, expect.any(String)))
  fireEvent.click(screen.getByRole('button', { name: en.wbProfile }))
  expect(screen.getByRole('article', { name: en.wbSessionSummaryTitle }).textContent).toContain('31 submitted')
  fireEvent.click(screen.getByRole('button', { name: en.wbRecords }))
  expect(screen.getByRole('tab', { name: en.wbRecords }).getAttribute('aria-selected')).toBe('true')
})

it('offers a collapsed formal-answer form on plain-text follow-up turns without teaching aids', async () => {
  const submit = vi.fn(async () => {})
  const snapshot = {
    order: ['start', 'step-1'],
    locations: { getTurn: () => ['step-1'] },
    nodes: new Map<string, object>([['step-1', { kind: 'assistant-step', data: { status: 'settled', blocks: [{ kind: 'text', text: 'Ready?' }] } }]]),
  }
  const props = { turn: { turn: 3 }, sessionId: s1, useSessions: () => 'student', useChat: () => snapshot, t, submit } as ComponentProps<typeof TeachingAids>
  const view = render(<TeachingAids {...props} />)
  expect(screen.queryByRole('button', { name: en.tutoringOpenAnswer })).toBeNull()
  snapshot.nodes.set('start', { kind: 'user', data: { source: { studentLearning: { material: { selection: { kind: 'passage' } } } } } })
  view.rerender(<TeachingAids {...props} />)
  expect(screen.queryByLabelText(en.tutoringAnswer)).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: en.tutoringOpenAnswer }))
  fireEvent.change(screen.getByLabelText(en.tutoringAnswer), { target: { value: 'Three equal groups.' } })
  snapshot.nodes.set('step-1', { kind: 'assistant-step', data: { status: 'settled', blocks: [{ kind: 'text', text: 'Why do we use multiplication here?' }] } })
  view.rerender(<TeachingAids {...props} />)
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await waitFor(() => expect(submit).toHaveBeenCalledWith(s1, { source: { kind: 'turn', turnId: 'turn-3', question: 'Why do we use multiplication here?' }, answer: 'Three equal groups.' }, expect.any(String)))
})

it('displays derived mistake consolidation stages and filters by stage in MistakePanel', () => {
  const catalogSnap = { status: 'live', value: { kind: 'catalog', books: [] } }
  const mistakeSnap = {
    status: 'live',
    value: {
      workspaceId: 'w1', cursor: 2, more: false,
      rows: [
        { key: 'batch/b1', revision: 1, operationId: 'op1', value: { id: 'b1', title: 'Math Test', subject: 'math', date: '2026-12-10', closed: true, pages: [] } },
        { key: 'question/m1', revision: 1, operationId: 'op2', value: { id: 'm1', batchId: 'b1', number: '1', stem: '23 + 19 = ?', answer: '32', reference: '42', note: '', judgment: 'wrong', grading: 'parent', confirmed: true, errorTags: [], regions: [], examSource: { paperId: 'p', versionId: 'v', attemptId: 'b1', questionId: 'q1', photos: [] }, links: [] } },
        { key: 'question/m2', revision: 1, operationId: 'op3', value: { id: 'm2', batchId: 'b1', number: '2', stem: '50 - 18 = ?', answer: '42', reference: '32', note: '', judgment: 'wrong', grading: 'parent', confirmed: true, errorTags: [], regions: [], examSource: { paperId: 'p', versionId: 'v', attemptId: 'b1', questionId: 'q2', photos: [] }, links: [] } },
      ],
    },
  }
  const useResource = (address: string) => address.includes('student-knowledge') ? catalogSnap : mistakeSnap
  render(<MistakePanel
    sessionId={s1}
    active
    mistakeStates={{ m1: 'stable', m2: 'weak' }}
    useResource={useResource as never}
    t={mt}
    mistakeActions={() => ({ openSession: vi.fn(async () => {}), command: vi.fn(async () => ({ workspaceId: 'w1', rows: [], cursor: 0, more: false })), notify: vi.fn() })}
  />)
  expect(screen.getAllByText(mistakeEn.stageConsolidated).length).toBeGreaterThan(0)
  expect(screen.getAllByText(mistakeEn.stageCorrect).length).toBeGreaterThan(0)
  fireEvent.change(screen.getByLabelText(mistakeEn.stageFilter), { target: { value: 'consolidated' } })
  expect(screen.getByText('23 + 19 = ?')).toBeTruthy()
  expect(screen.queryByText('50 - 18 = ?')).toBeNull()
})

it('lists pending transcripts and reopens the same editor under StrictMode', async () => {
  const book = {
    book: { id: 'b1', title: 'English 3A', subject: 'english', enabled: true },
    pages: [{ id: 'p1', position: 1, status: 'confirmed', hasContent: true, revision: 1, sha256: hashA }],
    indexState: 'current',
    index: { review: { candidateSha256: hashA }, lessons: [{ id: 'l1', unit: 'Unit 1', title: 'Colors', pageIds: ['p1'], supplemental: false }], concepts: [] },
    audio: [{ id: 'aud-1', bookId: 'b1', lessonId: 'l1', pageIds: ['p1'], title: 'Track 1', description: '', filename: 't1.mp3', mediaType: 'audio/mpeg', duration: 20, sha256: hashA, createdAt: 1 }],
    transcripts: { 'aud-1': { state: 'draft', segments: 2 } },
  } as KnowledgeBook

  const transcript = vi.fn(async () => null)
  const show = (sequence?: number) => <StrictMode><KnowledgeContent
    focus={sequence ? { bookId: 'b1', lessonId: 'l1', audioId: 'aud-1', sequence } : undefined}
    books={[book]}
    sessionId={s1}
    refresh={0}
    retry={vi.fn()}
    useResource={() => ({ status: 'live', value: { kind: 'page', markdown: 'Hello colors', images: {} } }) as never}
    audioActions={{ upload: vi.fn(async () => {}), remove: vi.fn(async () => {}), notify: vi.fn(), transcript }}
    t={kt}
  /></StrictMode>
  const view = render(show())

  expect(screen.getByText(knowledgeEn.pendingAudioTitle.replace('{n}', '1'))).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: knowledgeEn.pendingAudioOpen }))
  expect(screen.getByText(knowledgeEn.audioManageDone)).toBeTruthy()
  expect(transcript).toHaveBeenCalledWith(s1, expect.objectContaining({ action: 'read', audioId: 'aud-1' }), expect.any(AbortSignal))
  expect(await screen.findByLabelText(knowledgeEn.audioTranscriptFormat)).toBeTruthy()
  expect(transcript.mock.calls.filter(call => !call[2]?.aborted)).toHaveLength(1)
  fireEvent.click(screen.getByRole('button', { name: knowledgeEn.audioCancel }))
  view.rerender(show(1))
  expect(await screen.findByLabelText(knowledgeEn.audioTranscriptFormat)).toBeTruthy()
})

it('completes whole-passage recitation resume, preserves sentence scope on resume, and hydrates late resume props', async () => {
  const segments = [
    { id: 's1', text: '床前明月光，' },
    { id: 's2', text: '疑是地上霜。' },
  ]
  const submit = vi.fn(async () => {})
  const onResume = vi.fn()

  // Upper-grade default is whole-passage mode; submitting must mark all segments completed so resume clears.
  const first = render(<RecitationPractice
    title="静夜思"
    segments={segments}
    requestId="rec-1"
    contentSha256={hashA}
    learnerGrade="五年级"
    onResume={onResume}
    submit={submit}
    t={t}
  />)
  expect(screen.getByRole('button', { name: en.reciteScopeWhole }).getAttribute('aria-pressed')).toBe('true')
  fireEvent.change(screen.getByLabelText(en.reciteWriteInput), { target: { value: '床前明月光，疑是地上霜。' } })
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await waitFor(() => expect(onResume).toHaveBeenLastCalledWith(expect.objectContaining({
    total: 2,
    completedCount: 2,
    completed: ['s1', 's2'],
  })))
  first.unmount()

  // Resuming sentence 2 for an upper-grade learner keeps sentence scope rather than jumping to whole-passage mode.
  const resumed = render(<RecitationPractice
    title="静夜思"
    segments={segments}
    requestId="rec-2"
    contentSha256={hashA}
    learnerGrade="五年级"
    resumeIndex={1}
    resumeCompleted={['s1']}
    resumeMaskMode="clue"
    submit={submit}
    t={t}
  />)
  expect(screen.getByRole('button', { name: en.reciteScopeSentence }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText(en.listeningProgress.replace('{n}', '2').replace('{total}', '2'))).toBeTruthy()
  resumed.unmount()

  // Late-arriving resume props (e.g. after async workspace hydration) restore sentence position and mask before user interaction.
  const late = render(<RecitationPractice
    title="静夜思"
    segments={segments}
    requestId="rec-3"
    contentSha256={hashA}
    learnerGrade="五年级"
    submit={submit}
    t={t}
  />)
  late.rerender(<RecitationPractice
    title="静夜思"
    segments={segments}
    requestId="rec-3"
    contentSha256={hashA}
    learnerGrade="五年级"
    resumeIndex={1}
    resumeCompleted={['s1']}
    resumeMaskMode="clue"
    submit={submit}
    t={t}
  />)
  expect(screen.getByRole('button', { name: en.reciteScopeSentence }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByRole('button', { name: en.reciteMaskClue }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText(en.listeningProgress.replace('{n}', '2').replace('{total}', '2'))).toBeTruthy()
})

it('preserves unfiltered total in profile hero and clears host filters when clicking Show all records', () => {
  const setFilters = vi.fn(), selectTopic = vi.fn(), setPage = vi.fn()
  const dossier: LearningProfileView = {
    profile: { revision: 1, fields: { name: 'Leo', grade: 'Grade 3', progress: '', goal: '' }, notes: [], lastCourseId: null },
    topics: [{ id: 't1', title: 'Unit 1', lessonTitle: 'Unit 1', subject: 'english', status: 'weak', evidenceCount: 1, latestAt: 100, selection: { kind: 'audio', bookId: 'b1', lessonId: 'l1', indexSha256: hashA, audioId: 'a1', sha256: hashA }, activityKind: 'listening' }],
    evidence: [],
    total: 0,
    allEvidenceTotal: 12,
    offset: 0,
    partial: false,
    rewards: { settings: { revision: 0, theme: null, startedAt: null, agreement: null }, count: 0, receipts: [], pending: [], pendingTotal: 0, total: 0, offset: 0, agreementProgress: 0 },
  }
  render(<LearningProfile
    sessionId={s1}
    data={dossier}
    available
    actions={{ update: vi.fn(), openSession: vi.fn(async () => {}) }}
    topicId="t1"
    selectTopic={selectTopic}
    page={0}
    setPage={setPage}
    setFilters={setFilters}
    practice={vi.fn(async () => {})}
    openCourse={vi.fn()}
    notify={vi.fn()}
    t={t}
  />)
  expect(screen.getByText('12')).toBeTruthy()
  expect(screen.getByText(new RegExp(en.wbActListening))).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.wbShowAllRecords }))
  expect(selectTopic).toHaveBeenCalledWith('')
  expect(setFilters).toHaveBeenLastCalledWith({})
  expect(setPage).toHaveBeenLastCalledWith(0)
})

it('clears a rejected frame targetId so the learner can still submit manually', async () => {
  const submit = vi.fn()
    .mockRejectedValueOnce(new Error('作答目标不在本次练习中，请核对题目后重试'))
    .mockResolvedValueOnce(undefined)
  render(<TutoringAnswerForm callId="call-bad-target" defaultCollapsed autoSubmitFromFrame submit={submit} t={t}>
    <iframe title="aid" data-openmaic-call="call-bad-target" />
  </TutoringAnswerForm>)
  const frame = document.querySelector('iframe[data-openmaic-call="call-bad-target"]') as HTMLIFrameElement
  act(() => {
    window.dispatchEvent(new MessageEvent('message', {
      source: frame.contentWindow,
      data: { type: 'dsh-openmaic:answer', token: 'call-bad-target', question: 'Q1', answer: '42', targetId: 'forged-id' },
    }))
  })
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('作答目标'))
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await waitFor(() => expect(submit).toHaveBeenCalledTimes(2))
  expect(submit.mock.calls[1]?.[0]).toEqual({ source: { kind: 'aid', callId: 'call-bad-target', question: 'Q1' }, answer: '42' })
})
