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
})
