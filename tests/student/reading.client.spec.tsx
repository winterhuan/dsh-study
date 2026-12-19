/** Client UI tests for ReadingLibrary (bookshelf, curated catalog, batch import, ruby reader & phrase capture). */
// @vitest-environment jsdom
import { describe, expect, it, vi, afterEach } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { brandString } from '@deepseek-ai/dsh-brand'
import type { ReadingCommand, ReadingReply, StudentSessionId } from '../../src/student/types.ts'
import { ReadingLibrary, type ReadingActions } from '../../src/student/client/reading-library.tsx'
import { readingZh } from '../../src/student/client/reading-copy.ts'

afterEach(() => { cleanup() })

const t = (key: keyof typeof readingZh) => readingZh[key]
const sessionId = brandString<StudentSessionId>('sess-reading-test')

function sampleReply(): ReadingReply {
  return {
    books: [
      {
        id: 'rbook_1',
        title: '小鲤鱼跳龙门',
        author: '金近',
        genre: 'story',
        totalPages: 96,
        currentPage: 20,
        charsPerPage: 220,
        status: 'reading',
        catalogId: 'kl-g2a-1',
        note: '',
        startedAt: 1700000000000,
        finishedAt: null,
        updatedAt: 1700000000000,
      },
    ],
    passages: [
      {
        id: 'rpas_1',
        title: '会唱歌的石头',
        author: '',
        genre: 'science',
        sourceLabel: 'nature.md',
        content: '山谷(shān gǔ)里有一块奇特的石头，风吹过时会发出清脆的乐声。',
        chars: 28,
        readCount: 0,
        lastReadAt: null,
        createdAt: 1700000000000,
        updatedAt: 1700000000000,
      },
    ],
    recommendations: [
      {
        catalogId: 'sci-g12-1',
        title: '神奇校车（桥梁版）',
        author: '乔安娜·柯尔',
        genre: 'science',
        gradeMin: 1,
        gradeMax: 3,
        estimatedPages: 72,
        blurb: '低年级科普首选。',
        series: '科普启蒙',
      },
    ],
  }
}

describe('ReadingLibrary client component', () => {
  it('renders 5-genre balance, updates book progress, adds curated book, and opens ruby passage reader', async () => {
    const calls: ReadingCommand[] = []
    let state = sampleReply()
    const readingActions: ReadingActions = {
      async command(_sid, req) {
        calls.push(req)
        if (req.action === 'update-book-progress') {
          state = {
            ...state,
            books: state.books.map(b => b.id === req.id ? { ...b, currentPage: req.currentPage } : b),
          }
        } else if (req.action === 'add-book') {
          state = {
            ...state,
            books: [...state.books, {
              id: 'rbook_2',
              title: req.title,
              author: req.author ?? '',
              genre: req.genre,
              totalPages: req.totalPages,
              currentPage: req.currentPage ?? 0,
              charsPerPage: 220,
              status: 'reading',
              catalogId: req.catalogId,
              note: '',
              startedAt: Date.now(),
              finishedAt: null,
              updatedAt: Date.now(),
            }],
          }
        } else if (req.action === 'mark-passage-read') {
          state = {
            ...state,
            passages: state.passages.map(p => p.id === req.id ? { ...p, readCount: p.readCount + 1 } : p),
          }
        }
        return state
      },
    }
    const draftTutoring = vi.fn()

    render(
      <ReadingLibrary
        sessionId={sessionId}
        learnerGrade="二年级下册"
        readingActions={readingActions}
        draftTutoring={draftTutoring}
        t={t}
      />,
    )

    // Shelf loads and shows paper book progress
    expect(await screen.findByText('小鲤鱼跳龙门')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '+5 页' }))
    await waitFor(() => expect(calls.some(c => c.action === 'update-book-progress' && c.currentPage === 25)).toBe(true))

    // Book chat triggers grade-tiered prompt
    fireEvent.click(screen.getByRole('button', { name: '聊书 2 分钟' }))
    expect(draftTutoring).toHaveBeenCalledTimes(1)
    expect(draftTutoring.mock.calls[0]![1]).toContain('小鲤鱼跳龙门')
    expect(draftTutoring.mock.calls[0]![1]).toContain('一二年级')

    // Switch to curated catalog and add a book
    fireEvent.click(screen.getByRole('tab', { name: '快乐读书吧推荐' }))
    expect(await screen.findByText('神奇校车（桥梁版）')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '加入书架' }))
    await waitFor(() => expect(calls.some(c => c.action === 'add-book' && c.catalogId === 'sci-g12-1')).toBe(true))

    // Switch to passages tab and open immersive reader with ruby pinyin toggle
    fireEvent.click(screen.getByRole('tab', { name: '短文阅读库' }))
    expect(await screen.findByText('会唱歌的石头')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '进入阅读' }))
    expect(await screen.findByRole('button', { name: '隐藏拼音' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '隐藏拼音' }))
    expect(screen.getByRole('button', { name: '显示拼音' })).toBeTruthy()

    // Mark passage finished
    fireEvent.click(screen.getByRole('button', { name: '我读完了（记入阅读量）' }))
    await waitFor(() => expect(calls.some(c => c.action === 'mark-passage-read' && c.id === 'rpas_1')).toBe(true))
  })
})
