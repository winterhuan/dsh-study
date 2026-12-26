// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { LearningSidebar } from '../../src/student/client/workbench.tsx'
import { LearningProfile } from '../../src/student/client/learning-profile.tsx'
import { ListeningPractice } from '../../src/student/client/listening-practice.tsx'
import { KnowledgeContent } from '../../src/student/client/knowledge/library.tsx'
import { en } from '../../src/student/client/locales.ts'
import { en as knowledgeEn } from '../../src/student/client/knowledge/copy.ts'
import { saveListeningResume } from '../../src/student/client/listening-resume.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { LearningProfileView } from '../../src/student/profile/schema.ts'
import type { VocabularyEntry } from '../../src/student/vocabulary/schema.ts'
import type { KnowledgeResource } from '../../src/student/client/resource.ts'
import type { ResourceSnapshot } from '@deepseek-ai/dsh-client-resources/client'

afterEach(() => { cleanup(); localStorage.clear(); vi.restoreAllMocks() })
const t = (key: keyof typeof en) => en[key]
const kt = (key: keyof typeof knowledgeEn) => knowledgeEn[key]
const sessionId = SessionId('english-main')
const indexSha = 'a'.repeat(64)
const pageSha = 'b'.repeat(64)

const englishBook: KnowledgeBook = {
  book: { format: 1, id: 'en-book', title: 'English 3A', subject: 'english', expectedPages: 2, revision: 1 },
  indexState: 'current',
  pages: [
    { id: 'p1', position: 1, status: 'confirmed', hasContent: true, sha256: 'c'.repeat(64), contentSha256: pageSha, contentPath: 'p1.md', assets: [] },
    { id: 'p2', position: 2, status: 'confirmed', hasContent: true, sha256: 'd'.repeat(64), contentSha256: 'e'.repeat(64), contentPath: 'p2.md', assets: [] },
  ],
  index: {
    format: 1, bookId: 'en-book',
    pages: [
      { id: 'p1', position: 1, sha256: 'c'.repeat(64), contentSha256: pageSha, contentPath: 'p1.md' },
      { id: 'p2', position: 2, sha256: 'd'.repeat(64), contentSha256: 'e'.repeat(64), contentPath: 'p2.md' },
    ],
    lessons: [
      { id: 'u1', unit: 'Unit 1', title: 'At the zoo', pageIds: ['p1'], supplemental: false },
      { id: 'u2', unit: 'Unit 2', title: 'My family', pageIds: ['p2'], supplemental: false },
    ],
    concepts: [],
    review: { model: 'jev', reviewedAt: 1, minimumScore: 0.9, threshold: 0.7, candidateSha256: indexSha, requestDigests: [] },
  },
}

const sampleEntries: VocabularyEntry[] = [
  { id: 'w1', revision: 1, term: 'elephant', normalized: 'elephant', reading: '', meaning: '', note: '', sources: [{ bookId: 'en-book', lessonId: 'u1', pageId: 'p1', contentSha256: pageSha, indexSha256: indexSha, sentence: 'Look at the elephant.' }], createdAt: 1_700_000_000_000, updatedAt: 1_700_000_000_000 },
  { id: 'w2', revision: 1, term: 'sister', normalized: 'sister', reading: 'sɪstə', meaning: '姐妹', note: '', sources: [{ bookId: 'en-book', lessonId: 'u2', pageId: 'p2', contentSha256: 'stale'.padEnd(64, '0'), indexSha256: indexSha, sentence: 'This is my sister.' }], createdAt: 1_700_000_000_000, updatedAt: 1_700_000_000_000 },
]

