import { expect, it } from 'vitest'

const snapshot = { id: 'official-question', type: 'single', question: 'Which equals one half?', options: [{ value: 'A', label: '1/2' }, { value: 'B', label: '0.5' }], answer: ['A'], analysis: 'Both values equal one half.' }
const source = { kind: 'openmaic', bindingId: 'binding-1', attemptId: 'attempt-1', sceneId: 'scene-1', questionId: snapshot.id, submission: { id: 'submitted-1', seq: 1, createdAt: '2026-11-20T01:00:00Z' }, submittedAnswer: 'B' }
const official = { recordId: 'reviewed-1', seq: 2, createdAt: '2026-11-20T01:01:00Z', result: { questionId: snapshot.id, correct: false, status: 'incorrect', earned: 0 } }

import { OpenmaicConnection } from '../../src/student/openmaic/connection.ts'
import { OpenmaicGeneration } from '../../src/student/openmaic/generation.ts'
import { OpenmaicFeedback } from '../../src/student/openmaic/feedback.ts'
const signal = new AbortController().signal
async function officialFixture(originalQuestion = snapshot) {
  const saved = new Map<string, unknown>()
  const captures = new Map<string, unknown>()
  let records: unknown[] = []
  let sessions: unknown[] = []
  let rev = 1
  let missingManifest = false
  let forbidden = false
  let reads = 0
  let changeDuringRead = false
  const envelope = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } })
  const token = `fixture.${Buffer.from(JSON.stringify({ exp: 7 * 86400 })).toString('base64url')}.signature`
  const network: typeof fetch = async (url) => {
    const path = new URL(String(url)).pathname
    if (path.endsWith('/learner-key')) return envelope({ learnerKey: 'user:fixture-parent' })
    if (path === '/api/generate-classroom') return envelope({ jobId: 'job-1', pollUrl: '/api/generate-classroom/job-1' })
    if (path === '/api/generate-classroom/job-1') return envelope({ status: 'succeeded', result: { classroomId: 'stage-1' } })
    if (path.endsWith('/manifest') && missingManifest) return envelope({}, 404)
    if (path.endsWith('/manifest')) return envelope({ rev, scenes: [{ id: 'scene-1', order: 0, rev }] })
    if (path === '/api/persistence/documents/stage-1') return envelope({ dslVersion: '0.3.0', stage: { id: 'stage-1' }, scenes: [{ id: 'scene-1', stageId: 'stage-1', type: 'quiz', content: { type: 'quiz', questions: [originalQuestion] } }] })
    reads++
    if (forbidden) return envelope({}, 403)
    if (path.endsWith('/records')) { if (changeDuringRead) rev++; return envelope(records.filter(item => typeof item === 'object' && item !== null && 'sessionId' in item && path.includes(String(item.sessionId)))) }
    if (path.endsWith('/sessions')) return envelope(sessions)
    return envelope(sessions.find(item => typeof item === 'object' && item !== null && 'id' in item && path.endsWith(String(item.id))))
  }
  const connection = () => new OpenmaicConnection({ baseUrl: 'https://classroom.test', accountBaseUrl: 'https://account.test/api', accountRef: '', passwordRef: '', tokenRef: 'token', accountId: '' }, { async resolve() { return token }, async load() { return undefined }, async save() {} }, { fetch: network, now: () => 0 })
  const jobs = { async load(owner: { learnerId: string }) { return saved.get(owner.learnerId) }, async save(owner: { learnerId: string }, value: unknown) { saved.set(owner.learnerId, structuredClone(value)) } }
  const owner = { learnerId: 'child-1', termId: 'term-1', blockId: 'block-1' }
  const generation = new OpenmaicGeneration(connection(), jobs)
  await generation.run({ ...owner, requirement: 'Equivalent fractions' }, signal)
  await generation.run(owner, signal)
  const captureStore = { async load(key: string) { return captures.get(key) }, async claim(key: string, value: unknown) { if (!captures.has(key)) captures.set(key, structuredClone(value)); return captures.get(key) } }
  const feedback = () => new OpenmaicFeedback(connection(), captureStore, (request, stage, signal) => generation.verify(request, stage, signal))
  const target = { goalId: 'm.sub', familyId: 'math.sub-basic', scope: { id: 'within20', description: 'Written subtraction within20', modality: 'written' as const, numberMax: 20 } }
  const lesson = { ...owner, classroomId: 'stage-1', base: 'https://classroom.test', learnerKey: 'user:fixture-parent' }
  return { feedback, lesson, target, setRecords(next: ReturnType<typeof record>[]) { records = next; sessions = [...new Set(next.map(item => item.sessionId))].map(id => ({ id, runtimeDslVersion: '0.1.0', kind: 'quizAttempt', stageId: 'stage-1', learnerKey: lesson.learnerKey, status: 'completed', createdAt: '2026-11-20T01:00:00Z', updatedAt: '2026-11-20T01:01:00Z' })) }, setSessions(next: unknown[]) { sessions = next }, async anotherChild() { const other = { ...owner, learnerId: 'child-2' }; await generation.run({ ...other, requirement: 'Equivalent fractions' }, signal); await generation.run(other, signal); return { ...lesson, ...other } }, changeDuringRead() { changeDuringRead = true }, noManifest() { missingManifest = true }, setRevision() { rev++ }, deny() { forbidden = true }, readCount() { return reads } }
}
const record = (seq: number, phase: string, answers = { [snapshot.id]: 'B' }, results?: unknown[]) => ({ id: `record-${seq}`, sessionId: 'attempt-1', seq, sceneId: 'scene-1', createdAt: '2026-11-20T01:00:00Z', payload: { payloadVersion: 1, phase, answers, ...(results ? { results } : {}) } })
it('reauthorizes submitted answers after restart and retains the official grade for an equivalent choice', async () => {
  const f = await officialFixture()
  const prepared = await f.feedback().prepare(f.lesson, f.target, signal)
  expect(prepared.questions).toHaveLength(1)
  f.setRecords([record(0, 'draft'), record(1, 'submitted'), record(2, 'reviewed', undefined, [official.result])])
  const read = await f.feedback().read(f.lesson, prepared.binding, signal)
  expect(read.observations).toMatchObject([{ sourceStatus: 'known', result: 'incorrect', grading: 'aligned', source: { submittedAnswer: 'B', submission: { seq: 1 } }, official: { seq: 2, result: { correct: false } } }])
  expect(f.readCount()).toBeGreaterThan(1)
  expect(await f.feedback().verify(f.lesson, prepared.binding, signal, read.revision)).toBe(true)
  f.setRecords([record(0, 'draft'), record(1, 'submitted'), record(2, 'reviewed', undefined, [official.result]), record(3, 'reviewed', undefined, [{ ...official.result, correct: true, status: 'correct', earned: 1 }])])
  expect(await f.feedback().verify(f.lesson, prepared.binding, signal, read.revision)).toBe(false)
  f.deny()
  await expect(f.feedback().read(f.lesson, prepared.binding, signal)).rejects.toMatchObject({ code: 'permission-denied' })
})
it('keeps drafts out of responses and applies grading corrections under the same submitted identity', async () => {
  const f = await officialFixture()
  const prepared = await f.feedback().prepare(f.lesson, f.target, signal)
  f.setRecords([record(0, 'draft')])
  expect(await f.feedback().read(f.lesson, prepared.binding, signal)).toMatchObject({ observations: [], drafts: 1 })
  f.setRecords([record(0, 'draft'), record(1, 'submitted'), record(2, 'reviewed', undefined, [official.result])])
  const before = await f.feedback().read(f.lesson, prepared.binding, signal)
  f.setRecords([record(3, 'reviewed', undefined, [{ ...official.result, correct: true, status: 'correct', earned: 1 }]), record(2, 'reviewed', undefined, [official.result]), record(0, 'draft'), record(1, 'submitted')])
  const corrected = await f.feedback().read(f.lesson, prepared.binding, signal)
  expect(corrected.observations).toHaveLength(1)
  expect(corrected.observations[0]).toMatchObject({ responseId: before.observations[0]!.responseId, source: before.observations[0]!.source, result: 'correct', grading: 'aligned', official: { seq: 3 }, officialHistory: [{ seq: 2 }, { seq: 3 }] })
  expect(await f.feedback().read(f.lesson, prepared.binding, signal)).toEqual(corrected)
})
it('preserves source answers with pending history when capture occurs after submission or content revision changes', async () => {
  const historical = await officialFixture()
  historical.setRecords([record(0, 'submitted'), record(1, 'reviewed', undefined, [official.result])])
  const late = await historical.feedback().prepare(historical.lesson, historical.target, signal)
  expect(await historical.feedback().read(historical.lesson, late.binding, signal)).toMatchObject({ observations: [{ sourceStatus: 'unknown', result: 'unassessed', source: { submittedAnswer: 'B' } }] })
  const f = await officialFixture()
  const prepared = await f.feedback().prepare(f.lesson, f.target, signal)
  f.setRecords([record(0, 'submitted'), record(1, 'reviewed', undefined, [official.result])])
  f.setRevision()
  expect(await f.feedback().read(f.lesson, prepared.binding, signal)).toMatchObject({ observations: [{ sourceStatus: 'unknown', question: prepared.questions[0], source: { submittedAnswer: 'B' } }] })
})
it('rejects changed Student ownership, source partition and internally conflicting answers without borrowing another source', async () => {
  const f = await officialFixture()
  const prepared = await f.feedback().prepare(f.lesson, f.target, signal)
  await expect(f.feedback().prepare({ ...f.lesson, learnerId: 'child-2' }, f.target, signal)).rejects.toMatchObject({ code: 'identity-changed' })
  await expect(f.feedback().read({ ...f.lesson, learnerKey: 'user:foreign' }, prepared.binding, signal)).rejects.toMatchObject({ code: 'identity-changed' })
  f.setRecords([record(0, 'submitted'), record(1, 'reviewed', { [snapshot.id]: 'A' }, [official.result])])
  expect(await f.feedback().read(f.lesson, prepared.binding, signal)).toMatchObject({ observations: [], pending: [{ reason: 'conflicting-submissions' }, { reason: 'conflicting-submissions' }] })
})

