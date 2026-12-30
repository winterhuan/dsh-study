import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { expect, it, onTestFinished } from 'vitest'
import type { KnowledgeBook, KnowledgeIndex } from '../../src/student/knowledge/schema.ts'
import { readDirectory } from '../../src/student/records/directory.ts'
import { recordHash, StudentRecordStore } from '../../src/student/records/store.ts'
import { retainTextbookIds } from '../../src/student/knowledge/identity.ts'

const root = '.study/textbooks/math', directory = `${root}/pages/p1`, contentPath = `${directory}/current.md`
const book: KnowledgeBook = {
  book: { format: 1, id: 'math', subject: 'math', title: 'Counting', expectedPages: 1, revision: 1 },
  indexState: 'missing', index: null, pages: [],
}

function catalog(id: string): KnowledgeIndex {
  const content = {
    bookId: book.book.id,
    pages: [{ id: 'p1', sha256: recordHash('photo'), contentSha256: recordHash('text'), contentPath, position: 1 }],
    lessons: [{ id, unit: 'Numbers', title: 'Count dots', pageIds: ['p1'], supplemental: false }], concepts: [{ id:'point', name:'Counting', definition:'Count objects', example:'One', foundation:'Objects', sources:[{lessonId:id,pageId:'p1'}], related:[] }],
  }
  return { format: 1, ...content, review: { model: 'jev-test', at: new Date().toISOString(), requests: [recordHash('request')],
    minimumScore: 1, threshold: 0.7, candidateSha256: recordHash(JSON.stringify(content)) } }
}

it('keeps one current textbook and one shared point across rollback, rename and reopen', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'study-history-')), database = join(cwd, 'records.db')
  let store = new StudentRecordStore(database)
  onTestFinished(() => { store.close(); rmSync(cwd, { recursive: true, force: true }) })
  mkdirSync(join(cwd, directory), { recursive: true })
  const original = `${directory}/original.png`
  writeFileSync(join(cwd, original), 'photo')
  writeFileSync(join(cwd, contentPath), 'text')
  const page = { format: 1, bookId: 'math', id: 'p1', position: 1, printedPage: '1', original, sha256: recordHash('photo'),
    mediaType: 'image/png', width: 1, height: 1, revision: 1, status: 'confirmed', updatedAt: Date.now(),
    content: { path: contentPath, assets: [], issues: [], source: 'manual' } }
  const path = `${root}/knowledge.json`, before = catalog('first'), after = catalog('second')
  store.commit([
    { path: `${root}/book.json`, body: JSON.stringify(book.book), expected: null },
    { path: `${directory}/page.json`, body: JSON.stringify(page), expected: null },
    { path, body: JSON.stringify(before), expected: null },
  ])
  rmSync(join(cwd, original))
  store.commit([{ path: `${directory}/page.json`, body: JSON.stringify({ ...page, revision: 2 }), expected: '1' }])
  const owner = JSON.stringify(store.courseOwner())
  const point = store.knowledgePoints.getOrCreate(owner,'math','Counting')
  expect(store.knowledgePoints.textbookPoint(owner,'math','point')).toBe(point.id)
  expect(store.knowledgePoints.get('other',point.id)).toBeUndefined()
  after.lessons[0]!.title = 'Count again'
  after.lessons[0]!.unit = 'New unit'
  after.concepts[0]!.name = 'Counting dots'
  after.concepts[0]!.id = 'regenerated'
  retainTextbookIds('math',after.lessons,after.concepts,before)
  const { bookId,pages,lessons,concepts } = after
  after.review.candidateSha256 = recordHash(JSON.stringify({ bookId,pages,lessons,concepts }))
  const update = { path, body: JSON.stringify(after), expected: '1' }
  expect(() => store.commit([update, { path: '.study/textbooks/bad/book.json', body: '{}', expected: null }])).toThrow()
  const db = new DatabaseSync(database)
  onTestFinished(() => db.close())
  expect(readDirectory(db,'math')).toEqual(before)
  store.commit([update])
  store.commit([{ ...update,expected:'2' }])
  store.close()
  store = new StudentRecordStore(database)
  expect(readDirectory(db,'math')).toEqual(after)
  expect(after.lessons[0]!.id).toBe('first')
  expect(store.knowledgePoints.textbookPoint(owner,'math','point')).toBe(point.id)
  expect(store.knowledgePoints.get(owner,point.id)?.name).toBe('Counting dots')
  for (const table of ['units','lessons','lesson_knowledge_points','textbook_concepts','textbook_reviews','textbook_knowledge_points']) {
    expect(db.prepare('SELECT count(*) n FROM '+table).get()?.n).toBe(1)
  }
  expect(() => db.exec("INSERT INTO textbook_knowledge_points VALUES('other','math','point','missing')")).toThrow(/FOREIGN KEY/)
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('preserves identities through reordering but assigns fresh IDs to split lessons', () => {
  const prior = catalog('one')
  prior.lessons.push({ ...prior.lessons[0]!, id:'two',pageIds:['p2','p3'] })
  const next = structuredClone(prior.lessons).reverse()
  retainTextbookIds('math',next,[],prior)
  expect(next.map(l => l.id)).toEqual(['two','one'])
  next[0]!.pageIds = ['p2']
  next.push({ ...next[0]!, id:'three',pageIds:['p3'] })
  retainTextbookIds('math',next,[],prior)
  expect(next.map(l => l.id)).not.toContain('two')
})

it('discards superseded and published drafts with their revisions but keeps review evidence', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'study-cleanup-')), database = join(cwd, 'records.db')
  const store = new StudentRecordStore(database), db = new DatabaseSync(database)
  onTestFinished(() => { db.close(); store.close(); rmSync(cwd, { recursive: true, force: true }) })
  store.commit([{ path: `${root}/book.json`, body: JSON.stringify(book.book), expected: null }])
  const save = (id: string, state: string, revision: number) => {
    const job = { format: 1, id, bookId:'math', model:{ provider:'test',model:'test' }, state, updatedAt:revision,
      completedPages:0, totalPages:1, retryUncertain:false }
    store.commit([{ path: `${root}/processing.json`, body: JSON.stringify(job), expected: revision ? String(revision) : null }])
  }
  const draft = (id:string) => `${root}/processing/${id}/knowledge-candidate.json`
  const receipt = `${root}/reviews/sample.json`
  save('first','checking',0)
  store.commit([draft('first'),receipt].map(path => ({ path,body:'{}',expected:null })))
  save('first','needs-correction',1)
  expect(store.read(draft('first'))).toBeDefined()
  save('second','queued',2)
  expect(store.read(draft('first'))).toBeUndefined()
  store.commit([{ path:draft('second'),body:'{}',expected:null }])
  save('second','ready',3)
  expect(store.read(draft('second'))).toBeUndefined()
  expect(store.read(receipt)).toBeDefined()
  expect(db.prepare("SELECT path FROM record_revisions WHERE path LIKE '%/knowledge-candidate.json'").all()).toEqual([])
})
