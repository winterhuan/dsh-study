// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { PhonicsChips } from '../../src/student/client/phonics-chips.tsx'
import { LearningProfile } from '../../src/student/client/learning-profile.tsx'
import { VocabularyPanel } from '../../src/student/client/vocabulary-panel.tsx'
import { ExamSetup } from '../../src/student/client/exams-setup.tsx'
import { ExamPaper } from '../../src/student/client/exams-paper.tsx'
import { DictationPlayer } from '../../src/student/client/dictation-player.tsx'
import { RecitationPractice } from '../../src/student/client/recitation-practice.tsx'
import { ListeningPractice } from '../../src/student/client/listening-practice.tsx'
import { EnglishPlaylist } from '../../src/student/client/english-playlist.tsx'
import { en as deskEn } from '../../src/student/client/locales.ts'
import { examEn } from '../../src/student/client/exams-copy.ts'
import { en as knowledgeEn } from '../../src/student/client/knowledge/copy.ts'
import type { ExamVersion, KnowledgeBook, LearningProfileView, StudentSessionId, VocabularyEntry } from '../../src/student/types.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const t = (key: keyof typeof deskEn) => deskEn[key]
const et = (key: keyof typeof examEn) => examEn[key]
const kt = (key: keyof typeof knowledgeEn) => knowledgeEn[key]
const sessionId = 'en-main' as StudentSessionId
const sha = 'a'.repeat(64)

function englishBook(): KnowledgeBook {
  return {
    book: { id: 'en-3a', title: 'English 3A', subject: 'english', totalPages: 1, enabled: true, createdAt: 1, updatedAt: 1 },
    pages: [{ id: 'p1', position: 1, printedPage: '1', sha256: sha, contentSha256: sha, status: 'confirmed', hasContent: true, revision: 1, excluded: false }],
    indexState: 'current',
    index: {
      lessons: [{ id: 'u1', unit: 'Unit 1', title: 'Hello', pageIds: ['p1'], supplemental: false }],
      concepts: [{ id: 'c1', name: 'Greetings', definition: 'Say hello', example: 'Hello!', sources: [{ lessonId: 'u1', pageId: 'p1' }] }],
      review: { candidateSha256: sha, reviewedAt: 1, verdict: 'approved', summary: 'ok', issues: [] },
    },
    audio: [
      { id: 'a1', bookId: 'en-3a', title: 'Hello Chant', filename: 'a1.mp3', mediaType: 'audio/mpeg', bytes: 100, sha256: sha, duration: 12, description: '', pageIds: ['p1'], createdAt: 1 },
    ],
    transcripts: { a1: { state: 'reviewed', revision: 1, segments: 2 } },
  }
}