it('retains separate submissions of the same question in two provider sessions', async () => {
  const f = await officialFixture(), prepared = await f.feedback().prepare(f.lesson, f.target, signal)
  const first = [record(0, 'submitted'), record(1, 'reviewed', undefined, [official.result])]
  f.setRecords([...first, ...first.map(item => ({ ...item, id: `retry-${item.id}`, sessionId: 'attempt-2' }))])
  const read = await f.feedback().read(f.lesson, prepared.binding, signal)
  expect(read.observations).toHaveLength(2)
  expect(new Set(read.observations.map(item => item.responseId)).size).toBe(2)
  expect(read.pending).toHaveLength(0)
  expect(read.checkpoint.attempts).toEqual([{ attemptId: 'attempt-1', seq: 1 }, { attemptId: 'attempt-2', seq: 1 }])
})
it('keeps unavailable manifest snapshots unresolved and rejects a separately authorized second child on the original partition', async () => {
  const f = await officialFixture()
  const prepared = await f.feedback().prepare(f.lesson, f.target, signal)
  const other = await f.anotherChild()
  await expect(f.feedback().prepare(other, f.target, signal)).rejects.toMatchObject({ code: 'identity-changed' })
  const unknown = await officialFixture(); unknown.noManifest()
  const frozen = await unknown.feedback().prepare(unknown.lesson, unknown.target, signal)
  expect(frozen.questions[0]!.revision).toEqual({ kind: 'unavailable' })
  unknown.setRecords([record(0, 'submitted'), record(1, 'reviewed', undefined, [official.result])])
  expect(await unknown.feedback().read(unknown.lesson, frozen.binding, signal)).toMatchObject({ observations: [{ sourceStatus: 'unknown', result: 'unassessed' }] })
  expect(prepared.binding.learnerId).toBe('child-1')
})

