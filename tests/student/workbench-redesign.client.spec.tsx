// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { LearningSidebar } from '../../src/student/client/workbench.tsx'
import { en } from '../../src/student/client/locales.ts'
import type { LearningProfileView } from '../../src/student/profile/schema.ts'

afterEach(cleanup)

const t = (key: keyof typeof en) => en[key]
const sessionId = SessionId('phase3-wb')
const selection = { kind: 'passage' as const, bookId: 'book-1', lessonId: 'lesson-1', indexSha256: 'a'.repeat(64) }

const sampleDossier: LearningProfileView = {
  profile: {
    revision: 1,
    fields: { name: 'Mina', grade: 'Grade 3', progress: 'Unit 4', goal: 'Master fractions' },
    notes: [],
    lastCourseId: 'course-1',
    courseProgress: { 'course-1': 'active' },
  },
  topics: [
    {
      id: 'topic-math',
      title: 'Fraction basics',
      lessonTitle: 'Unit 4 Fractions',
      subject: 'math',
      status: 'weak',
      evidenceCount: 2,
      latestAt: 1_700_000_000_000,
      selection,
    },
  ],
  evidence: [
    {
      id: 'ev-1',
      at: 1_700_000_000_000,
      sessionId,
      title: 'Unit 4 Fractions',
      question: '1/2 + 1/2 = ?',
      answer: '1',
      feedback: 'Well done',
      recording: false,
      outcome: 'correct',
      hint: 'independent',
      source: 'conversation',
      selection,
    },
  ],
  total: 1,
  offset: 0,
  partial: false,
  rewards: {
    settings: { revision: 1, theme: 'ocean', startedAt: 1_700_000_000_000, agreement: null },
    count: 2,
    receipts: [],
    pending: [],
    pendingTotal: 1,
    total: 0,
    offset: 0,
    agreementProgress: 0,
  },
}

const sampleLesson = {
  id: 'course-1',
  learnerId: 'student',
  termId: 'term',
  title: 'Fractions interactive lesson',
  subject: 'math' as const,
  status: 'ready' as const,
  createdAt: '2026-12-10T00:00:00Z',
  updatedAt: '2026-12-10T00:00:00Z',
  requirement: 'Fractions',
}

function renderWorkbench() {
  const useResource = (address: string) => {
    if (!address) return { status: 'pending' }
    if (address.includes('student-profile')) return { status: 'live', value: sampleDossier }
    if (address.includes('student-knowledge')) return { status: 'live', value: { kind: 'catalog', books: [] } }
    if (address.includes('student-mistakes')) return { status: 'live', value: { rows: [] } }
    return { status: 'live', value: { status: 'valid', data: { learnerId: 'student', termId: 'term', catalog: { lessons: [sampleLesson] } } } }
  }

  return render(
    <LearningSidebar
      sessionId={sessionId}
      visible
      pending={false}
      running={false}
      t={t}
      useResource={useResource as never}
      rewardCommand={vi.fn()}
      startTutoring={vi.fn(async () => {})}
      submitCourse={vi.fn(async () => {})}
      notify={vi.fn()}
      openLesson={vi.fn(async () => ({ status: 'opened' }))}
      prepareLesson={vi.fn(async () => {})}
      openKnowledge={vi.fn()}
      draftTutoring={vi.fn()}
      profileActions={{ update: vi.fn(), openSession: vi.fn(async () => {}) }}
    />,
  )
}

describe('Phase 3 Workbench & Parent mode redesign', () => {
  it('mounts on the unified study-surface and visually separates learner mode from parent mode', () => {
    const { container } = renderWorkbench()
    const root = screen.getByRole('region', { name: en.wbTitle })
    expect(root.classList.contains('study-surface')).toBe(true)
    expect(root.getAttribute('data-study-mode')).toBe('learner')

    // Primary learner navigation marks Today as current and shows pending rewards badge
    const todayTab = screen.getByRole('button', { name: en.wbTabToday })
    expect(todayTab.getAttribute('aria-current')).toBe('page')
    expect(container.querySelector('[data-study-home]')).toBeTruthy()
    expect(container.querySelector('[data-subject="math"]')).toBeTruthy()

    // Entering parent mode switches visual mode, shows parent header & dossier, and hides learner tabs
    fireEvent.click(screen.getByRole('button', { name: en.wbProfile }))
    expect(root.getAttribute('data-study-mode')).toBe('parent')
    expect(container.querySelector('[data-study-parent-header]')).toBeTruthy()
    expect(container.querySelector('[data-study-parent-view]')).toBeTruthy()
    expect(screen.queryByRole('navigation', { name: en.wbNavLabel })).toBeNull()

    // Exiting parent mode restores learner mode and primary tabs
    fireEvent.click(screen.getByRole('button', { name: en.wbExitParent }))
    expect(root.getAttribute('data-study-mode')).toBe('learner')
    expect(screen.getByRole('navigation', { name: en.wbNavLabel })).toBeTruthy()
  })

  it('lazy-loads LearningRewards when switching to the Rewards learner tab', async () => {
    renderWorkbench()
    fireEvent.click(screen.getByRole('button', { name: new RegExp(en.wbTabRewards) }))
    expect(await screen.findByRole('tab', { name: en.rwCollection })).toBeTruthy()
  })
})
