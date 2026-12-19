// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { CadenceEntry } from '../../src/student/client/cadence-entry.tsx'
import { CadencePanel, type CadenceActions } from '../../src/student/client/cadence-panel.tsx'
import { en } from '../../src/student/client/locales.ts'
import type { CadenceView } from '../../src/student/types.ts'

afterEach(cleanup)

const t = (key: keyof typeof en) => en[key]
const HASH = 'b'.repeat(64)

function sampleCadence(): CadenceView {
  return {
    todayKey: '2026-12-19',
    weekKey: '2026-W51',
    monthKey: '2026-12',
    recommendedPeriod: 'weekly',
    periods: {
      daily: {
        period: 'daily',
        windowKey: '2026-12-19',
        fromDate: '2026-12-19',
        toDate: '2026-12-19',
        lessons: [
          {
            key: 'book-math:l1', bookId: 'book-math', bookTitle: 'Grade 2 Math', lessonId: 'l1', lessonTitle: '1.1 Subtraction',
            subject: 'math', sources: ['evidence'], status: 'progress', retentionStage: 'daily', due: false,
            evidenceCount: 1, workbookReadyPages: 2, reviewedInWindow: false, manualDone: false,
            selection: { kind: 'passage', bookId: 'book-math', lessonId: 'l1', indexSha256: HASH },
          },
        ],
        mistakes: [
          {
            mistakeId: 'm1', revision: 1, subject: 'math', sourceTitle: 'Workbook p.6', number: '2',
            stemExcerpt: '54 - 28 = ?', status: 'weak', retentionStage: 'new', reviewedInWindow: false, manualDone: false,
          },
        ],
        notebookDue: { english: 2, chinese: 0, math: 1 },
        totalItems: 2,
        doneItems: 0,
        examVersionIds: [],
        availablePaperQuestions: { math: 4, chinese: 0, english: 0 },
      },
      weekly: {
        period: 'weekly',
        windowKey: '2026-W51',
        fromDate: '2026-12-14',
        toDate: '2026-12-20',
        lessons: [
          {
            key: 'book-math:l1', bookId: 'book-math', bookTitle: 'Grade 2 Math', lessonId: 'l1', lessonTitle: '1.1 Subtraction',
            subject: 'math', sources: ['evidence'], status: 'progress', retentionStage: 'weekly', due: false,
            evidenceCount: 3, workbookReadyPages: 2, reviewedInWindow: true, manualDone: false,
            selection: { kind: 'passage', bookId: 'book-math', lessonId: 'l1', indexSha256: HASH },
          },
        ],
        mistakes: [],
        notebookDue: { english: 2, chinese: 0, math: 1 },
        totalItems: 1,
        doneItems: 1,
        examVersionIds: ['ver-w1'],
        availablePaperQuestions: { math: 5, chinese: 2, english: 0 },
      },
      monthly: {
        period: 'monthly',
        windowKey: '2026-12',
        fromDate: '2026-12-01',
        toDate: '2026-12-31',
        lessons: [],
        mistakes: [],
        notebookDue: { english: 0, chinese: 0, math: 0 },
        totalItems: 0,
        doneItems: 0,
        examVersionIds: [],
        availablePaperQuestions: { math: 0, chinese: 0, english: 0 },
      },
    },
    disciplines: {
      math: {
        totalMistakes: 2,
        uncorrected: 1,
        redoneAwaitingVariant: 1,
        mastered: 0,
        rechecked: 0,
        focusItems: [
          { mistakeId: 'm2', revision: 1, sourceTitle: 'Workbook p.8', number: '3', stemExcerpt: '63 - 19 = ?', stage: 'redone', originalPassed: true, variantPassed: false },
        ],
      },
      english: {
        todayDone: false,
        streakDays: 3,
        gapDays: 1,
        lastActiveDate: '2026-12-18',
        recentDays: [
          { date: '2026-12-13', done: false },
          { date: '2026-12-14', done: false },
          { date: '2026-12-15', done: false },
          { date: '2026-12-16', done: true },
          { date: '2026-12-17', done: true },
          { date: '2026-12-18', done: true },
          { date: '2026-12-19', done: false },
        ],
        dueVocabCount: 4,
        recommendedLesson: { bookId: 'book-en', lessonId: 'unit-9', title: 'Unit 9' },
      },
      chinese: {
        todayCount: 0,
        weekCount: 1,
        weekChars: 400,
        monthCount: 2,
        monthChars: 1200,
        totalCount: 2,
        totalChars: 1200,
        totalPages: 5,
        workbookPassageTotal: 10,
        workbookPassageRead: 1,
        booksReading: 1,
        booksFinished: 0,
        libraryPassageCount: 2,
        genreCounts: { story: 2, science: 0, fable: 0, poem: 0, info: 0 },
        leastReadGenre: 'science',
        activeBooks: [],
        recommendedPassages: [
          { sourceKey: 'wb:p40:5', title: '《小动物过冬》', lessonTitle: '识字4', pageNumber: 40, chars: 260, excerpt: '秋风刮起来了…', content: '秋风刮起来了，小青蛙、小燕子和小蜜蜂商量过冬。' },
        ],
        recentReadings: [],
      },
    },
  }
}

