import { DatabaseSync } from 'node:sqlite'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { randomUUID, createHash } from 'node:crypto'
import { expect, it, onTestFinished } from 'vitest'
import { LearningStore, learningHash } from '../../src/student/learning/activity-store.ts'
import { sourceSchema, questionInputSchema, type LearningActivity, type LearningCommand } from '../../src/student/learning/activity-schema.ts'

const owner = { learnerId: 'child', termId: 'term' }, session = 'current-session'
const source = sourceSchema.parse({ title: 'A question', subject: 'math', hash: 'a'.repeat(64), selection: { kind: 'mistake', mistakeId: 'original', revision: 1 }, text: '27 + 8 = ?', images: [], original: { answer: '34', reference: '35', note: 'Make ten first', judgment: 'wrong', grading: 'parent' } })
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'learning-records-')), path = join(root, 'records.sqlite')
  let db = new DatabaseSync(path), store = new LearningStore(db)
  onTestFinished(async () => { db.close(); await rm(root, { recursive: true, force: true }) })
  return { get store() { return store }, db, reopen() { db.close(); db = new DatabaseSync(path); store = new LearningStore(db); return store }, start(requestId = randomUUID()) { return store.start(owner, session, requestId, { requestId }, source, []) } }
}
const common = (a: LearningActivity) => ({ id: a.id, requestId: randomUUID(), revision: a.revision })
function answer(a: LearningActivity, text = '35'): Extract<LearningCommand, { action: 'answer' }> {
  const q = a.questions.find(q => q.id === a.checkpoint.questionId)!
  return { ...common(a), action: 'answer', questionId: q.id, questionRevision: q.revision, instance: q.instance, nonce: q.nonce, answer: text, skipped: false }
}
it('persists source, checkpoint, answer and pending delivery atomically; retries and old cards cannot create new attempts', async () => {
  const f = await fixture(), first = f.start('start')
  let a = f.store.command(owner, session, { ...common(first), action: 'checkpoint', checkpoint: { ...first.checkpoint, draft: '35' }, state: 'paused' })
  a = f.reopen().get(owner, first.id, session)
  expect(a.checkpoint.draft).toBe('35'); expect(a.state).toBe('paused')
  a = f.store.command(owner, session, { ...common(a), action: 'resume' })
  const command = answer(a)
  a = f.store.command(owner, session, command)
  expect(a.attempts).toHaveLength(1)
  expect(f.store.command(owner, session, command).attempts).toHaveLength(1)
  expect(() => f.store.command(owner, session, { ...command, answer: '36' })).toThrow('内容已改变')
  expect(() => f.store.command(owner, session, { ...command, revision: a.revision, requestId: randomUUID() })).toThrow('题卡已过期')
  expect(f.store.deliveries(owner, session).map(d => d.state)).toEqual(['pending', 'pending'])
  expect(f.reopen().get(owner, a.id).attempts[0]?.answer).toBe('35')
  expect(f.store.priorStart(owner, session, 'start', { requestId: 'start' })?.id).toBe(a.id)
  expect(f.store.get(owner, a.id).source.original?.answer).toBe('34')
})
it('rolls back the answer if the durable delivery insert fails', async () => {
  const f = await fixture(), a = f.start()
  f.db.exec("CREATE TRIGGER reject_delivery BEFORE INSERT ON learning_delivery BEGIN SELECT RAISE(ABORT,'disk full'); END")
  expect(() => f.store.command(owner, session, answer(a))).toThrow('disk full')
  expect(f.store.get(owner, a.id)).toEqual(a)
})
it('guards owner, session and stale revisions; accepted retries return current state', async () => {
  const f = await fixture(), a = f.start(), command = { ...common(a), action: 'checkpoint' as const, checkpoint: { ...a.checkpoint, draft: 'first tab' } }
  const updated = f.store.command(owner, session, command)
  expect(() => f.store.get({ ...owner, learnerId: 'other' }, a.id)).toThrow('学习者')
  expect(() => f.store.get({ ...owner, termId: 'other' }, a.id)).toThrow('学期')
  expect(() => f.store.get(owner, a.id, 'another-session')).toThrow('所属的会话')
  expect(() => f.store.command(owner, session, { ...command, requestId: randomUUID(), checkpoint: { ...command.checkpoint, draft: 'stale tab' } })).toThrow('另一处更新')
  expect(f.store.command(owner, session, command).revision).toBe(updated.revision)
})
it('keeps hinted attempts separate; only explicit independent human resolution suppresses prior evidence', async () => {
  const f = await fixture(); let a = f.start()
  a = f.store.command(owner, session, { ...common(a), action: 'hint', questionId: a.questions[0]!.id, hint: 0 })
  a = f.store.command(owner, session, answer(a))
  const hinted = a.attempts[0]!
  expect(hinted.hints).toEqual([0])
  expect(f.store.recommendations(owner).filter(r => r.reason === 'hint')).toHaveLength(1)
  a = f.store.feedback(owner, session, a.id, hinted.id, 'tutor', 'Looks right', 'resolved')
  expect(f.store.recommendations(owner).some(r => r.reason === 'hint')).toBe(true)
  a = f.store.command(owner, session, { ...common(a), action: 'retry', questionId: a.questions[0]!.id })
  a = f.store.command(owner, session, answer(a))
  expect(a.attempts.map(attempt => attempt.hints)).toEqual([[0], []])
  a = f.store.command(owner, session, { ...common(a), action: 'confirm', attemptId: a.attempts[1]!.id, judgment: 'resolved', text: 'Parent checked' })
  expect(f.store.recommendations(owner)).toEqual([])
  expect(a.attempts[0]).toMatchObject({ answer: '35', hints: [0] })
})
it('dismisses only the observed evidence and retains new evidence; skip and unknown feedback are not weaknesses', async () => {
  const f = await fixture(); let a = f.start()
  f.store.dismiss(owner, a.id)
  expect(f.store.recommendations(owner)).toEqual([])
  a = f.store.command(owner, session, { ...common(a), action: 'hint', questionId: a.questions[0]!.id, hint: 0 })
  a = f.store.command(owner, session, answer(a))
  const rec = f.store.recommendations(owner)[0]!
  f.store.dismiss(owner, rec.id)
  expect(f.store.recommendations(owner)).toEqual([])
  a = f.store.command(owner, session, { ...common(a), action: 'retry', questionId: a.questions[0]!.id })
  a = f.store.command(owner, session, { ...answer(a, ''), skipped: true })
  expect(f.store.recommendations(owner)).toEqual([])
})
it('retains original asset bytes and validates transcript revisions, boundaries and review before sentence evidence', async () => {
  const f = await fixture(), bytes = Buffer.from('original audio'), sha256 = createHash('sha256').update(bytes).digest('hex')
  const audio = { id: 'audio', bookId: 'book', lessonId: 'lesson', pageIds: ['page'], title: 'Listen', description: '', filename: 'audio.wav', path: '.study/textbooks/book/audio/original.wav', sha256, mediaType: 'audio/wav' as const, byteLength: bytes.length, duration: 4, createdAt: 1 }
  const base = { bookId: 'book', audioId: 'audio', sha256 }
  const draft = f.store.saveTranscript({ ...base, action: 'save', requestId: 'draft', revision: 0, segments: [{ id: 'first', start: 0, end: 1.5, text: 'Hello.' }, { id: 'second', start: 2, end: 4, text: 'How are you?' }] }, 4)
  expect(() => f.store.saveTranscript({ ...base, action: 'save', requestId: 'invalid', revision: 1, segments: [{ id: 'first', start: 3, end: 6, text: 'Outside' }] }, 4)).toThrow()
  const reviewed = f.store.saveTranscript({ ...base, action: 'review', requestId: 'review', revision: draft.revision }, 4)
  let a = f.store.start(owner, session, 'listen', { kind: 'audio' }, { ...source, original: undefined, selection: { kind: 'audio', bookId: 'book', lessonId: 'lesson', indexSha256: 'b'.repeat(64), audioId: 'audio', sha256 }, audio, transcript: reviewed }, [{ hash: sha256, bytes, mediaType: audio.mediaType }])
  expect(f.store.asset(owner, a.id, sha256).data).toBe(bytes.toString('base64'))
  expect(() => f.store.asset(owner, a.id, 'b'.repeat(64))).toThrow('不属于')
  a = f.store.command(owner, session, { ...common(a), action: 'event', kind: 'not-heard', segmentId: 'first' })
  expect(f.store.recommendations(owner)[0]?.reason).toBe('listening')
  a = f.store.command(owner, session, { ...common(a), action: 'event', kind: 'heard', segmentId: 'first' })
  expect(f.store.recommendations(owner)).toEqual([])
  const changed = f.store.saveTranscript({ ...base, action: 'save', requestId: 'edit', revision: reviewed.revision, segments: [{ id: 'first', start: 0.1, end: 1.4, text: 'Hello!' }] }, 4)
  expect(changed.state).toBe('draft')
  expect(f.reopen().get(owner, a.id).source.transcript).toEqual(reviewed)
  expect(f.store.transcript('audio', 'c'.repeat(64))?.state).toBe('stale')
})
it('publishes one immutable question at a time and validates choice options on the Host', async () => {
  const f = await fixture(); let a = f.store.start(owner, session, 'passage', {}, { ...source, original: undefined, selection: { kind: 'passage', bookId: 'book', lessonId: 'lesson', indexSha256: 'b'.repeat(64) } }, [])
  const input = questionInputSchema.parse({ prompt: 'Choose two', type: 'multiple', options: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }], hints: ['Compare'], presentation: 'card' })
  a = f.store.question(owner, session, a.id, 'call', input)
  expect(f.store.question(owner, session, a.id, 'call', input).questions).toHaveLength(1)
  expect(() => f.store.question(owner, session, a.id, 'another', input)).toThrow('等待当前问题')
  expect(() => f.store.command(owner, session, { ...answer(a), answer: ['forged'] })).toThrow('选择选项')
  const answered = f.store.command(owner, session, { ...answer(a), answer: ['a', 'b'] })
  expect(answered.attempts[0]?.answer).toEqual(['a', 'b'])
  expect(learningHash(input)).toBe(learningHash({ ...input }))
})

it('keeps an independently retried question open until its new answer is submitted', async () => {
  const f = await fixture(); let a = f.start()
  a = f.store.command(owner, session, answer(a))
  a = f.store.command(owner, session, { ...common(a), action: 'retry', questionId: a.questions[0]!.id })
  expect(() => f.store.question(owner, session, a.id, 'next', questionInputSchema.parse({ prompt: 'Next', type: 'text' }))).toThrow('等待当前问题')
})
