// @vitest-environment jsdom
/** Unit and UI tests for deterministic weekly-review growth movie builder. */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { buildWeeklyReviewExplainer } from '../src/student/client/weekly-review-explainer.ts'
import { WeeklyReview } from '../src/student/client/weekly-review.tsx'
import { zh } from '../src/student/client/locales.ts'
import type { WeeklyReview as Review } from '../src/student/profile/review.ts'

const t = (key: keyof typeof zh) => zh[key]
afterEach(() => cleanup())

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
})