it('keeps repeated submissions separate within the same provider session', async () => {
  const fixture = await officialFixture(), prepared = await fixture.feedback().prepare(fixture.lesson, fixture.target, signal)
  fixture.setRecords([record(0, 'submitted'), record(1, 'submitted', { [snapshot.id]: 'A' })])
  const read = await fixture.feedback().read(fixture.lesson, prepared.binding, signal)
  expect(read.observations.map(item => item.source.submittedAnswer)).toEqual(['B', 'A'])
  expect(new Set(read.observations.map(item => item.responseId)).size).toBe(2)
  expect(read.pending).toEqual([])
})

it('associates a delayed review with its unique original answer and leaves identical repeats pending', async () => {
  const fixture = await officialFixture(), prepared = await fixture.feedback().prepare(fixture.lesson, fixture.target, signal)
  fixture.setRecords([record(0, 'submitted'), record(1, 'submitted', { [snapshot.id]: 'A' }), record(2, 'reviewed', undefined, [official.result])])
  let read = await fixture.feedback().read(fixture.lesson, prepared.binding, signal)
  expect(read.observations).toMatchObject([{ source: { submittedAnswer: 'B' }, official: { seq: 2 } }, { source: { submittedAnswer: 'A' }, grading: 'pending' }])
  fixture.setRecords([record(0, 'submitted'), record(1, 'submitted'), record(2, 'reviewed', undefined, [official.result])])
  read = await fixture.feedback().read(fixture.lesson, prepared.binding, signal)
  expect(read.observations.map(row => row.grading)).toEqual(['pending', 'pending'])
  expect(read.pending).toMatchObject([{ reason: 'ambiguous-session' }])
})

