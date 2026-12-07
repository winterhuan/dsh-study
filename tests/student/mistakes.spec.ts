import { mkdtemp, rm, readFile, symlink, mkdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import sharp from 'sharp'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { captureSchema, mistakeSchema, mistakeLinkKey } from '../../src/student/mistakes/schema.ts'
import { recognitionSchema } from '../../src/student/mistakes/parser.ts'
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'student-mistakes-'))
  const record = new StudentRecordStore(join(root, 'records.sqlite'), root), store = record.mistakes
  onTestFinished(async () => { record.close(); await rm(root, { recursive: true, force: true }) })
  const batch = captureSchema.parse({ id: 'batch', title: '练习', subject: 'math', date: '2026-12-05', closed: false, pages: [] })
  store.write('batch/batch', 0, 'create', batch, () => batch)
  const bytes = await sharp({ create: { width: 30, height: 40, channels: 3, background: '#fff' } }).png().toBuffer()
  await store.upload('batch', 'page', bytes)
  const q = (id: string, confirmed = true) => mistakeSchema.parse({ id, batchId: 'batch', number: '12', stem: '27 + 8 = ?', answer: '34', reference: '', note: '', judgment: 'wrong', grading: 'teacher', confirmed, regions: [{ pageId: 'page', x: 0, y: 0, width: 1, height: 1 }], links: [] })
  return { root, record, store, bytes, q }
}
it('adds mistake tables without replacing existing v2 textbook records', async () => {
  const f = await fixture(), other = new DatabaseSync(f.record.path)
  try { expect(other.prepare('PRAGMA user_version').get()?.user_version).toBe(2); expect(other.prepare("SELECT name FROM sqlite_schema WHERE name='books'").get()).toBeDefined() } finally { other.close() }
})
it('keeps only the latest content, retries exact operations and rejects stale writes or resurrection', async () => {
  const { store, q } = await fixture(), original = q('one')
  const row = store.write('question/one', 0, 'save', original, () => original)
  expect(store.write(row.key, 0, 'save', original, () => { throw new Error('retry must not write') })).toEqual(row)
  expect(() => store.write(row.key, 0, 'save', { ...original, answer: '35' }, () => original)).toThrow('相同请求')
  expect(() => store.write(row.key, 0, 'stale', original, () => original)).toThrow('更新')
  const changed = { ...original, answer: '35' }
  const latest = store.write(row.key, row.revision, 'edit', changed, () => changed)
  expect(store.questions()).toEqual([changed])
  const deleted = store.write(row.key, latest.revision, 'delete', {}, () => null)
  expect(store.write(row.key, latest.revision, 'delete', {}, () => null)).toEqual(deleted)
  expect(() => store.write(row.key, deleted.revision, 'resurrect', changed, () => changed)).toThrow('更新')
  expect(store.changes(0).rows.filter(r => r.key === row.key)).toEqual([deleted])
})
it('finishes intake by discarding candidates and unused photos, retaining shared confirmed sources', async () => {
  const { store, bytes, q, root } = await fixture()
  await store.upload('batch', 'unused', bytes)
  for (const value of [q('one'), q('two'), q('draft', false)]) store.write('question/' + value.id, 0, value.id, value, () => value)
  const row = store.row('batch/batch')!, batch = store.batch('batch'), input = { finish: true }
  store.write(row.key, row.revision, 'finish', input, () => ({ ...batch, closed: true }))
  store.cleanup('batch')
  expect(store.questions().map(q => q.id)).toEqual(['one', 'two'])
  expect(store.batch('batch').pages.map(p => p.id)).toEqual(['page'])
  expect(store.image('batch', 'page').bytes).toEqual(bytes)
  await expect(readFile(join(root, store.path('batch', 'unused')))).rejects.toThrow()
  expect(store.write(row.key, row.revision, 'finish', input, () => { throw new Error('never') }).value).toEqual(store.batch('batch'))
  for (const id of ['one', 'two']) {
    const current = store.row('question/' + id)!
    store.write(current.key, current.revision, 'delete-' + id, {}, () => null); store.cleanup('batch')
    if (id === 'one') expect(store.image('batch', 'page').bytes).toEqual(bytes)
  }
  expect(store.row('batch/batch')?.value).toBeNull()
  await expect(readFile(join(root, store.path('batch', 'page')))).rejects.toThrow()
  store.recover()
})
it('rejects changed uploads, malformed rasters, and symlink source directories', async () => {
  const { store, bytes, root } = await fixture()
  expect((await store.upload('batch', 'page', bytes)).value).toEqual(store.batch('batch'))
  await expect(store.upload('batch', 'page', Buffer.from('changed'))).rejects.toThrow('已存在')
  await expect(store.upload('batch', 'bad', Buffer.from('bad'))).rejects.toThrow()
  const outside = join(root, 'outside'); await mkdir(outside)
  await symlink(outside, join(root, '.study/mistake-sources/batch/pages/link'))
  await expect(store.upload('batch', 'link', bytes)).rejects.toThrow('符号链接')
})
it('rejects unconfirmed facts as confirmed records and compares links independently of object order', () => {
  const link = { bookId: 'b', pageId: 'p', contentSha256: 'a'.repeat(64), label: '书' }
  expect(mistakeLinkKey(link)).toBe(mistakeLinkKey({ label: '书', contentSha256: link.contentSha256, pageId: 'p', bookId: 'b' }))
  expect(recognitionSchema.safeParse({ questions: [{ number: '', stem: '', answer: '', judgment: 'wrong', regions: [{ pageId: 'page', x: .9, y: 0, width: .2, height: 1 }] }] }).success).toBe(false)
})
it('rejects malformed candidate submissions before they reach intake storage', () => {
  expect(recognitionSchema.safeParse({ questions: [{}] }).success).toBe(false)
  expect(recognitionSchema.safeParse({ questions: [] }).success).toBe(true)
})