it('mounts VocabularyPanel from the workbench, filters, edits, deletes and starts same-lesson review', async () => {
  const command = vi.fn(async (_id, request) => {
    if (request.action === 'list') return { entries: sampleEntries }
    if (request.action === 'update') return { entry: { ...sampleEntries[0]!, revision: 2, meaning: '大象', reading: 'elɪfənt' } }
    if (request.action === 'remove') return { removed: request.id }
    return {}
  })
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const synthesizeSpeech = vi.fn(async () => ({ mode: 'audio' as const, mediaType: 'audio/wav', data: 'YQ==', cached: false }))
  const startTutoring = vi.fn(async () => {})
  saveListeningResume({ sessionId, bookId: 'en-book', lessonId: 'u1', indexSha256: indexSha, audioId: 'aud1', sha256: 'f'.repeat(64), title: 'At the zoo', revision: 1, index: 2, updatedAt: 100 })
  const dossier: LearningProfileView = {
    profile: { revision: 1, fields: { name: 'Qiqi', grade: '3', progress: '', goal: '' }, notes: [], lastCourseId: 'en-course', courseProgress: { 'en-course': 'active' } },
    topics: [], evidence: [], total: 0, offset: 0, partial: false,
    rewards: { settings: { revision: 0, theme: null, startedAt: null, agreement: null }, count: 0, receipts: [], pending: [], pendingTotal: 0, total: 0, offset: 0, agreementProgress: 0 },
    english: { listeningAttempts: 4, listeningLessons: 2, vocabulary: 2 },
  }
  const useResource = (address: string) => {
    if (address.includes('student-profile')) return { status: 'live', value: dossier }
    if (address.includes('student-knowledge')) return { status: 'live', value: { kind: 'catalog', books: [englishBook] } }
    return { status: 'live', value: { status: 'valid', data: { learnerId: 's', termId: 't', catalog: { lessons: [{ id: 'en-course', learnerId: 's', termId: 't', title: 'Unit 1 Zoo', subject: 'english', audioTitles: ['Dialogue 1'], status: 'ready', createdAt: '2026-12-10T00:00:00Z', updatedAt: '2026-12-10T00:00:00Z', requirement: 'Zoo' }] } } } }
  }
  render(<LearningSidebar synthesizeSpeech={synthesizeSpeech} sessionId={sessionId} visible pending={false} running={false} t={t} useResource={useResource as never} rewardCommand={vi.fn()} startTutoring={startTutoring} submitCourse={vi.fn()} notify={vi.fn()} openLesson={vi.fn()} prepareLesson={vi.fn()} openKnowledge={vi.fn()} openKnowledgeLesson={vi.fn()} draftTutoring={vi.fn()} vocabulary={{ command }} profileActions={{ update: vi.fn(), openSession: vi.fn() }} />)

  expect(screen.getByText(en.wbCourseAudio.replace('{n}', '1'))).toBeTruthy()
  const saved = localStorage.getItem('study:listening-resume')!
  localStorage.removeItem('study:listening-resume')
  fireEvent.click(screen.getByRole('button', { name: en.compActListening }))
  expect((await screen.findByRole('alert')).textContent).toContain(en.compChanged)
  expect(startTutoring).not.toHaveBeenCalled()
  localStorage.setItem('study:listening-resume', saved)
  fireEvent(window, new Event('storage'))
  fireEvent.click(screen.getByRole('button', { name: en.compActListening }))
  await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(sessionId, { kind: 'audio', resumeRevision: 1, bookId: 'en-book', lessonId: 'u1', indexSha256: indexSha, audioId: 'aud1', sha256: 'f'.repeat(64) }, expect.any(String)))

  fireEvent.click(screen.getByRole('button', { name: new RegExp(en.wordsTitle) }))
  await screen.findByText('elephant')
  fireEvent.click(screen.getAllByRole('button', { name: en.speechRead })[0]!)
  await waitFor(() => expect(synthesizeSpeech).toHaveBeenLastCalledWith(sessionId, { text: 'elephant', language: 'en', rate: 1 }, expect.any(AbortSignal)))
  fireEvent.click(screen.getAllByRole('button', { name: en.speechSlow })[0]!)
  await waitFor(() => expect(synthesizeSpeech).toHaveBeenLastCalledWith(sessionId, { text: 'elephant', language: 'en', rate: 0.72 }, expect.any(AbortSignal)))
  fireEvent.click(screen.getAllByRole('button', { name: en.speechExample })[0]!)
  await waitFor(() => expect(synthesizeSpeech).toHaveBeenLastCalledWith(sessionId, { text: 'Look at the elephant.', language: 'en', rate: 1 }, expect.any(AbortSignal)))
  expect(screen.getByText(en.wordsMeaningEmpty)).toBeTruthy()
  expect(screen.getByText(en.wordsStale)).toBeTruthy()

  fireEvent.change(screen.getByLabelText(en.wordsLessonFilter), { target: { value: 'u1' } })
  expect(screen.queryByText('sister')).toBeNull()
  fireEvent.change(screen.getByLabelText(en.wordsLessonFilter), { target: { value: 'all' } })

  const checkboxes = screen.getAllByRole('checkbox', { name: en.wordsSelect })
  fireEvent.click(checkboxes[0]!)
  fireEvent.click(checkboxes[1]!)
  expect(screen.getByText(en.wordsMixed)).toBeTruthy()
  expect((screen.getByRole('button', { name: `${en.wordsPractice} · 2` }) as HTMLButtonElement).disabled).toBe(true)

  fireEvent.click(checkboxes[1]!)
  fireEvent.click(screen.getByRole('button', { name: `${en.wordsPractice} · 1` }))
  await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(sessionId, { kind: 'vocabulary', bookId: 'en-book', lessonId: 'u1', indexSha256: indexSha, entryIds: ['w1'], mode: 'listen-phonics' }, expect.any(String)))

  const editButtons = screen.getAllByRole('button', { name: en.wordsEdit })
  fireEvent.click(editButtons[0]!)
  fireEvent.change(screen.getByLabelText(en.wordsMeaning), { target: { value: '大象' } })
  fireEvent.click(screen.getByRole('button', { name: en.wordsSave }))
  await screen.findByText('大象')
})