it.each(['before', 'other-session'])('does not attach a review from %s to an unrelated submission', async kind => {
  const fixture = await officialFixture(), prepared = await fixture.feedback().prepare(fixture.lesson, fixture.target, signal)
  fixture.setRecords(kind === 'before' ? [record(0, 'reviewed', undefined, [official.result]), record(1, 'submitted')] : [record(0, 'submitted'), { ...record(0, 'reviewed', undefined, [official.result]), id: 'other-review', sessionId: 'attempt-2' }])
  const read = await fixture.feedback().read(fixture.lesson, prepared.binding, signal)
  expect(read.observations).toHaveLength(1)
  expect(read.observations[0]?.official).toBeUndefined()
  expect(read.pending).toHaveLength(1)
  expect(read.pending[0]?.reason).toBe('missing-submission')
})

it.each([['gap', 'incomplete-read'], ['duplicate-event', 'incomplete-read'], ['record-limit', 'read-limit'], ['session-limit', 'read-limit'], ['payload-version', 'unsupported-version'], ['session-version', 'unsupported-version']])('reports %s as %s without a checkpoint', async (kind, code) => {
  const f = await officialFixture(), prepared = await f.feedback().prepare(f.lesson, f.target, signal)
  let events = [record(0, 'submitted')]
  if (kind === 'gap') events = [record(1, 'submitted')]
  if (kind === 'duplicate-event') events = [record(0, 'submitted'), { ...record(1, 'submitted'), id: 'record-0' }]
  if (kind === 'record-limit') events = Array.from({ length: 2001 }, (_, index) => record(index, 'draft'))
  if (kind === 'payload-version') events[0]!.payload.payloadVersion = 2
  f.setRecords(events)
  if (kind === 'session-limit' || kind === 'session-version') f.setSessions(Array.from({ length: kind === 'session-limit' ? 101 : 1 }, (_, index) => ({ id: `attempt-${index}`, runtimeDslVersion: kind === 'session-version' ? '9.0.0' : '0.1.0', kind: 'quizAttempt', stageId: 'stage-1', learnerKey: f.lesson.learnerKey, status: 'completed', createdAt: '2026-11-20T01:00:00Z', updatedAt: '2026-11-20T01:01:00Z' })))
  await expect(f.feedback().read(f.lesson, prepared.binding, signal)).rejects.toMatchObject({ code })
})

it('distinguishes an empty complete source from a source changed during the read', async () => {
  const f = await officialFixture(), prepared = await f.feedback().prepare(f.lesson, f.target, signal)
  const empty = await f.feedback().read(f.lesson, prepared.binding, signal)
  expect(empty).toMatchObject({ observations: [], pending: [], drafts: 0, omitted: 0, checkpoint: { attempts: [] } })
  f.setRecords([record(0, 'submitted')]); f.changeDuringRead()
  await expect(f.feedback().read(f.lesson, prepared.binding, signal)).rejects.toMatchObject({ code: 'incomplete-read' })
})

it('bounds the aggregate runtime read even when every individual session fits the HTTP response limit', async () => {
  const f = await officialFixture(), prepared = await f.feedback().prepare(f.lesson, f.target, signal)
  f.setRecords([1, 2].map(index => ({ ...record(0, 'submitted'), id: `large-${index}`, sessionId: `attempt-${index}`, extension: 'x'.repeat(4_200_000) })))
  await expect(f.feedback().read(f.lesson, prepared.binding, signal)).rejects.toMatchObject({ code: 'read-limit' })
})

it('review probe: a second identical submission preserves the already reviewed first one',async()=>{
  const f=await officialFixture(),prepared=await f.feedback().prepare(f.lesson,f.target,signal)
  f.setRecords([record(0,'submitted'),record(1,'reviewed',undefined,[official.result])])
  const before=await f.feedback().read(f.lesson,prepared.binding,signal)
  expect(before.observations[0]?.result).toBe('incorrect')
  f.setRecords([record(0,'submitted'),record(1,'reviewed',undefined,[official.result]),record(2,'submitted'),record(3,'reviewed',undefined,[official.result])])
  const after=await f.feedback().read(f.lesson,prepared.binding,signal)
  expect(after.observations.map(o=>o.result)).toEqual(['incorrect','unassessed'])
  expect(after.observations[0]?.official).toEqual(before.observations[0]?.official)
})
it('review probe: multiple sessions deliver submissions in ID order rather than submission order',async()=>{
  const f=await officialFixture(),prepared=await f.feedback().prepare(f.lesson,f.target,signal)
  const older={...record(0,'submitted'),id:'older',sessionId:'z-session',createdAt:'2026-11-20T01:00:00Z'}
  const newer={...record(0,'submitted',{[snapshot.id]:'A'}),id:'newer',sessionId:'a-session',createdAt:'2026-11-20T02:00:00Z'}
  f.setRecords([older,newer])
  const read=await f.feedback().read(f.lesson,prepared.binding,signal)
  expect(read.observations.map(o=>o.source.submission.id)).toEqual(['newer','older'])
})
