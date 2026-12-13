// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { KnowledgeContent } from '../../src/student/client/knowledge/library.tsx'
import { en as knowledgeEn } from '../../src/student/client/knowledge/copy.ts'
import { en as studentEn } from '../../src/student/client/locales.ts'
import { ChineseWordbookPanel } from '../../src/student/client/chinese-wordbook-panel.tsx'
import { RecitationPractice } from '../../src/student/client/recitation-practice.tsx'
import { LearningProfile } from '../../src/student/client/learning-profile.tsx'
import type { ChineseWordEntry, KnowledgeBook, LearningProfileView, StudentSessionId } from '../../src/student/types.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const sessionId = 'session-zh' as StudentSessionId
const kt = (key: keyof typeof knowledgeEn) => knowledgeEn[key]
const st = (key: keyof typeof studentEn) => studentEn[key]
const digest = 'a'.repeat(64)
const indexDigest = 'b'.repeat(64)

function chineseBook(): KnowledgeBook {
  return {
    book: { format: 1, id: 'zh-book', title: '语文二年级下', subject: 'chinese', expectedPages: 1, revision: 1, enabled: true },
    pages: [{ id: 'p1', position: 1, printedPage: '10', status: 'confirmed', revision: 1, hasContent: true, contentSha256: digest }],
    indexState: 'current',
    index: {
      format: 1,
      bookId: 'zh-book',
      pages: [{ id: 'p1', position: 1, sha256: digest, contentPath: 'p1.md', contentSha256: digest }],
      lessons: [{ id: 'l1', unit: '第一单元', title: '静夜思', supplemental: false, pageIds: ['p1'] }],
      concepts: [{ id: 'c1', name: '思乡意境', definition: '借月抒情', example: '举头望明月', foundation: '朗读体会', sources: [{ pageId: 'p1', lessonId: 'l1' }], related: [] }],
      review: { model: 'jev', candidateSha256: indexDigest, at: '2026-01-01T00:00:00Z', requests: [], minimumScore: 1, threshold: 0.8 },
    },
    audio: [{ id: 'a1', bookId: 'zh-book', lessonId: 'l1', title: '静夜思范读', description: '', filename: 'a1.mp3', mediaType: 'audio/mpeg', duration: 20, byteLength: 1000, sha256: 'c'.repeat(64), pageIds: ['p1'], createdAt: 1 }],
  }
}

