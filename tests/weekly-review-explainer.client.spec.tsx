// @vitest-environment jsdom
/** Unit and UI tests for deterministic weekly-review growth movie builder and diorama snapshots. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { buildWeeklyReviewExplainer, buildWeeklyDioramaHighlight, type WeeklyDioramaHighlight } from '../src/student/client/weekly-review-explainer.ts'
import { WeeklyReview } from '../src/student/client/weekly-review.tsx'
import { readLatestDioramaSnapshot, saveDioramaSnapshot } from '../src/student/client/diorama-snapshot.ts'
import { zh } from '../src/student/client/locales.ts'
import type { WeeklyReview as Review } from '../src/student/profile/review.ts'
import type { RewardView } from '../src/student/rewards/schema.ts'

const t = (key: keyof typeof zh) => zh[key]
afterEach(() => {
  cleanup()
  window.localStorage.clear()
})

const SAMPLE_REVIEW: Review = {
  from: Date.UTC(2026, 11, 12),
  to: Date.UTC(2026, 11, 19),
  count: 8,
  improvements: [
    {
      topic: { id: 't1', title: '平行四边形面积', lessonTitle: '多边形的面积', subject: 'math', status: 'progress', evidenceCount: 3, latestAt: Date.UTC(2026, 11, 18), selection: null },
      before: { id: 'e1', at: Date.UTC(2026, 11, 14), sessionId: 's1' as never, title: '平行四边形', question: '底 6 米高 4 米面积是多少？', answer: '30', feedback: '用了斜边', recording: false, source: 'conversation', outcome: 'incorrect', hint: 'unknown' },
      after: { id: 'e2', at: Date.UTC(2026, 11, 18), sessionId: 's1' as never, title: '平行四边形', question: '底 8 米高 3 米面积是多少？', answer: '24', feedback: '独立答对', recording: false, source: 'conversation', outcome: 'correct', hint: 'independent' },
    },
  ],
  difficulties: [
    {
      topic: { id: 't2', title: '小数除法竖式', lessonTitle: '小数除法', subject: 'math', status: 'weak', evidenceCount: 2, latestAt: Date.UTC(2026, 11, 17), selection: null },
      before: { id: 'e3', at: Date.UTC(2026, 11, 15), sessionId: 's1' as never, title: '小数除法', question: '7.2 ÷ 0.9', answer: '0.8', feedback: '小数点位移错误', recording: false, source: 'conversation', outcome: 'incorrect', hint: 'unknown' },
      after: { id: 'e4', at: Date.UTC(2026, 11, 17), sessionId: 's1' as never, title: '小数除法', question: '4.5 ÷ 0.5', answer: '0.9', feedback: '仍需练习', recording: false, source: 'conversation', outcome: 'incorrect', hint: 'unknown' },
    },
  ],
  suggestion: {
    topic: { id: 't2', title: '小数除法竖式', lessonTitle: '小数除法', subject: 'math', status: 'weak', evidenceCount: 2, latestAt: Date.UTC(2026, 11, 17), selection: null },
    evidence: { id: 'e4', at: Date.UTC(2026, 11, 17), sessionId: 's1' as never, title: '小数除法', question: '4.5 ÷ 0.5', answer: '0.9', feedback: '仍需练习', recording: false, source: 'conversation', outcome: 'incorrect', hint: 'unknown' },
  },
}

const PNG_URL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='

function rewardView(overrides: Partial<RewardView> = {}): RewardView {
  return {
    settings: { revision: 1, theme: 'ocean', startedAt: 100, agreement: null },
    count: 7,
    receipts: [],
    total: 0,
    offset: 0,
    pending: [],
    pendingTotal: 0,
    agreementProgress: 0,
    ...overrides,
  }
}

describe('buildWeeklyReviewExplainer', () => {
  it('builds a valid HyperFrames weekly recap strictly from real evidence without fabricating metrics', () => {
    const meta = buildWeeklyReviewExplainer(SAMPLE_REVIEW, '小明<script>')
    expect(meta.kind).toBe('study-explainer')
    expect(meta.scenes.map(s => s.id)).toEqual(['overview', 'improvements', 'next-step'])
    expect(meta.manifest.slides).toHaveLength(3)
    expect(meta.html).toContain('小明&lt;script&gt;')
    expect(meta.html).not.toContain('<script>的近七天')
    expect(meta.html).toContain('平行四边形面积')
    expect(meta.html).toContain('小数除法竖式')
    expect(meta.html).toContain('不代表学习时长、发音评分或知识掌握率')
  })

  it('inserts a validated diorama scene with a real PNG snapshot and real collection facts', () => {
    const diorama: WeeklyDioramaHighlight = {
      theme: 'ocean',
      count: 7,
      unlockedNames: ['第一枚贝壳', '爱动脑的海獭'],
      recentMarksInWindow: 3,
      snapshotDataUrl: PNG_URL,
      agreementTitle: '周末去公园',
      agreementProgress: 2,
      agreementFulfilled: false,
    }
    const meta = buildWeeklyReviewExplainer(SAMPLE_REVIEW, '乐乐', diorama)
    expect(meta.scenes.map(s => s.id)).toEqual(['overview', 'diorama', 'improvements', 'next-step'])
    expect(meta.manifest.slides).toHaveLength(4)
    expect(meta.manifest.slides[1]?.sceneId).toBe('diorama')
    expect(meta.manifest.slides[1]?.fragmentNarrations?.[0]).toContain('海洋探险')
    expect(meta.html).toContain('本周成长生态箱')
    expect(meta.html).toContain('海洋探险')
    expect(meta.html).toContain('第一枚贝壳')
    expect(meta.html).toContain('爱动脑的海獭')
    expect(meta.html).toContain('周末去公园')
    expect(meta.html).toContain(`src="${PNG_URL}"`)
    expect(meta.html).toContain('<img')
    expect(meta.duration).toBeGreaterThan(15)
  })

  it('falls back to a theme-colored collection card when no valid PNG snapshot is available', () => {
    const meta = buildWeeklyReviewExplainer(SAMPLE_REVIEW, '乐乐', {
      theme: 'forest',
      count: 5,
      unlockedNames: ['第一株小芽', '好奇的小狐狸'],
      recentMarksInWindow: 2,
      snapshotDataUrl: 'javascript:alert(1)',
    })
    expect(meta.scenes.map(s => s.id)).toEqual(['overview', 'diorama', 'improvements', 'next-step'])
    expect(meta.html).not.toContain('javascript:alert(1)')
    expect(meta.html).not.toContain('<img')
    expect(meta.html).toContain('森林漫游')
    expect(meta.html).toContain('第一株小芽')
    expect(meta.html).toContain('好奇的小狐狸')
    expect(meta.html).toContain('diorama-fallback')
  })

  it('opens the deterministic weekly recap movie from WeeklyReview UI', async () => {
    render(
      <WeeklyReview
        review={SAMPLE_REVIEW}
        learnerName="乐乐"
        partial={false}
        available
        open={() => {}}
        practice={() => {}}
        t={t}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: zh.wkMovieBtn }))
    const dialog = await screen.findByRole('dialog')
    expect(dialog).toBeTruthy()
    expect(await screen.findByTitle('乐乐的近七天学习回顾')).toBeTruthy()
  })

  it('wires real rewards and a stored snapshot into the WeeklyReview movie', async () => {
    saveDioramaSnapshot({ theme: 'ocean', dataUrl: PNG_URL, capturedAt: 10, unlockedCount: 2 })
    const rewards = rewardView({
      count: 7,
      receipts: [
        { evidenceId: 'e1', sessionId: 's1' as never, kind: 'try', at: SAMPLE_REVIEW.from + 1, step: 5, question: 'q1' },
        { evidenceId: 'e2', sessionId: 's1' as never, kind: 'progress', at: SAMPLE_REVIEW.to - 1, step: 6, question: 'q2' },
        { evidenceId: 'e3', sessionId: 's1' as never, kind: 'progress', at: SAMPLE_REVIEW.from - 1, step: 4, question: 'q3' },
      ],
      settings: { revision: 1, theme: 'ocean', startedAt: 100, agreement: { title: '周末去公园', start: 4, fulfilledAt: null } },
      agreementProgress: 2,
    })
    render(
      <WeeklyReview
        review={SAMPLE_REVIEW}
        learnerName="乐乐"
        partial={false}
        available
        rewards={rewards}
        open={() => {}}
        practice={() => {}}
        t={t}
      />,
    )
    fireEvent.click(screen.getByRole('button', { name: zh.wkMovieBtn }))
    const dialog = await screen.findByRole('dialog')
    const frame = dialog.querySelector('iframe')
    const html = frame?.getAttribute('srcdoc') ?? frame?.srcdoc ?? ''
    expect(html).toContain('本周成长生态箱')
    expect(html).toContain('第一枚贝壳')
    expect(html).toContain('爱动脑的海獭')
    expect(html).toContain(PNG_URL)
    expect(html).toContain('data-start="5"')
  })
})

describe('diorama snapshots', () => {
  it('stores at most two recent snapshots, overwrites the same theme and reads the latest matching theme', () => {
    saveDioramaSnapshot({ theme: 'ocean', dataUrl: PNG_URL, capturedAt: 1, unlockedCount: 1 })
    saveDioramaSnapshot({ theme: 'forest', dataUrl: PNG_URL, capturedAt: 2, unlockedCount: 2 })
    expect(readLatestDioramaSnapshot()?.theme).toBe('forest')
    expect(readLatestDioramaSnapshot('ocean')?.unlockedCount).toBe(1)

    saveDioramaSnapshot({ theme: 'ocean', dataUrl: PNG_URL, capturedAt: 3, unlockedCount: 3 })
    const stored: unknown = JSON.parse(window.localStorage.getItem('study-diorama-snapshots:v1') ?? '[]')
    expect(Array.isArray(stored) && stored.length).toBe(2)
    expect(readLatestDioramaSnapshot('ocean')?.unlockedCount).toBe(3)
    expect(readLatestDioramaSnapshot('ocean')?.capturedAt).toBe(3)

    saveDioramaSnapshot({ theme: 'space', dataUrl: PNG_URL, capturedAt: 4, unlockedCount: 1 })
    const after: unknown = JSON.parse(window.localStorage.getItem('study-diorama-snapshots:v1') ?? '[]')
    expect(Array.isArray(after) && after.length).toBe(2)
    expect(readLatestDioramaSnapshot()?.theme).toBe('space')
    expect(readLatestDioramaSnapshot('forest')).toBeUndefined()
  })

  it('rejects unsafe URLs, oversized payloads and corrupt storage without throwing', () => {
    saveDioramaSnapshot({ theme: 'ocean', dataUrl: 'javascript:alert(1)', capturedAt: 1, unlockedCount: 1 })
    saveDioramaSnapshot({ theme: 'ocean', dataUrl: 'data:image/svg+xml,<svg/>', capturedAt: 1, unlockedCount: 1 })
    saveDioramaSnapshot({ theme: 'ocean', dataUrl: `data:image/png;base64,${'A'.repeat(400_001)}`, capturedAt: 1, unlockedCount: 1 })
    expect(window.localStorage.getItem('study-diorama-snapshots:v1')).toBeNull()
    expect(readLatestDioramaSnapshot()).toBeUndefined()

    window.localStorage.setItem('study-diorama-snapshots:v1', '{not-json')
    expect(readLatestDioramaSnapshot()).toBeUndefined()
  })

  it('derives a highlight only from real reward theme, receipts and unlock thresholds', () => {
    expect(buildWeeklyDioramaHighlight(rewardView({ settings: { revision: 0, theme: null, startedAt: null, agreement: null }, count: 0 }))).toBeNull()
    const highlight = buildWeeklyDioramaHighlight(rewardView({
      count: 7,
      receipts: [
        { evidenceId: 'a', sessionId: 's1' as never, kind: 'try', at: SAMPLE_REVIEW.from + 5, step: 6, question: null },
        { evidenceId: 'b', sessionId: 's1' as never, kind: 'try', at: SAMPLE_REVIEW.from - 5, step: 4, question: null },
      ],
      settings: { revision: 1, theme: 'forest', startedAt: 1, agreement: { title: '一起读绘本', start: 1, fulfilledAt: 5 } },
      agreementProgress: 5,
    }), { from: SAMPLE_REVIEW.from, to: SAMPLE_REVIEW.to })
    expect(highlight?.theme).toBe('forest')
    expect(highlight?.unlockedNames).toEqual(['第一株小芽', '好奇的小狐狸'])
    expect(highlight?.recentMarksInWindow).toBe(1)
    expect(highlight?.agreementTitle).toBe('一起读绘本')
    expect(highlight?.agreementFulfilled).toBe(true)
  })
})