describe('English enhancements client UI', () => {
  it('renders granular phonics kinds including magic-e and multi-word phrases', () => {
    const view = render(<PhonicsChips term="cake shop" t={t} />)
    const group = screen.getByRole('group', { name: deskEn.phonics })
    expect(group.textContent).toBe('cake shop')
    expect(group.querySelectorAll('[data-kind="magic-e"]')).toHaveLength(2)
    expect(group.querySelector('[data-kind="digraph"]')?.textContent).toBe('sh')
    view.unmount()
  })

  it('renders English practice totals, error tags and English writing portfolio in LearningProfile', () => {
    const data: LearningProfileView = {
      profile: { revision: 1, fields: { name: 'Mia', grade: '五年级', progress: '', goal: '' }, notes: [], lastCourseId: null },
      topics: [],
      evidence: [],
      total: 0,
      offset: 0,
      partial: false,
      rewards: { settings: { revision: 0, theme: null, startedAt: null, agreement: null }, count: 0, receipts: [], pending: [], pendingTotal: 0, total: 0, offset: 0, agreementProgress: 0 },
      english: {
        listeningAttempts: 4,
        listeningLessons: 2,
        practiceAttempts: 9,
        practiceLessons: 3,
        roleplayAttempts: 2,
        vocabularyAttempts: 3,
        vocabulary: 15,
        mistakeTags: { spelling: 3, grammar: 2 },
        writingPortfolio: [{
          id: 'en-3a:u1',
          title: '英语写句仿写 · Hello',
          bookId: 'en-3a',
          lessonId: 'u1',
          firstDraft: 'i like apple.',
          latestDraft: 'I like red apples.',
          draftCount: 2,
          firstAt: 1000,
          latestAt: 2000,
          sessionId,
        }],
      },
    }
    render(<LearningProfile sessionId={sessionId} data={data} available actions={{ update: vi.fn(), openSession: vi.fn() }} topicId="" selectTopic={vi.fn()} page={0} setPage={vi.fn()} practice={vi.fn()} openCourse={vi.fn()} notify={vi.fn()} t={t} />)
    const card = screen.getByLabelText(deskEn.wbEnglish)
    expect(within(card).getByText(/9 English practice & exam answers/u)).toBeTruthy()
    expect(within(card).getByText(/2 role-play · 3 vocabulary reviews/u)).toBeTruthy()
    expect(within(card).getByText(/Spelling 3 · Grammar & patterns 2/u)).toBeTruthy()
    expect(within(card).getByText(deskEn.englishWritingPortfolioTitle)).toBeTruthy()
  })

  it('supports three review modes, status filter, phonics peers and note editing in VocabularyPanel', async () => {
    const entries: VocabularyEntry[] = [
      { id: 'w1', revision: 1, term: 'cake', normalized: 'cake', reading: 'keɪk', meaning: '蛋糕', note: '', sources: [{ bookId: 'en-3a', pageId: 'p1', lessonId: 'u1', indexSha256: sha, contentSha256: sha, sentence: 'Eat a cake.' }], createdAt: 1, updatedAt: 1 },
      { id: 'w2', revision: 1, term: 'make', normalized: 'make', reading: 'meɪk', meaning: '制作', note: '', sources: [{ bookId: 'en-3a', pageId: 'p1', lessonId: 'u1', indexSha256: sha, contentSha256: sha, sentence: 'Make a kite.' }], createdAt: 1, updatedAt: 1 },
    ]
    const command = vi.fn(async (_sid, req) => {
      if (req.action === 'list') return { entries }
      if (req.action === 'update') return { entry: { ...entries[0]!, revision: 2, meaning: req.meaning ?? '', reading: req.reading ?? '', note: req.note ?? '' } }
      return {}
    })
    const startTutoring = vi.fn(async () => {})
    render(<VocabularyPanel
      useResource={(() => ({ status: 'live', value: { kind: 'catalog', books: [englishBook()] } })) as never}
      sessionId={sessionId}
      visible
      active
      learnerGrade="4年级"
      states={{ w1: 'weak', w2: 'stable' }}
      actions={{ command }}
      startTutoring={startTutoring}
      notify={vi.fn()}
      t={t}
    />)
    await screen.findByText('cake')
    // Same-lesson phonics family links cake and make via a_e
    expect(screen.getAllByText(/Same-lesson phonics family:/u).length).toBeGreaterThanOrEqual(1)
    // Grade 4 defaults to Meaning to spelling ('spell')
    fireEvent.click(screen.getByRole('button', { name: deskEn.wordsModeContext }))
    fireEvent.click(screen.getByRole('button', { name: `${deskEn.wordsDailyStart} · 1` }))
    await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(sessionId, expect.objectContaining({ kind: 'vocabulary', mode: 'context', entryIds: ['w1'] }), expect.any(String)))

    // Status filter hides stable words when filtering to "Needs focus"
    fireEvent.change(screen.getByLabelText(deskEn.wordsStatusFilter), { target: { value: 'focus' } })
    expect(screen.queryByText('make')).toBeNull()

    // Edit note field
    fireEvent.click(screen.getByRole('button', { name: deskEn.wordsEdit }))
    fireEvent.change(screen.getByLabelText(deskEn.wordsNote), { target: { value: 'n. 可数' } })
    fireEvent.click(screen.getByRole('button', { name: deskEn.wordsSave }))
    await waitFor(() => expect(command).toHaveBeenCalledWith(sessionId, expect.objectContaining({ action: 'update', note: 'n. 可数' })))
  })

  it('shows English short-answer without calculation in ExamSetup and creates English dictation sheet', async () => {
    const createEnglishSheet = vi.fn()
    const listEnglishWordbook = vi.fn(async () => [
      { id: 'w1', revision: 1, term: 'apple', normalized: 'apple', reading: '', meaning: '苹果', note: '', sources: [{ bookId: 'en-3a', pageId: 'p1', lessonId: 'u1', indexSha256: sha, contentSha256: sha }], createdAt: 1, updatedAt: 1 },
    ])
    render(<ExamSetup
      books={[englishBook()]}
      busy={false}
      generate={vi.fn()}
      createEnglishSheet={createEnglishSheet}
      listEnglishWordbook={listEnglishWordbook}
      learnerGrade="二年级"
      t={et}
    />)
    expect(screen.queryByLabelText(examEn.calculation)).toBeNull()
    expect(screen.getByLabelText(examEn.shortAnswer)).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: examEn.setupModeEnglishSheet }))
    await screen.findByText(/apple/u)
    fireEvent.click(screen.getByRole('button', { name: examEn.enSheetCreate }))
    expect(createEnglishSheet).toHaveBeenCalledWith(expect.objectContaining({
      source: 'wordbook',
      style: 'four-line',
      entryIds: ['w1'],
    }))
  })

  it('renders four-line handwriting grids in ExamPaper and speaks English in DictationPlayer', async () => {
    const version: ExamVersion = {
      paperId: 'p1',
      title: 'English Dictation',
      subject: 'english',
      bookId: 'en-3a',
      firstMode: 'paper',
      scopeTitle: 'Unit 1',
      rules: { kind: 'exam', feedback: 'after-submit', timeLimitMinutes: null, hintsAllowed: false },
      questions: [{
        id: 'q1',
        kind: 'dictation',
        prompt: 'Listen and spell #1',
        options: [],
        maxPoints: 10,
        acceptedAnswers: ['apple'],
        hint: 'a____',
        normalizeSpaces: true,
        caseSensitive: false,
        audioPrompt: { kind: 'tts', text: 'apple', showText: false },
        englishSheet: { style: 'four-line', mode: 'listen-spell', lineCount: 1, wordbookEntryId: 'w1' },
        rubric: 'Check spelling',
        concepts: [{ bookId: 'en-3a', indexSha256: sha, lessonId: 'u1', conceptId: 'c1', conceptTitle: 'Greetings' }],
      }],
      totalPoints: 10,
    }
    const { container } = render(<ExamPaper version={version} t={et} />)
    expect(container.querySelector('[data-english-sheet="four-line"]')).toBeTruthy()

    const synth = vi.fn(async () => ({ mode: 'browser' as const }))
    // Stub SpeechSynthesis so waitForEnd resolves immediately
    const speakMock = vi.fn((utt: SpeechSynthesisUtterance) => { setTimeout(() => utt.onend?.(new Event('end') as SpeechSynthesisEvent), 0) })
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: { speak: speakMock, cancel: vi.fn(), getVoices: () => [] } })
    Object.defineProperty(globalThis, 'SpeechSynthesisUtterance', { configurable: true, value: class { text: string; lang = ''; rate = 1; voice = null; onend: ((e: SpeechSynthesisEvent) => void) | null = null; onerror: ((e: SpeechSynthesisEvent) => void) | null = null; constructor(text: string) { this.text = text } } })

    render(<DictationPlayer subject="english" questions={version.questions} sessionId={sessionId} synthesizeSpeech={synth} learnerGrade="Grade 5" t={et} />)
    fireEvent.click(screen.getByRole('button', { name: examEn.dictationPlayerStart }))
    await waitFor(() => expect(synth).toHaveBeenCalledWith(sessionId, expect.objectContaining({ language: 'en', text: 'Number 1. apple' }), expect.any(AbortSignal)))
  })

  it('supports English text-backed recitation with English TTS, word peeking and honest disclosure', async () => {
    const synth = vi.fn(async () => ({ mode: 'browser' as const }))
    const submit = vi.fn(async () => {})
    render(<RecitationPractice
      subject="english"
      title="English 3A · Hello"
      segments={[{ id: 'seg-1', text: 'Hello, my name is Sarah.' }]}
      requestId="r1"
      contentSha256={sha}
      synthesize={synth}
      submit={submit}
      t={t}
    />)
    expect(screen.getAllByText(deskEn.reciteEnglishDisclaimer).length).toBeGreaterThanOrEqual(1)
    fireEvent.click(screen.getByRole('button', { name: deskEn.reciteMaskClue }))
    const peekBtns = screen.getAllByRole('button', { name: deskEn.reciteEnglishPeekWord })
    fireEvent.click(peekBtns[0]!)
    fireEvent.change(screen.getByLabelText(deskEn.reciteWriteInput), { target: { value: 'Hello, my name is Sarah.' } })
    fireEvent.click(screen.getByRole('button', { name: deskEn.tutoringSend }))
    await waitFor(() => expect(submit).toHaveBeenCalledWith(expect.objectContaining({ answer: expect.stringContaining('1 处') }), expect.any(String)))
  })

  it('supports English four-tier masking and one-click add-to-vocabulary in ListeningPractice', async () => {
    const addWord = vi.fn(async () => {})
    render(<ListeningPractice
      src="data:audio/wav;base64,YQ=="
      transcript={{ state: 'reviewed', revision: 1, segments: [{ id: 's1', start: 0, end: 3, text: 'I like apples.' }] }}
      requestId="req-1"
      submit={vi.fn(async () => {})}
      addVocabularyWord={addWord}
      t={t}
    />)
    fireEvent.click(screen.getByRole('button', { name: deskEn.listeningShow }))
    expect(screen.getByRole('group', { name: deskEn.reciteMaskGroup })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'apples' }))
    fireEvent.click(screen.getByRole('button', { name: deskEn.listeningAddWord }))
    await waitFor(() => expect(addWord).toHaveBeenCalledWith('apples', 'I like apples.'))
  })

  it('persists playlist speed and offers jump-to-listening for reviewed recordings', () => {
    window.localStorage.removeItem('test-playlist-speed')
    const jump = vi.fn()
    const recs = englishBook().audio!
    const view = render(<EnglishPlaylist
      recordings={recs}
      storageKey="test-playlist-speed"
      groupLabelOf={() => 'Hello'}
      canJumpListening={() => true}
      onJumpListening={jump}
      loadAudio={vi.fn(async () => ({ mediaType: 'audio/mpeg', data: 'YQ==' }))}
      t={kt}
    />)
    fireEvent.change(screen.getByLabelText(knowledgeEn.audioSpeed), { target: { value: '0.75' } })
    expect(window.localStorage.getItem('test-playlist-speed')).toBe('0.75')
    fireEvent.click(screen.getByRole('button', { name: knowledgeEn.playlistJumpListening }))
    expect(jump).toHaveBeenCalledWith(recs[0])
    view.unmount()
  })
})