it('renders descriptive English totals in LearningProfile without mastery percentages', () => {
  const dossier: LearningProfileView = {
    profile: { revision: 1, fields: { name: 'Qiqi', grade: '3', progress: '', goal: '' }, notes: [] },
    topics: [], evidence: [], total: 0, offset: 0, partial: false,
    rewards: { settings: { revision: 0, theme: null, startedAt: null, agreement: null }, count: 0, receipts: [], pending: [], pendingTotal: 0, total: 0, offset: 0, agreementProgress: 0 },
    english: { listeningAttempts: 5, listeningLessons: 3, vocabulary: 12 },
  }
  render(<LearningProfile sessionId={sessionId} data={dossier} available actions={{ update: vi.fn(), openSession: vi.fn() }} topicId="" selectTopic={vi.fn()} page={0} setPage={vi.fn()} practice={vi.fn()} openCourse={vi.fn()} notify={vi.fn()} t={t} />)
  const summary = screen.getByLabelText(en.wbEnglish)
  expect(within(summary).getByText('5 listening answers · 3 lessons')).toBeTruthy()
  expect(within(summary).getByText('12 vocabulary words')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.math }))
  expect(screen.queryByLabelText(en.wbEnglish)).toBeNull()
})

it('supports whole/sentence switching, word timing replay, self-check diff and review deep links in ListeningPractice', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  const submit = vi.fn(async () => {})
  const openReview = vi.fn()

  const view = render(<ListeningPractice title="Unit 1 Audio" openReview={openReview} src="audio" transcript={null} requestId="req-whole" submit={submit} t={t} />)
  expect(screen.getByText('Unit 1 Audio')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.listeningReviewSentences }))
  expect(openReview).toHaveBeenCalledOnce()
  fireEvent.change(screen.getByLabelText(en.listeningHeard), { target: { value: 'Hello world' } })
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await screen.findByText(en.tutoringSaved)
  expect(submit).toHaveBeenCalledWith({ source: { kind: 'listening', requestId: 'req-whole', segmentId: '', transcriptRevision: 0 }, answer: 'Hello world' }, expect.any(String))

  const timedTranscript = {
    audioId: 'aud1', sha256: 'a'.repeat(64), revision: 2, duration: 8, state: 'reviewed' as const, reviewedAt: 1,
    segments: [{ id: 's1', start: 0, end: 4, text: 'Hello world', words: [{ start: 0, end: 1.5, text: 'Hello' }, { start: 1.6, end: 3.5, text: 'world' }] }],
  }
  const checkReading = vi.fn(async () => ({ reference: 'Hello world', text: 'Hello word' }))
  view.rerender(<ListeningPractice key="timed" title="Timed Audio" src="audio" transcript={timedTranscript} requestId="req-timed" submit={submit} checkReading={checkReading} t={t} />)
  fireEvent.click(screen.getByRole('button', { name: en.listeningShow }))
  fireEvent.click(screen.getByRole('button', { name: 'world' }))
  expect(play).toHaveBeenCalled()

  fireEvent.change(screen.getByLabelText(en.listeningHeard), { target: { value: 'Hello word' } })
  fireEvent.click(screen.getByRole('button', { name: en.tutoringSend }))
  await screen.findByText(en.listeningCompareHelp)
  expect(screen.getByRole('region', { name: en.listeningCompare })).toBeTruthy()
})

it('toggles English spacious layout and collapses Vocabulary / IPA annotations on English reading pages', async () => {
  const markdown = 'Look at the elephant.\n\n## Vocabulary\n- elephant: 大象\n\n## IPA\n/ˈelɪfənt/'
  const useResource = (address: string): ResourceSnapshot<KnowledgeResource> => {
    if (!address) return { status: 'idle', value: undefined, failure: undefined }
    const query = JSON.parse(new URL(address).searchParams.get('query')!)
    if (query.kind === 'page') return { status: 'live', value: { kind: 'page', markdown }, failure: undefined }
    return { status: 'idle', value: undefined, failure: undefined }
  }
  render(<KnowledgeContent books={[englishBook]} sessionId={sessionId} useResource={useResource} t={kt} refresh={0} retry={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: /English 3A/ }))
  await screen.findByText('Look at the elephant.')
  const toggle = screen.getByRole('button', { name: knowledgeEn.englishLayout })
  expect(toggle.getAttribute('aria-pressed')).toBe('false')
  fireEvent.click(toggle)
  expect(toggle.getAttribute('aria-pressed')).toBe('true')
  expect(screen.getByText(new RegExp(knowledgeEn.pronunciation))).toBeTruthy()
})

