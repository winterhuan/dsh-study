// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { ExamSetup } from '../../src/student/client/exams-setup.tsx'
import { ExamPaper } from '../../src/student/client/exams-paper.tsx'
import { ExamsPage } from '../../src/student/client/exams-view.tsx'
import { examEn } from '../../src/student/client/exams-copy.ts'
import { buildChineseDictationDraft } from '../../src/student/exams/chinese-dictation.ts'
import type { ChineseWordEntry, ExamAttemptView, KnowledgeBook, StudentSessionId } from '../../src/student/types.ts'

afterEach(() => { cleanup(); vi.restoreAllMocks() })

const et = (key: keyof typeof examEn) => examEn[key]
const sessionId = 'session-zh-exam' as StudentSessionId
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
  }
}

const wordbookEntries: ChineseWordEntry[] = [
  {
    id: 'w1', revision: 1, term: '明月', normalized: '明月', category: 'word', pinyin: 'míng yuè', meaning: '明亮的月亮', note: '',
    sources: [{ bookId: 'zh-book', pageId: 'p1', lessonId: 'l1', contentSha256: digest, indexSha256: indexDigest, sentence: '床前明月光' }],
    createdAt: 1000, updatedAt: 1000,
  },
]

describe('Chinese v1.1 dictation and recitation paper UI', () => {
  it('lets parents build an instant Chinese dictation paper draft from wordbook entries without calling a model', async () => {
    const createChineseSheet = vi.fn()
    render(
      <ExamSetup
        books={[chineseBook()]}
        busy={false}
        generate={vi.fn()}
        createChineseSheet={createChineseSheet}
        listChineseWordbook={vi.fn(async () => wordbookEntries)}
        listChinesePassages={vi.fn(async () => [{ id: 'seg-1', text: '床前明月光，疑是地上霜。' }])}
        t={et}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: examEn.setupModeChineseSheet }))
    expect(await screen.findByText(/明月/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: examEn.sheetCreate }))
    await waitFor(() => expect(createChineseSheet).toHaveBeenCalledWith(expect.objectContaining({
      bookId: 'zh-book',
      lessonId: 'l1',
      source: 'wordbook',
      style: 'pinyin-tianzi',
      entryIds: ['w1'],
    })))
  })

  it('renders pinyin-tianzi grids and recitation lines on A4 student sheets without leaking answers', () => {
    const concept = { bookId: 'zh-book', indexSha256: indexDigest, lessonId: 'l1', conceptId: 'c1', conceptTitle: '静夜思', pageId: 'p1', contentSha256: digest }
    const dictationVersion = buildChineseDictationDraft({
      requestId: 'r1', paperId: 'p1', title: '词语听写', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest,
      source: 'wordbook', style: 'pinyin-tianzi', firstMode: 'paper', includeAudioPrompt: true, maskMode: 'clue',
      entryIds: ['w1'], pointsPerQuestion: 10,
    }, { scopeTitle: '静夜思', concept }, { entries: wordbookEntries })

    const view = render(<ExamPaper version={dictationVersion} t={et} />)
    expect(view.container.querySelector('[data-exam-layout="dictation"]')).toBeTruthy()
    expect(view.container.querySelector('[data-chinese-sheet="pinyin-tianzi"]')).toBeTruthy()
    expect(view.container.textContent).toContain('míng')
    expect(view.container.textContent).toContain('yuè')
    expect(view.container.textContent).not.toContain('明月')

    const recitationVersion = buildChineseDictationDraft({
      requestId: 'r2', paperId: 'p2', title: '古诗默写', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest,
      source: 'lesson', style: 'recitation-lines', firstMode: 'paper', includeAudioPrompt: false, maskMode: 'clue',
      segmentIndexes: [0], pointsPerQuestion: 20,
    }, { scopeTitle: '静夜思', concept }, { segments: [{ id: 'seg-1', text: '床前明月光，疑是地上霜。' }] })

    view.rerender(<ExamPaper version={recitationVersion} t={et} />)
    expect(view.container.querySelector('[data-exam-layout="recitation"]')).toBeTruthy()
    expect(view.container.querySelector('[data-chinese-sheet="recitation-lines"]')).toBeTruthy()
    expect(view.container.textContent).not.toContain('床前明月光')
  })

  it('shows character-level diff and default Chinese error-tag hint during parent review', async () => {
    const concept = { bookId: 'zh-book', indexSha256: indexDigest, lessonId: 'l1', conceptId: 'c1', conceptTitle: '静夜思', pageId: 'p1', contentSha256: digest }
    const version = buildChineseDictationDraft({
      requestId: 'r1', paperId: 'paper-1', title: '词语听写', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest,
      source: 'wordbook', style: 'pinyin-tianzi', firstMode: 'paper', includeAudioPrompt: false, maskMode: 'clue',
      entryIds: ['w1'], pointsPerQuestion: 10,
    }, { scopeTitle: '静夜思', concept }, { entries: wordbookEntries })

    const attempt: ExamAttemptView = {
      id: 'att-1', code: 'ZH1234', paperId: 'paper-1', versionId: 'v1', versionNumber: 1, title: version.title, subject: 'chinese',
      scopeTitle: version.scopeTitle, mode: 'online', state: 'review', startedAt: 1000, expectedPageCount: 1, submittedAt: 2000,
      hintedQuestionIds: [], answers: [{ questionId: 'q1', response: '明曰', hintCount: 0, updatedAt: 2000 }],
      review: [{ questionId: 'q1', response: '明曰', status: 'incorrect', score: 0, reason: '字形不匹配' }],
      photos: [], rowRevision: 1,
    }
    const command = vi.fn(async (_sid: StudentSessionId, req: { action: string }) => {
      if (req.action === 'get-version') return { paperId: 'paper-1', versionId: 'v1', versionNumber: 1, sealed: true, version, revision: 1 }
      return attempt
    })
    const session = { id: sessionId, cwd: '/workspace/zh', projectionValues: { agentPreset: 'student' } }
    const useSessions = (selector: Function) => selector({ ids: [sessionId], byId: { [sessionId]: session } })
    const useNavigation = (selector: Function) => selector({ sequence: 0 })
    const useResource = (address: string) => address.includes('student-exams')
      ? { status: 'live', value: { papers: [], attempts: [attempt], workspaceId: 'ws' } }
      : { status: 'live', value: { kind: 'catalog', books: [chineseBook()] } }

    render(
      <ExamsPage
        useSessions={useSessions as never}
        useNavigation={useNavigation as never}
        useResource={useResource as never}
        examActions={{ command: command as never, generate: vi.fn(), pair: vi.fn(), image: vi.fn(), recognize: vi.fn() }}
        t={et}
        onMistakes={vi.fn()}
        onProfile={vi.fn()}
      />,
    )

    fireEvent.click(screen.getByRole('button', { name: examEn.manualReview }))
    const diff = await screen.findByLabelText(examEn.sheetReviewDiff)
    expect(diff.querySelector('del')?.textContent).toBe('月')
    expect(diff.querySelector('ins')?.textContent).toBe('曰')
    expect(screen.getByText(examEn.sheetSuggestedTag.replace('{tag}', examEn.sheetTagTypo))).toBeTruthy()
  })
})
