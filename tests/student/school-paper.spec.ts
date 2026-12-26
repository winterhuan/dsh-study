import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import sharp from 'sharp'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import type { SchoolQuestion } from '../../src/student/exams/school-schema.ts'

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'student-school-paper-'))
  const store = new StudentRecordStore(join(root, 'records.sqlite'), root)
  onTestFinished(async () => { store.close(); await rm(root, { recursive: true, force: true }) })
  const owner = JSON.stringify(store.courseOwner())
  const pageId = 'page1'
  await store.school.create(owner, { action: 'create', id: 'paper1', title: 'Math test', date: '2026-12-26', subject: 'math', pageIds: [pageId] })
  const image = await sharp({ create: { width: 32, height: 32, channels: 3, background: '#fff' } }).jpeg().toBuffer()
  await store.school.upload(owner, 'paper1', pageId, image)
  return { store, owner, pageId }
}

function question(pageId: string, id: string, judgment: SchoolQuestion['judgment'] = 'unknown', answer = ''): SchoolQuestion {
  return { id, number: id, stem: `题目 ${id}`, answer, reference: '42', regions: [{ pageId, x: 0.1, y: 0.1, width: 0.4, height: 0.2 }], judgment }
}

it('requires every recognized question to remain in the first parent review', async () => {
  const f = await fixture()
  f.store.school.save(f.owner, 'parent', { action: 'review', id: 'paper1', pageId: f.pageId, revision: 0, operationId: 'recognition', questions: [question(f.pageId, 'q1'), question(f.pageId, 'q2')] }, false)
  expect(() => f.store.school.save(f.owner, 'parent', { action: 'review', id: 'paper1', pageId: f.pageId, revision: 1, operationId: 'incomplete', questions: [question(f.pageId, 'q1', 'correct')] })).toThrow('保留本页识别出的每道题')
  expect(f.store.school.page(f.owner, 'paper1', f.pageId)).toMatchObject({ revision: 1, reviewed: false, questions: [{ id: 'q1' }, { id: 'q2' }] })
  const complete = [question(f.pageId, 'q1', 'correct'), question(f.pageId, 'q2', 'blank'), question(f.pageId, 'manual', 'wrong')]
  const review = f.store.school.save(f.owner, 'parent', { action: 'review', id: 'paper1', pageId: f.pageId, revision: 1, operationId: 'complete', questions: complete })
  expect(review).toMatchObject({ reviewed: true, questions: complete })
  expect(f.store.mistakes.questions('paper1').map(q => q.schoolSource?.questionId)).toEqual(['manual'])
})

it('allows a new transcription with fresh IDs only until the parent confirms the page', async () => {
  const { store, owner, pageId } = await fixture()
  const draft = { action: 'review' as const, id: 'paper1', pageId, revision: 0, operationId: 'first', questions: [question(pageId, 'q1')] }
  store.school.save(owner, 'parent', draft, false)
  const next = { ...draft, operationId: 'retry', revision: 1, questions: [question(pageId, 'q2')] }
  store.school.save(owner, 'parent', next, false)
  expect(() => store.school.save(owner, 'parent', { ...next, revision: 2, operationId: 'unresolved' })).toThrow('判定')
  store.school.save(owner, 'parent', { ...next, revision: 2, operationId: 'checked', questions: [question(pageId, 'q2', 'correct')] })
  expect(() => store.school.save(owner, 'parent', { ...draft, revision: 3, operationId: 'late' }, false)).toThrow('试卷已变化')
})

it('preserves an edited notebook reference until the parent explicitly changes it on the paper', async () => {
  const { store, owner, pageId } = await fixture()
  const first = { ...question(pageId, 'q1', 'wrong'), reference: '' }
  const save = (revision: number, q1: SchoolQuestion, q2: SchoolQuestion) => store.school.save(owner, 'parent', {
    action: 'review', id: 'paper1', pageId, revision, operationId: `review-${revision}`, questions: [q1, q2],
  })
  const other = question(pageId, 'q2', 'correct')
  save(0, first, other)
  const mistake = store.mistakes.questions('paper1')[0]!
  const key = 'question/' + mistake.id
  store.mistakes.write(key, store.mistakes.row(key)!.revision, 'annotate', { reference: '15' }, () => ({ ...mistake, reference: '15' }))
  save(1, first, { ...other, judgment: 'blank' })
  expect(store.mistakes.row(key)?.value).toMatchObject({ reference: '15' })
  save(2, { ...first, judgment: 'correct' }, other)
  save(3, first, other)
  expect(store.mistakes.row(key)?.value).toMatchObject({ reference: '15' })
  save(4, { ...first, reference: '16' }, other)
  expect(store.mistakes.row(key)?.value).toMatchObject({ reference: '16' })
})

it('preserves parent-added mistake notes, tags and links across regrades', async () => {
  const f = await fixture()
  const regions = [question(f.pageId, 'q1').regions[0]!]
  const original = question(f.pageId, 'q1', 'wrong', '41')
  f.store.school.save(f.owner, 'parent', { action: 'review', id: 'paper1', pageId: f.pageId, revision: 0, operationId: 'first', questions: [original] })
  const mistake = f.store.mistakes.questions('paper1')[0]!
  const row = f.store.mistakes.row('question/' + mistake.id)!
  f.store.mistakes.write('question/' + mistake.id, row.revision, 'annotate', { note: 'manual', errorTags: ['calculation'], regions }, () => ({ ...mistake, note: 'manual', errorTags: ['calculation'], regions }))
  const reviewed = f.store.school.page(f.owner, 'paper1', f.pageId)
  f.store.school.save(f.owner, 'parent', { action: 'review', id: 'paper1', pageId: f.pageId, revision: reviewed.revision, operationId: 'correct', questions: [question(f.pageId, 'q1', 'correct', '42')] })
  const afterCorrect = f.store.school.page(f.owner, 'paper1', f.pageId)
  f.store.school.save(f.owner, 'parent', { action: 'review', id: 'paper1', pageId: f.pageId, revision: afterCorrect.revision, operationId: 'wrong-again', questions: [question(f.pageId, 'q1', 'wrong', '41')] })
  expect(f.store.mistakes.questions('paper1')[0]).toMatchObject({ note: 'manual', errorTags: ['calculation'], regions })
})

it('rolls back an oversized review reply before committing the review or mistake', async () => {
  const f = await fixture()
  const input = { action: 'review' as const, id: 'paper1', pageId: f.pageId, revision: 0, operationId: 'large', questions: [question(f.pageId, 'q1', 'wrong', '42')] }
  expect(() => f.store.school.save(f.owner, 'parent', input, true, 1)).toThrow('超过传输限制')
  expect(f.store.school.page(f.owner, 'paper1', f.pageId)).toMatchObject({ revision: 0, reviewed: false, questions: [] })
  expect(f.store.mistakes.questions('paper1')).toEqual([])
})