it('publishes one paper atomically, replaces only model candidates and preserves edits made during recognition', async () => {
  const { store, bytes, q } = await fixture()
  await store.upload('batch', 'second', bytes)
  const old = q('old', false)
  store.write('question/old', 0, 'old-request', old, () => old)
  const previous = store.recognitionCandidates('batch')
  const row = store.row('batch/batch')!, batch = store.batch('batch')
  batch.pages = batch.pages.map(page => ({ ...page, state: 'running', requestId: 'paper' }))
  store.write(row.key, row.revision, 'paper', {}, () => batch)
  await expect(store.upload('batch', 'late', bytes)).rejects.toThrow('正在识别')
  const candidate = { ...q('new', false), regions: [...q('new').regions, { pageId: 'second', x: 0, y: 0, width: 1, height: 1 }] }
  store.completeRecognition('batch', 'paper', [candidate], previous)
  expect(store.questions()).toEqual([candidate])
  expect(store.row('question/old')?.value).toBeNull()
  expect(store.batch('batch').pages.every(page => page.state === 'ready')).toBe(true)
  const nextPrevious = store.recognitionCandidates('batch')
  const next = store.row('batch/batch')!, nextBatch = store.batch('batch')
  store.write(next.key, next.revision, 'retry', {}, () => ({ ...nextBatch, pages: nextBatch.pages.map(page => ({ ...page, state: 'running', requestId: 'retry' })) }))
  const edit = { ...candidate, answer: 'Human correction' }, current = store.row('question/new')!
  store.write(current.key, current.revision, 'edit', { action: 'save', question: edit }, () => edit)
  expect(() => store.completeRecognition('batch', 'retry', [q('replacement', false)], nextPrevious)).toThrow('已被编辑')
  expect(store.questions()).toEqual([edit])
  expect(() => store.recognitionCandidates('batch')).toThrow('人工核对')
})
it('rolls back an incomplete paper publication without deleting prior candidates', async () => {
  const { store, q } = await fixture(), old = q('old', false)
  store.write('question/old', 0, 'old', old, () => old)
  const previous = store.recognitionCandidates('batch'), row = store.row('batch/batch')!, batch = store.batch('batch')
  store.write(row.key, row.revision, 'run', {}, () => ({ ...batch, pages: batch.pages.map(page => ({ ...page, state: 'running', requestId: 'run' })) }))
  expect(() => store.completeRecognition('batch', 'run', [q('same', false), q('same', false)], previous)).toThrow()
  expect(store.questions()).toEqual([old])
  expect(store.batch('batch').pages[0]?.state).toBe('running')
})