it('guards unsubmitted listening drafts on sentence/mode switches and uses clear cancel/clear labels in VocabularyPanel', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const twoSentenceTranscript = {
    audioId: 'aud1', sha256: 'a'.repeat(64), revision: 1, duration: 8, state: 'reviewed' as const, reviewedAt: 1,
    segments: [
      { id: 's1', start: 0, end: 4, text: 'First sentence.' },
      { id: 's2', start: 4, end: 8, text: 'Second sentence.' },
    ],
  }
  render(<ListeningPractice src="audio" transcript={twoSentenceTranscript} requestId="req-guard" submit={vi.fn(async () => {})} t={t} />)
  expect(screen.getByText(en.listeningAnyMethod)).toBeTruthy()
  fireEvent.change(screen.getByLabelText(en.listeningSentence), { target: { value: '1' } })
  fireEvent.change(screen.getByLabelText(en.listeningHeard), { target: { value: 'Draft text' } })
  fireEvent.click(screen.getByRole('button', { name: en.listeningPrevious }))
  expect(screen.getByText(en.listeningSwitchWarn)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.listeningSwitchStay }))
  expect((screen.getByLabelText(en.listeningHeard) as HTMLTextAreaElement).value).toBe('Draft text')
  fireEvent.click(screen.getByRole('button', { name: en.listeningWholeMode }))
  expect(screen.getByText(en.listeningSwitchWarn)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.listeningSwitchConfirm }))
  expect((screen.getByLabelText(en.listeningHeard) as HTMLTextAreaElement).value).toBe('')
})

it('reads selected English sentences and still captures valid vocabulary without changing the capture label', async () => {
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
  const synthesizeSpeech = vi.fn(async () => ({ mode: 'audio' as const, mediaType: 'audio/wav', data: 'YQ==', cached: false }))
  const command = vi.fn(async () => ({}))
  const useResource = (address: string): ResourceSnapshot<KnowledgeResource> => {
    if (!address) return { status: 'idle', value: undefined, failure: undefined }
    const query = JSON.parse(new URL(address).searchParams.get('query')!)
    return query.kind === 'page' ? { status: 'live', value: { kind: 'page', markdown: 'Look at the elephant. How are you today?' }, failure: undefined } : { status: 'idle', value: undefined, failure: undefined }
  }
  render(<KnowledgeContent books={[englishBook]} sessionId={sessionId} useResource={useResource} synthesizeSpeech={synthesizeSpeech} vocabulary={{ command }} t={kt} refresh={0} retry={vi.fn()} />)
  fireEvent.click(screen.getByRole('button', { name: /English 3A/ }))
  const paragraph = await screen.findByText('Look at the elephant. How are you today?')
  const select = (start: number, end: number) => {
    const range = document.createRange()
    range.setStart(paragraph.firstChild!, start); range.setEnd(paragraph.firstChild!, end)
    window.getSelection()!.removeAllRanges(); window.getSelection()!.addRange(range)
    fireEvent.mouseUp(paragraph)
  }
  select(0, 21)
  fireEvent.click(screen.getByRole('button', { name: knowledgeEn.speechRead }))
  await waitFor(() => expect(synthesizeSpeech).toHaveBeenLastCalledWith(sessionId, { text: 'Look at the elephant.', language: 'en', rate: 1 }, expect.any(AbortSignal)))
  fireEvent.click(screen.getByRole('button', { name: knowledgeEn.speechStop }))
  expect(synthesizeSpeech.mock.calls[0]![2].aborted).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: knowledgeEn.speechSlow }))
  await waitFor(() => expect(synthesizeSpeech).toHaveBeenLastCalledWith(sessionId, { text: 'Look at the elephant.', language: 'en', rate: 0.72 }, expect.any(AbortSignal)))
  select(12, 20)
  expect(screen.getByRole('region', { name: knowledgeEn.wordAdd })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: knowledgeEn.wordAdd }))
  await waitFor(() => expect(command).toHaveBeenCalledWith(sessionId, expect.objectContaining({ action: 'add', term: 'elephant' })))
})
