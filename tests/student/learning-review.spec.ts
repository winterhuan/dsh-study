import { expect, it } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { learningTopics } from '../../src/student/profile/derive.ts'
import { practiceContext, weeklyReview } from '../../src/student/profile/review.ts'
import type { LearningEvidence } from '../../src/student/profile/schema.ts'

const day = 86400000, now = 1800000000000
function answer(id: string, at: number | null, extra: Partial<LearningEvidence> = {}): LearningEvidence {
  return { id, at, sessionId: SessionId('main'), title: 'Addition', question: id, answer: '34', feedback: 'Check carrying', recording: false, source: 'conversation', outcome: 'incorrect', hint: 'independent', selection: { kind: 'mistake', mistakeId: 'q', revision: 1 }, ...extra }
}
function review(rows: LearningEvidence[]) { return weeklyReview(learningTopics([], rows, now), rows, now) }
it('bounds diagnostic history and excludes undated, future and unlinked answers', () => {
  const rows = [answer('old', now - 4), answer('new', now), answer('middle', now - 1), answer('third', now - 2, { answer: 'x'.repeat(3000) }), answer('future', now + 1), answer('undated', null), (({ selection, ...row }) => row)(answer('unlinked', now))]
  const context = practiceContext(rows, true, now)
  expect(context).toContain('部分历史')
  expect(context).toContain('[truncated]')
  expect(context).not.toContain('"id":"old"')
  expect(context).not.toContain('"id":"future"')
  expect(context).not.toContain('"id":"undated"')
  expect(context).not.toContain('"id":"unlinked"')
  expect(practiceContext([], false, now)).toContain('没有可用历史')
  expect(practiceContext([answer('q', now, { feedback: 'Borrowing is misunderstood' })], false, now)).not.toEqual(practiceContext([answer('q', now, { feedback: 'Skipped a subtraction step' })], false, now))
})
it('requires a later independent success on a different question within the rolling window', () => {
  const rows = [answer('before', now - day), answer('after', now, { outcome: 'correct' })]
  expect(review(rows).improvements).toHaveLength(1)
  expect(review([rows[0]!, { ...rows[1]!, hint: 'unknown' }]).improvements).toEqual([])
  expect(review([rows[0]!, { ...rows[1]!, question: ' before ' }]).improvements).toEqual([])
  expect(review([answer('before', now - 7 * day - 1), rows[1]!]).improvements).toEqual([])
  expect(review([answer('before', now - 7 * day), rows[1]!]).improvements).toHaveLength(1)
  expect(review([answer('before', now), rows[1]!]).improvements).toEqual([])
})
it('does not combine revisions or count one repeated question as recurring difficulty', () => {
  expect(review([answer('a', now - 1), answer('b', now)]).difficulties).toHaveLength(1)
  expect(review([answer('a', now - 1), answer('b', now, { question: 'a' })]).difficulties).toEqual([])
  expect(review([answer('a', now - 1), answer('b', now, { selection: { kind: 'mistake', mistakeId: 'q', revision: 2 } })]).difficulties).toEqual([])
  expect(review([answer('a', null), answer('b', now + 1)]).count).toBe(0)
  expect(review([])).toMatchObject({ count: 0, improvements: [], difficulties: [], suggestion: null })
})
it('retains historical changes but does not recommend unavailable sources', () => {
  const rows = [answer('a', now - 1), answer('b', now)]
  const topics = learningTopics([], rows, now).map(row => ({ ...row, selection: null }))
  expect(weeklyReview(topics, rows, now)).toMatchObject({ suggestion: null, difficulties: [{ before: { id: 'a' }, after: { id: 'b' } }] })
})
