import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it, onTestFinished } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { learningStatus, learningTopics, recommendedTopic } from '../../src/student/profile/derive.ts'
import type { LearningEvidence } from '../../src/student/profile/schema.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'

const day = 86_400_000, now = Date.UTC(2026, 11, 10)
const selection = { kind: 'passage' as const, bookId: 'book', lessonId: 'lesson', indexSha256: 'a'.repeat(64) }
function answer(id: string, at: number, values: Partial<LearningEvidence> = {}): LearningEvidence {
  return { id, at, sessionId: SessionId('session'), title: 'Subtraction', question: id, answer: '26', feedback: 'Check tens', recording: false, source: 'conversation', outcome: 'correct', hint: 'independent', selection, ...values }
}
it('never treats missing assessment, unknown help or repeated same-day answers as stable', () => {
  expect(learningStatus([], now)).toBe('unknown')
  expect(learningStatus([answer('q', now, { outcome: 'unknown' })], now)).toBe('uncertain')
  expect(learningStatus([answer('q', now, { hint: 'unknown' })], now)).toBe('uncertain')
  expect(learningStatus([answer('q', now, { hint: 'assisted' })], now)).toBe('assisted')
  expect(learningStatus([answer('q', now), answer('r', now - 10), answer('s', now - 20)], now)).toBe('progress')
  expect(learningStatus([answer('q', now), answer('q', now - day), answer('q', now - 2 * day)], now)).toBe('progress')
})
it('changes state from recent evidence and review time, including regression after improvement', () => {
  const rows = [answer('q', now), answer('r', now - day), answer('s', now - 2 * day)]
  expect(learningStatus(rows, now)).toBe('stable')
  expect(learningStatus(rows, now + 7 * day)).toBe('review')
  expect(learningStatus([rows[0]!], now + day)).toBe('review')
  expect(learningStatus([answer('wrong', now + 1, { outcome: 'incorrect' }), ...rows], now + 2)).toBe('weak')
})
it('does not spread lesson evidence across concepts or reuse a changed index for practice', () => {
  const book = { book: { id: 'book', title: 'Math', subject: 'math' }, pages: [{ id: 'page', status: 'confirmed', hasContent: true }], indexState: 'current', index: { review: { candidateSha256: selection.indexSha256 }, lessons: [{ id: 'lesson', title: 'Subtraction', pageIds: ['page'], supplemental: false }], concepts: [{ id: 'tens', name: 'Borrowing tens', sources: [{ lessonId: 'lesson' }] }] } } as KnowledgeBook
  const evidence = [answer('q', now, { outcome: 'incorrect' })]
  const topics = learningTopics([book], evidence, now)
  expect(topics.find(row => row.conceptId === 'tens')).toMatchObject({ evidenceCount: 0, status: 'unknown' })
  expect(recommendedTopic(topics)).toMatchObject({ title: 'Subtraction', status: 'weak' })
  const precise = learningTopics([book], [answer('q', now, { outcome: 'incorrect', conceptId: 'tens' })], now)
  expect(recommendedTopic(precise)?.conceptId).toBe('tens')
  const stale = learningTopics([{ ...book, indexState: 'stale' }], evidence, now)
  expect(stale[0]).toMatchObject({ status: 'weak', selection: null, evidenceCount: 1 })
  expect(recommendedTopic(stale)).toBeUndefined()
})
it('persists profile, observations and original assessments while rejecting conflicting saves and duplicate notes', () => {
  const root = mkdtempSync(join(tmpdir(), 'study-profile-')), path = join(root, 'records.sqlite')
  let store = new StudentRecordStore(path, root)
  onTestFinished(() => { store.close(); rmSync(root, { recursive: true, force: true }) })
  const owner = JSON.stringify(store.courseOwner()), original = store.learningProfile.read(owner)
  const saved = store.learningProfile.command(owner, { action: 'save', revision: original.revision, fields: { name: '琪琪', grade: '二年级', progress: '减法', goal: '独立解释借位' } })
  const note = { action: 'note' as const, id: 'note', text: '解释时需要帮助' }
  store.learningProfile.command(owner, note)
  store.learningProfile.command(owner, note)
  expect(store.learningProfile.read(owner).notes).toHaveLength(1)
  expect(() => store.learningProfile.command(owner, { ...note, text: 'changed' })).toThrow()
  expect(() => store.learningProfile.command(owner, { action: 'save', revision: 0, fields: original.fields })).toThrow()
  store.learningProfile.opened(owner, 'course')
  const evaluation = { attemptId: 'answer', outcome: 'incorrect' as const, hint: 'unknown' as const, reason: 'Forgot to subtract one ten' }
  store.learningProfile.assess(owner, 'session', evaluation)
  store.learningProfile.assess(owner, 'session', evaluation)
  expect(() => store.learningProfile.assess(owner, 'session', { ...evaluation, outcome: 'correct' })).toThrow()
  store.close(); store = new StudentRecordStore(path, root)
  expect(store.learningProfile.read(owner)).toMatchObject({ fields: saved.fields, lastCourseId: 'course', notes: [{ text: note.text }] })
  expect(store.learningProfile.assessment(owner, 'session', 'answer')).toEqual(evaluation)
  expect(store.learningProfile.assessment(owner, 'other', 'answer')).toBeUndefined()
  expect(store.learningProfile.read('other').fields.name).toBe('')
})
