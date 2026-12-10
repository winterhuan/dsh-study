import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it, onTestFinished } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { rewardKind } from '../../src/student/rewards/derive.ts'
import { rewardCommandSchema } from '../../src/student/rewards/schema.ts'
import type { LearningEvidence } from '../../src/student/profile/schema.ts'

const now = Date.UTC(2026, 11, 10), day = 86_400_000, sessionId = SessionId('main'), allows = () => true
function answer(id: string, extra: Partial<LearningEvidence> = {}): LearningEvidence {
  return { id, sessionId, at: now + 1, title: 'Addition', question: id, answer: '34', feedback: 'Try making ten', recording: false, source: 'conversation', outcome: 'incorrect', hint: 'unknown',
    selection: { kind: 'passage', bookId: 'book', lessonId: 'lesson', indexSha256: 'a'.repeat(64) }, ...extra }
}
function fixture() {
  const root = mkdtempSync(join(tmpdir(), 'study-rewards-')), path = join(root, 'records.sqlite')
  const store = new StudentRecordStore(path, root)
  onTestFinished(() => { store.close(); rmSync(root, { recursive: true, force: true }) })
  const rewards = store.learningRewards, owner = JSON.stringify(store.courseOwner())
  const view = (rows: LearningEvidence[] = [], offset = 0) => rewards.view(owner, rows, allows, now + 2 * day, offset)
  const theme = () => rewards.command(owner, { action: 'theme', revision: view().settings.revision, theme: 'ocean' }, [], allows, now)
  const claim = (id: string, rows: LearningEvidence[]) => rewards.command(owner, { action: 'claim', evidenceId: id }, rows, allows, now + 2 * day)
  return { store, rewards, owner, root, path, view, theme, claim }
}
it('starts after explicit theme choice and never converts old, untimed, empty or unreviewed evidence', () => {
  const f = fixture(), rows = [answer('old', { at: now }), answer('unknown', { at: null }), answer('no-source', { selection: undefined }), answer('no-answer', { answer: '' }), answer('no-question', { question: ' ' }), answer('no-feedback', { feedback: '' }), answer('future', { at: now + 3 * day }), answer('new')]
  expect(f.view(rows).pending).toEqual([])
  expect(() => f.claim('new', rows)).toThrow()
  f.theme()
  expect(f.view(rows).pending.map(row => row.id)).toEqual(['new'])
  for (const row of rows.slice(0, -1)) expect(() => f.claim(row.id, rows)).toThrow()
  expect(f.claim('new', rows)).toMatchObject({ added: true, receipt: { kind: 'try', step: 1 } })
  expect(f.view().count).toBe(1)
})
it('deduplicates normalized questions across sessions, regenerated aids and revised source indexes', () => {
  const f = fixture(); f.theme()
  const rows = [answer('one', { question: '１ + １？' }), answer('two', { sessionId: SessionId('other'), question: '1  +   1?', selection: { kind: 'passage', bookId: 'book', lessonId: 'lesson', indexSha256: 'b'.repeat(64) } })]
  expect(f.view(rows).pending).toHaveLength(1)
  expect(f.claim('one', rows).added).toBe(true)
  expect(f.claim('one', rows).added).toBe(false)
  expect(f.claim('two', rows)).toMatchObject({ added: false, receipt: { evidenceId: 'one' } })
  expect(f.view(rows)).toMatchObject({ count: 1, pendingTotal: 0 })
})
it('keeps receipts immutable and separates attempts from known assisted progress and concept-backed memory', () => {
  const f = fixture(); f.theme()
  const row = answer('one'), better = answer('one', { outcome: 'correct', hint: 'independent' })
  f.claim(row.id, [row])
  expect(f.claim(better.id, [better]).receipt?.kind).toBe('try')
  const independent = answer('new', { at: now + day + 1, outcome: 'correct', hint: 'independent', conceptId: 'tens' })
  const prior = answer('prior', { at: now + 1, outcome: 'correct', hint: 'independent', conceptId: 'tens' })
  expect(rewardKind(independent, [prior])).toBe('remember')
  for (const change of [{ hint: 'unknown' as const }, { hint: 'assisted' as const }, { at: null }, { at: now + 2 }, { conceptId: 'other' }, { question: 'new' }, { selection: { kind: 'passage' as const, bookId: 'book', lessonId: 'lesson', indexSha256: 'b'.repeat(64) } }]) {
    expect(rewardKind(independent, [{ ...prior, ...change }])).toBe('progress')
  }
  expect(rewardKind({ ...independent, conceptId: undefined }, [prior])).toBe('progress')
  expect(rewardKind({ ...independent, hint: 'unknown' }, [prior])).toBe('try')
  expect(rewardKind({ ...independent, hint: 'assisted' }, [prior])).toBe('progress')
})
it('filters permissions and owner identity without erasing earned receipts', () => {
  const f = fixture(); f.theme()
  const rows = [answer('private', { sessionId: SessionId('denied') }), answer('public')]
  const allowed = (id: string) => id !== 'denied'
  expect(() => f.rewards.command(f.owner, { action: 'claim', evidenceId: 'private' }, rows, allowed, now + 5)).toThrow()
  f.claim('private', rows); f.claim('public', rows)
  expect(f.rewards.view(f.owner, rows, allowed, now + 5)).toMatchObject({ count: 1, total: 1, pending: [] })
  expect(f.rewards.view('other-owner', rows, allows, now + 5)).toMatchObject({ count: 0, settings: { theme: null }, pending: [] })
  expect(f.view().count).toBe(2)
})
it('survives another connection and restart, with no replay award or theme reset', () => {
  const f = fixture(); f.theme()
  const rows = [answer('one')]
  f.claim('one', rows)
  const other = new StudentRecordStore(f.path, f.root)
  try {
    expect(other.learningRewards.command(f.owner, { action: 'claim', evidenceId: 'one' }, rows, allows, now + 5).added).toBe(false)
    other.learningRewards.command(f.owner, { action: 'theme', revision: 1, theme: 'space' }, rows, allows, now + 5)
    expect(f.view()).toMatchObject({ count: 1, settings: { theme: 'space', startedAt: now } })
  } finally { other.close() }
  const reopened = new StudentRecordStore(f.path, f.root)
  try { expect(reopened.learningRewards.view(f.owner, rows, allows, now + 6)).toMatchObject({ count: 1, pending: [], settings: { theme: 'space' } }) }
  finally { reopened.close() }
})
it('counts only new goals for family agreements and rejects stale replacement and early fulfillment', () => {
  const f = fixture(); f.theme()
  const rows = Array.from({ length: 7 }, (_, index) => answer(String(index)))
  f.claim('0', rows)
  f.rewards.command(f.owner, { action: 'agreement', revision: 1, title: 'Walk in the park' }, rows, allows, now + 5)
  expect(f.view().agreementProgress).toBe(0)
  expect(() => f.rewards.command(f.owner, { action: 'fulfill', revision: 2 }, rows, allows, now + 5)).toThrow()
  for (const row of rows.slice(1, 6)) f.claim(row.id, rows)
  expect(f.view().agreementProgress).toBe(5)
  f.rewards.command(f.owner, { action: 'fulfill', revision: 2 }, rows, allows, now + 6)
  expect(f.view().settings.agreement?.fulfilledAt).toBe(now + 6)
  expect(() => f.rewards.command(f.owner, { action: 'agreement', revision: 1, title: 'Changed' }, rows, allows, now + 7)).toThrow('已更新')
  expect(f.view().settings.agreement?.title).toBe('Walk in the park')
  f.rewards.command(f.owner, { action: 'agreement', revision: 3, title: 'Read together' }, rows, allows, now + 7)
  expect(f.view()).toMatchObject({ count: 6, agreementProgress: 0 })
})
it('paginates receipts and bounds pending answers without limiting lifetime growth', () => {
  const f = fixture(); f.theme()
  const rows = Array.from({ length: 35 }, (_, index) => answer(String(index)))
  expect(f.view(rows)).toMatchObject({ pendingTotal: 35 })
  expect(f.view(rows).pending).toHaveLength(10)
  for (const row of rows.slice(0, 25)) f.claim(row.id, rows)
  expect(f.view(rows)).toMatchObject({ count: 25, total: 25, pendingTotal: 10 })
  expect(f.view(rows).receipts).toHaveLength(20)
  expect(f.view(rows, 20).receipts).toHaveLength(5)
})
it('accepts recordings and cached classroom answers, without inventing independent performance', () => {
  const f = fixture(); f.theme()
  const rows = [answer('audio', { answer: '', recording: true }), answer('official', { source: 'classroom', outcome: 'correct', hint: 'unknown', courseId: 'course' })]
  for (const row of rows) expect(f.claim(row.id, rows).receipt?.kind).toBe('try')
})
it('rejects client-supplied award fields and blank agreements at the wire parser', () => {
  expect(rewardCommandSchema.safeParse({ action: 'claim', evidenceId: 'one', count: 100, kind: 'remember' }).success).toBe(false)
  expect(rewardCommandSchema.safeParse({ action: 'agreement', revision: 0, title: '  ' }).success).toBe(false)
})

it('does not award identical unit questions again when a classroom is regenerated', () => {
  const f = fixture(); f.theme()
  const original = answer('first', { selection: undefined, courseId: 'classroom-one', courseMaterial: { bookId: 'book', unit: 'Addition' }, question: '1 + 2?' })
  const regenerated = { ...original, id: 'second', courseId: 'classroom-two' }
  f.claim(original.id, [original])
  expect(f.claim(regenerated.id, [regenerated]).added).toBe(false)
  expect(f.view().count).toBe(1)
})