describe('Chinese reading, wordbook, recitation and profile UI', () => {
  it('enables spacious layout, folded Chinese tables, selection read/capture, playlist, roleplay, recitation and writing entries', async () => {
    const startTutoring = vi.fn(async () => {})
    const synthesizeSpeech = vi.fn(async () => ({ mode: 'browser' as const }))
    const chineseWordbook = { command: vi.fn(async () => ({ entry: undefined })) }
    const markdown = '# 静夜思\n\n床前明月光，疑是地上霜。\n\n## 识字表\n静 夜 思 床 光'
    const useResource = (() => ({ status: 'live', value: { kind: 'page', markdown } })) as never
    render(
      <KnowledgeContent
        books={[chineseBook()]}
        sessionId={sessionId}
        useResource={useResource}
        refresh={0}
        retry={vi.fn()}
        t={kt}
        startTutoring={startTutoring}
        synthesizeSpeech={synthesizeSpeech}
        chineseWordbook={chineseWordbook}
        navigation={{ value: { bookId: 'zh-book', lessonId: 'l1', pageId: 'p1', view: 'reading', mode: 'read' }, select: vi.fn() }}
      />,
    )

    // Spacious layout and folded Chinese table disclosure
    const layoutToggle = screen.getByRole('button', { name: knowledgeEn.englishLayout })
    fireEvent.click(layoutToggle)
    expect(layoutToggle.getAttribute('aria-pressed')).toBe('true')
    expect(screen.getByText(new RegExp(knowledgeEn.chineseAnnotations))).toBeTruthy()

    // Chinese roleplay, recitation and writing triggers
    fireEvent.click(screen.getByRole('button', { name: knowledgeEn.chineseRoleplayScript }))
    await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(sessionId, { kind: 'roleplay', mode: 'script', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest }, expect.any(String)))
    fireEvent.click(screen.getByRole('button', { name: knowledgeEn.chineseRecite }))
    await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(sessionId, { kind: 'recitation', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest }, expect.any(String)))
    fireEvent.click(screen.getByRole('button', { name: knowledgeEn.chineseWriting }))
    await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(sessionId, { kind: 'writing', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest }, expect.any(String)))

    // Highlight Chinese text to read aloud in zh and capture to Chinese wordbook
    const paragraph = await screen.findByText('床前明月光，疑是地上霜。')
    const range = document.createRange()
    range.setStart(paragraph.firstChild!, 2)
    range.setEnd(paragraph.firstChild!, 4)
    window.getSelection()!.removeAllRanges()
    window.getSelection()!.addRange(range)
    fireEvent.mouseUp(paragraph)
    const captureBar = screen.getByRole('region', { name: knowledgeEn.chineseWordAdd })
    fireEvent.click(within(captureBar).getByRole('button', { name: knowledgeEn.speechRead }))
    await waitFor(() => expect(synthesizeSpeech).toHaveBeenCalledWith(sessionId, expect.objectContaining({ text: '明月', language: 'zh', rate: 1 }), expect.any(AbortSignal)))
    fireEvent.click(within(captureBar).getByRole('button', { name: knowledgeEn.chineseWordAdd }))
    await waitFor(() => expect(chineseWordbook.command).toHaveBeenCalledWith(sessionId, expect.objectContaining({ action: 'add', term: '明月', category: 'word' })))
  })

  it('filters Chinese wordbook by category and starts contextual dictation review', async () => {
    const entry: ChineseWordEntry = {
      id: 'w1', revision: 1, term: '明月', normalized: '明月', category: 'word', pinyin: 'míng yuè', meaning: '明亮的月亮', note: '',
      sources: [{ bookId: 'zh-book', pageId: 'p1', lessonId: 'l1', contentSha256: digest, indexSha256: indexDigest, sentence: '床前明月光' }],
      createdAt: 1000, updatedAt: 1000,
    }
    const actions = { command: vi.fn(async () => ({ entries: [entry] })) }
    const startTutoring = vi.fn(async () => {})
    const useResource = (() => ({ status: 'live', value: { kind: 'catalog', books: [chineseBook()] } })) as never

    render(
      <ChineseWordbookPanel
        sessionId={sessionId}
        visible
        active
        useResource={useResource}
        actions={actions}
        startTutoring={startTutoring}
        notify={vi.fn()}
        t={st}
      />,
    )

    const checkbox = await screen.findByRole('checkbox', { name: '明月' })
    fireEvent.click(checkbox)
    fireEvent.click(screen.getByRole('button', { name: studentEn.zhModeDictate }))
    fireEvent.click(screen.getByRole('button', { name: studentEn.wordsPractice }))
    await waitFor(() => expect(startTutoring).toHaveBeenCalledWith(
      sessionId,
      { kind: 'chinese-wordbook', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest, entryIds: ['w1'], mode: 'dictate' },
      expect.any(String),
    ))
  })

  it('cycles three recitation mask tiers and renders character-level dictation comparison', async () => {
    const submit = vi.fn(async () => {})
    const onResume = vi.fn()
    const exercise = (
      <RecitationPractice
        onResume={onResume}
        title="静夜思"
        segments={[{ id: 'seg-1', text: '床前明月光，疑是地上霜。' }]}
        requestId="req-1"
        contentSha256={digest}
        submit={submit}
        t={st}
      />
    )
    const view = render(exercise)
    expect(onResume).not.toHaveBeenCalled()
    expect(screen.getByLabelText(studentEn.recitePromptText).textContent).toBe('床前明月光，疑是地上霜。')
    fireEvent.click(screen.getByRole('button', { name: studentEn.reciteMaskClue }))
    expect(screen.getByLabelText(studentEn.recitePromptText).textContent).toBe('床前□□□，疑是□□□。')
    fireEvent.click(screen.getByRole('button', { name: studentEn.reciteMaskBlind }))
    expect(screen.getByLabelText(studentEn.recitePromptText).textContent).toBe('□□□□□，□□□□□。')

    fireEvent.change(screen.getByLabelText(studentEn.reciteWriteInput), { target: { value: '床前明月广，疑是地上霜。' } })
    fireEvent.click(screen.getByRole('button', { name: studentEn.tutoringSend }))
    await waitFor(() => expect(submit).toHaveBeenCalledWith(
      { source: { kind: 'recitation', requestId: 'req-1', segmentId: 'seg-1', contentSha256: digest }, answer: '床前明月广，疑是地上霜。' },
      expect.any(String),
    ))
    const diffEl = screen.getByRole('region', { name: studentEn.listeningCompare })
    expect(diffEl.querySelector('del')?.textContent).toBe('光')
    expect(diffEl.querySelector('ins')?.textContent).toBe('广')
    expect(onResume).toHaveBeenLastCalledWith(expect.objectContaining({ completedCount: 1, total: 1 }))
    view.unmount()
    onResume.mockClear()
    render(exercise)
    expect(onResume).not.toHaveBeenCalled()
  })

  it('displays descriptive Chinese profile summary when filtering All or Chinese', () => {
    const profile: LearningProfileView = {
      profile: { revision: 1, fields: { name: '小明', grade: '二年级', progress: '', goal: '' }, notes: [], lastCourseId: null },
      topics: [], evidence: [], total: 0, offset: 0, partial: false,
      rewards: { settings: { theme: 'space', agreements: [] }, pending: [], pendingTotal: 0, collected: [], collectedTotal: 0, nextMilestone: null, milestones: [] } as never,
      chinese: {
        readingAttempts: 4, readingLessons: 2, wordbook: 3,
        wordbookByCategory: { 'char-read': 1, 'char-write': 1, word: 1, polyphone: 0, sentence: 0 },
        mistakeTags: { typo: 2, pinyin: 1 },
      },
    }
    render(
      <LearningProfile
        sessionId={sessionId}
        data={profile}
        available
        actions={{ update: vi.fn(), openSession: vi.fn() }}
        topicId=""
        selectTopic={vi.fn()}
        page={0}
        setPage={vi.fn()}
        practice={vi.fn()}
        openCourse={vi.fn()}
        notify={vi.fn()}
        t={st}
      />,
    )
    const card = screen.getByLabelText(studentEn.wbChinese)
    expect(card.textContent).toContain('4 reading/recitation/dictation answers · 2 lessons')
    expect(card.textContent).toContain('3 Chinese wordbook entries')
    expect(card.textContent).toContain('Miswritten characters 2')
  })
})