it('renders CadenceEntry with daily/weekly/monthly shortcuts and opens the chosen period', () => {
  const open = vi.fn()
  render(<CadenceEntry data={sampleCadence()} open={open} t={t} />)
  expect(screen.getByText(new RegExp(en.cadWeekly))).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: /Daily · 0\/2/ }))
  expect(open).toHaveBeenCalledWith('daily')
  fireEvent.click(screen.getByRole('button', { name: /Monthly · 0\/0/ }))
  expect(open).toHaveBeenCalledWith('monthly')
})

it('toggles review completion, launches mistake redo and builds a period paper without manual lesson logging', async () => {
  const command = vi.fn(async () => ({ checkIn: { period: 'daily' as const, windowKey: '2026-12-19', completedLessonKeys: ['book-math:l1'], completedMistakeIds: [], examVersionIds: [], updatedAt: 1 } }))
  const createPaper = vi.fn(async () => ({ versionId: 'ver-new', paperId: 'p1', versionNumber: 1, status: 'draft' as const, version: {} as never }))
  const openExamVersion = vi.fn()
  const onPractice = vi.fn(async () => {})
  const onRefresh = vi.fn()
  const notify = vi.fn()
  const actions: CadenceActions = { command, createPaper, openExamVersion }

  render(<CadencePanel
    sessionId={SessionId('s1')}
    data={sampleCadence()}
    initialPeriod="daily"
    actions={actions}
    onPractice={onPractice}
    onRefresh={onRefresh}
    notify={notify}
    t={t}
    busy={false}
  />)

  // Mark lesson reviewed
  fireEvent.click(screen.getAllByRole('button', { name: en.cadMarkDone })[0]!)
  await waitFor(() => expect(command).toHaveBeenCalledWith(SessionId('s1'), {
    action: 'complete-item',
    period: 'daily',
    windowKey: '2026-12-19',
    itemKind: 'lesson',
    itemKey: 'book-math:l1',
    done: true,
  }))

  // Redo mistake in daily window
  fireEvent.click(screen.getByRole('button', { name: en.cadRedoMistake }))
  await waitFor(() => expect(onPractice).toHaveBeenCalledWith({ kind: 'mistake', mistakeId: 'm1', revision: 1 }))

  // Switch to weekly and generate math review paper
  fireEvent.click(screen.getByRole('tab', { name: en.cadWeekly }))
  fireEvent.click(screen.getByRole('button', { name: /Build Math paper \(5 available\)/ }))
  await waitFor(() => expect(createPaper).toHaveBeenCalledWith(SessionId('s1'), expect.objectContaining({
    period: 'weekly',
    windowKey: '2026-W51',
    subject: 'math',
    firstMode: 'online',
  })))
  expect(notify).toHaveBeenCalledWith(en.cadPaperCreated, true)

  // Open existing paper
  fireEvent.click(screen.getByRole('button', { name: /Open paper #1/ }))
  expect(openExamVersion).toHaveBeenCalledWith(SessionId('s1'), 'ver-w1')

  // English daily touch
  fireEvent.click(screen.getByRole('button', { name: en.cadEnglishTouchBtn }))
  await waitFor(() => expect(command).toHaveBeenCalledWith(SessionId('s1'), {
    action: 'english-touch',
    date: '2026-12-19',
    kind: 'listening',
  }))

  // Chinese workbook reading passage mark read
  fireEvent.click(screen.getByRole('button', { name: en.cadChineseMarkRead }))
  await waitFor(() => expect(command).toHaveBeenCalledWith(SessionId('s1'), expect.objectContaining({
    action: 'log-reading',
    date: '2026-12-19',
    title: '《小动物过冬》',
    category: 'workbook',
    sourceKey: 'wb:p40:5',
  })))
})
