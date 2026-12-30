import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished, vi } from 'vitest'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { nodeStudyFiles } from '../../src/student/files/node.ts'

async function createFixture() {
  const root = await mkdtemp(join(tmpdir(), 'student-record-store-'))
  const stores: StudentRecordStore[] = []
  const open = (name = 'records.sqlite') => { const store = new StudentRecordStore(join(root, name), root); stores.push(store); return store }
  const book = { format: 1, id: 'book', title: 'Math', subject: 'math', expectedPages: 1, revision: 1 }
  onTestFinished(async () => { for (const store of stores) store.close(); await rm(root, { recursive: true, force: true }) })
  return { root, open, book, change: (revision: number, expected: string | null) => ({ path: '.study/textbooks/book/book.json', body: JSON.stringify({ ...book, revision }), expected }) }
}

it('writes textbook entities atomically, rejects stale revisions across connections, and retires legacy settings path', async () => {
  const fixture = await createFixture()
  const store = fixture.open()
  store.commit([fixture.change(1, null)])
  expect(() => store.commit([fixture.change(2, '1'), { path: '.study/blocks/missing.json', body: '{}', expected: null }])).toThrow()
  expect(store.read('.study/textbooks/book/book.json')?.revision).toBe(1)
  expect(() => store.commit([{ path: '.study/settings.json', body: '{}', expected: null }])).toThrow('path')
  store.commit([fixture.change(2, '1')])
  expect(fixture.open().read('.study/textbooks/book/book.json')?.revision).toBe(2)
  expect(() => fixture.open().commit([fixture.change(3, '1')])).toThrow('changed')
  const database = new DatabaseSync(store.path, { readOnly: true })
  try {
    expect(database.prepare('SELECT book_id FROM textbooks').all()).toEqual([{ book_id: 'book' }])
    expect(database.prepare("SELECT name FROM sqlite_schema WHERE name='records'").get()).toBeUndefined()
  } finally { database.close() }
})


it('rejects a v1 database without replacing its records', async () => {
  const fixture = await createFixture(), path = join(fixture.root, 'old.sqlite')
  const database = new DatabaseSync(path)
  database.exec("CREATE TABLE records(path TEXT PRIMARY KEY,body TEXT); INSERT INTO records VALUES('original','retained'); PRAGMA user_version=1")
  expect(() => new StudentRecordStore(path)).toThrow('empty database or version 2, 3, 4 or 5')
  expect(database.prepare('SELECT body FROM records').get()).toEqual({ body: 'retained' })
  database.close()
})

it('keeps projection reads separate from workspace files', async () => {
  const fixture = await createFixture(), store = fixture.open()
  store.commit([fixture.change(1, null)])
  store.commit([fixture.change(2, '1')])
  const files = store.files(nodeStudyFiles(fixture.root))
  expect(JSON.parse(Buffer.from(await files.read('.study/textbooks/book/book.json', new AbortController().signal, 10000)).toString()).revision).toBe(2)
  await expect(files.read('.study/settings.json', new AbortController().signal, 10000)).rejects.toThrow('retired')
  const snapshot = store.rows().map(({ path, revision }) => ({ path, revision }))
  store.commit([fixture.change(3, '2')])
  expect(() => store.commit([fixture.change(4, '3')], snapshot)).toThrow('validation')
  expect(() => store.commit([{ path: '.study/blocks/../book.json', body: '{}', expected: null }])).toThrow('path')
  store.verifyIntegrity()
})

it('lists textbook directories without reading their processing and review documents', async () => {
  const fixture = await createFixture(), store = fixture.open()
  store.commit([{ path: '.study/textbooks/book/book.json', body: JSON.stringify({ format: 1, id: 'book', title: 'Math', subject: 'math', expectedPages: 1, revision: 1 }), expected: null }])
  const database = new DatabaseSync(store.path)
  try {
    const insert = database.prepare('INSERT INTO record_revisions VALUES(?,1)')
    for (let i = 0; i < 100; i++) insert.run(`.study/textbooks/book/reviews/review-${i}.json`)
    insert.run('.study/textbooks/book/pages/page/page.json')
    insert.run('.study/textbooks/book-other/book.json')
  } finally { database.close() }
  const files = store.files(nodeStudyFiles(fixture.root)), signal = new AbortController().signal
  const read = vi.spyOn(store, 'read')
  const books = await files.list('.study/textbooks', signal)
  expect(read).not.toHaveBeenCalled()
  expect(books).toEqual([{ name: 'book-other', type: 'directory' }, { name: 'book', type: 'directory' }])
  expect(await files.list('.study/textbooks/book', signal)).toEqual([{ name: 'book.json', type: 'file' }, { name: 'pages', type: 'directory' }, { name: 'reviews', type: 'directory' }])
  expect(await files.list('.study/textbooks/book/reviews', signal)).toHaveLength(100)
  expect(read).not.toHaveBeenCalled()
  expect(JSON.parse(Buffer.from(await files.read('.study/textbooks/book/book.json', signal, 10000)).toString()).title).toBe('Math')
})


it('invalidates cached projections after writes on either database connection', async () => {
  const fixture = await createFixture(), store = fixture.open(), other = fixture.open()
  store.commit([fixture.change(1, null)])
  expect(store.read('.study/textbooks/book/book.json')?.revision).toBe(1)
  store.commit([fixture.change(2, '1')])
  expect(JSON.parse(store.read('.study/textbooks/book/book.json')!.body).revision).toBe(2)
  other.commit([fixture.change(3, '2')])
  expect(JSON.parse(store.read('.study/textbooks/book/book.json')!.body).revision).toBe(3)
  expect(store.read('.study/textbooks/book/book.json')?.revision).toBe(3)
})

it('reads the newest matching review and refreshes cached artifacts after another connection writes', async () => {
  const fixture = await createFixture(), store = fixture.open(), other = fixture.open()
  store.commit([fixture.change(1, null)])
  const path = '.study/textbooks/book/reviews/receipt.json', older = '.study/textbooks/book/reviews/older.json'
  const processing = (id: string, expected: string | null) => ({ path: '.study/textbooks/book/processing.json', expected,
    body: JSON.stringify({ format: 1, id, bookId: 'book', model: { provider: 'test', model: 'model' }, state: 'reviewing',
      completedPages: 0, totalPages: 1, retryUncertain: false, updatedAt: 10 }) })
  store.commit([processing('old', null), { path, body: '{"value":1}', expected: null }, { path: older, body: '{"retained":true}', expected: null }])
  store.commit([processing('new', '1'), { path, body: '{"value":2}', expected: '1' }])
  expect(JSON.parse(store.read(path)!.body)).toEqual({ value: 2 })
  expect(JSON.parse(store.read(older)!.body)).toEqual({ retained: true })
  other.commit([{ path, body: '{"value":3}', expected: '2' }])
  expect(JSON.parse(store.read(path)!.body)).toEqual({ value: 3 })
})
