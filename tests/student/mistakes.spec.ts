import { mkdtemp, rm, readFile, writeFile, symlink, mkdir } from 'node:fs/promises'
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
  try { expect(other.prepare('PRAGMA user_version').get()?.user_version).toBe(6); expect(other.prepare("SELECT name FROM sqlite_schema WHERE name='textbooks'").get()).toBeDefined() } finally { other.close() }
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
it('keeps an unknown first response separate from a visible correction', () => {
  const question = mistakeSchema.parse({
    id: 'corrected', batchId: 'batch', number: '3', stem: '3 + 6 + 9 = □ × 6 = □',
    answer: '3、18', reference: '3、18', note: '老师已判错，学生后来订正', judgment: 'wrong', grading: 'teacher', confirmed: true,
    responseEvidence: { firstResponseStatus: 'not-recorded', firstResponse: null, correctedResponse: '3、18' },
    regions: [{ pageId: 'page', x: 0, y: 0, width: 1, height: 1 }], links: [],
  })
  expect(question.responseEvidence).toEqual({ firstResponseStatus: 'not-recorded', firstResponse: null, correctedResponse: '3、18' })
  expect(mistakeSchema.safeParse({ ...question, responseEvidence: { ...question.responseEvidence, firstResponse: '2、12' } }).success).toBe(false)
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

it('rejects empty cleanup when a source or a concurrent question exists and retries a deletion safely', async () => {
  const { store, q } = await fixture()
  const row = store.row('batch/batch')!
  expect(() => store.endIntake({ action:'clean-empty', id:'batch', revision:row.revision, operationId:'clean' })).toThrow('已有照片')
  const batch = captureSchema.parse({ id:'empty', title:'Empty', subject:'chinese', date:'', closed:false, pages:[] })
  const empty = store.write('batch/empty', 0, 'create-empty', batch, () => batch)
  const concurrent = { ...q('late', false), batchId:'empty' }
  store.write('question/late', 0, 'late', concurrent, () => concurrent)
  expect(() => store.endIntake({ action:'clean-empty', id:'empty', revision:empty.revision, operationId:'clean-empty' })).toThrow('已有照片或题目')
  const question = store.row('question/late')!
  store.write(question.key, question.revision, 'delete-late', {}, () => null)
  const command = { action:'clean-empty' as const, id:'empty', revision:empty.revision, operationId:'clean-empty' }
  expect(store.endIntake(command).value).toBeNull()
  expect(store.endIntake(command).value).toBeNull()
  expect(store.image('batch','page').bytes.length).toBeGreaterThan(0)
})
it('blocks finishing unreviewed candidates without deleting their originals', async () => {
  const { store, q, bytes } = await fixture(), value = q('pending', false)
  store.write('question/pending', 0, 'parse', value, () => value)
  const row = store.row('batch/batch')!
  expect(() => store.endIntake({ action:'finish', id:'batch', revision:row.revision, operationId:'finish' })).toThrow('全部候选')
  expect(store.questions()).toEqual([value]); expect(store.image('batch','page').bytes).toEqual(bytes)
})
it('bounds and shares oriented previews while rejecting stale or removed originals on cache hits', async () => {
  const { store, bytes } = await fixture(), page = store.batch('batch').pages[0]!
  const preview = await store.preview('batch','page',page.sha256)
  expect(preview.length).toBeLessThan(512 * 1024)
  expect((await sharp(preview).metadata()).format).toBe('webp')
  expect(await store.preview('batch','page',page.sha256)).toBe(preview)
  await expect(store.preview('batch','page','b'.repeat(64))).rejects.toThrow('已更新')
  const row = store.row('batch/batch')!
  store.endIntake({ action:'finish', id:'batch', revision:row.revision, operationId:'finish' })
  await expect(store.preview('batch','page',page.sha256)).rejects.toThrow('移除')
  expect(bytes.length).toBeGreaterThan(0)
})
it('preserves concurrent uploads and re-checks batch state after async photo storage', async () => {
  const { store, bytes } = await fixture()
  const bytes2 = await sharp({ create: { width: 30, height: 40, channels: 3, background: '#111' } }).png().toBuffer()
  const bytes3 = await sharp({ create: { width: 30, height: 40, channels: 3, background: '#888' } }).png().toBuffer()

  // Concurrent uploads of distinct pages never drop either page
  await Promise.all([store.upload('batch', 'p2', bytes2), store.upload('batch', 'p3', bytes3)])
  expect(store.batch('batch').pages.map(p => p.id).sort()).toEqual(['p2', 'p3', 'page'])

  // Concurrent upload while recognition starts mid-flight must be rejected without clobbering running state
  const pendingRunUpload = store.upload('batch', 'during-run', bytes)
  const runRow = store.row('batch/batch')!, runBatch = store.batch('batch')
  store.write(runRow.key, runRow.revision, 'start-rec', {}, () => ({
    ...runBatch,
    pages: runBatch.pages.map(p => ({ ...p, state: 'running' as const, requestId: 'start-rec' })),
  }))
  await expect(pendingRunUpload).rejects.toThrow('正在识别')
  expect(store.batch('batch').pages.every(p => p.state === 'running')).toBe(true)
  expect(store.batch('batch').pages.some(p => p.id === 'during-run')).toBe(false)

  // Concurrent upload while batch finishes mid-flight must be rejected without reopening closed batch
  const batch2 = captureSchema.parse({ id: 'b-close', title: '关闭竞态', subject: 'math', date: '2026-12-22', closed: false, pages: [] })
  store.write('batch/b-close', 0, 'create-close', batch2, () => batch2)
  const pendingCloseUpload = store.upload('b-close', 'late-close', bytes)
  const closeRow = store.row('batch/b-close')!
  store.endIntake({ action: 'finish', id: 'b-close', revision: closeRow.revision, operationId: 'finish-close' })
  await expect(pendingCloseUpload).rejects.toThrow(/移除|已完成/)
  expect(store.row('batch/b-close')?.value).toBeNull()
})
it('paginates changes in batches of up to 200 rows and invalidates preview cache on disk tampering', async () => {
  const { store, q, root } = await fixture(), page = store.batch('batch').pages[0]!
  for (let i = 0; i < 20; i++) {
    const item = q(`bulk-${i}`)
    store.write('question/' + item.id, 0, `bulk-${i}`, item, () => item)
  }
  const first = store.changes(0)
  expect(first.rows.length).toBe(21) // 1 batch + 20 questions in a single round-trip
  expect(first.more).toBe(false)

  const cached = await store.preview('batch', 'page', page.sha256)
  expect(await store.preview('batch', 'page', page.sha256)).toBe(cached)
  await writeFile(join(root, store.path('batch', 'page')), Buffer.from('tampered-bytes'))
  await expect(store.preview('batch', 'page', page.sha256)).rejects.toThrow('已改变')
})
