import { seedWorkbookTextbook } from './workbook-fixture.ts'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { catalogLinkMigration } from '../../src/student/knowledge/migration.ts'
import sharp from 'sharp'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { knowledgeIndexSchema, type KnowledgeBook, type KnowledgeIndex } from '../../src/student/knowledge/schema.ts'
import { recordHash, StudentRecordStore } from '../../src/student/records/store.ts'
import type { WorkbookCommand, WorkbookPage } from '../../src/student/workbooks/schema.ts'
import { book } from './english-p1-fixtures.ts'

let root: string, store: StudentRecordStore, page: WorkbookPage
const base = book()
function seal(index: KnowledgeIndex): KnowledgeIndex {
  const parsed = knowledgeIndexSchema.parse({ ...index, review: { model: 'jev-test', candidateSha256: '0'.repeat(64), at: '2026-12-28T00:00:00.000Z', requests: [recordHash('request')], minimumScore: 1, threshold: 0.7 } })
  const content = { bookId: parsed.bookId, pages: parsed.pages, lessons: parsed.lessons, concepts: parsed.concepts }
  return { ...parsed, review: { ...parsed.review, candidateSha256: recordHash(JSON.stringify(content)) } }
}
const photo = async () => (await sharp({ create: { width: 10, height: 10, channels: 3, background: '#fff' } }).png().toBuffer()).toString('base64')
beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'study-catalog-reconcile-'))
  store = new StudentRecordStore(join(root, 'records.sqlite'), root)
})
afterEach(async () => { store?.close(); await rm(root, { recursive: true, force: true }) })

it('uses the outgoing content in memory to restore exact workbook bindings and mistake links idempotently', async () => {
  const oldIndex = seal({ ...base.index!, concepts: [{ id: 'fruit-old', name: 'Fruit spelling', definition: 'Spell fruit words', example: 'apple', foundation: 'Words from this lesson', sources: [{ lessonId: 'lesson', pageId: 'page' }], related: [] }] })
  const nextIndex = seal({ ...oldIndex, concepts: [{ ...oldIndex.concepts[0]!, id: 'fruit-current' }] })
  const oldBook: KnowledgeBook = { ...base, index: oldIndex }
  const currentBook: KnowledgeBook = { ...base, index: nextIndex }
  const run = (command: WorkbookCommand, catalog: KnowledgeBook = oldBook) => store.workbooks.command(JSON.stringify(store.courseOwner()), 'session', command, [catalog])
  seedWorkbookTextbook(store.path,oldBook)
  await run({ action: 'create', id: 'wb', bookId: 'english', title: 'Fruit practice' })
  page = (await run({ action: 'upload', workbookId: 'wb', number: 1, data: await photo() })).page!
  const questions = [{ number: '1', prompt: 'Write the fruit word', reference: 'apple', response: 'aple', teacher: 'wrong' as const, status: 'wrong' as const }]
  page = (await run({ action: 'save', pageId: page.id, revision: page.revision, indexHash: oldIndex.review.candidateSha256, lessons: ['lesson'], number: 1, title: 'Fruit', date: '', questions, confirm: false })).page!
  page = (await run({ action: 'review-skills', pageId: page.id, revision: page.revision, indexHash: oldIndex.review.candidateSha256, lessons: ['lesson'], attributions: [{ index: 0, status: 'linked', targets: [{ name: 'Fruit spelling', lessonId: 'lesson', conceptId: 'fruit-old' }] }] })).page!
  page = (await run({ action: 'save', pageId: page.id, revision: page.revision, indexHash: oldIndex.review.candidateSha256, lessons: ['lesson'], number: 1, title: 'Fruit', date: '', questions, confirm: true })).page!

  const reconcile: WorkbookCommand = { action: 'reconcile', workbookId: 'wb', indexHash: nextIndex.review.candidateSha256 }
  const withoutHistory = await run(reconcile, currentBook)
  expect(withoutHistory.reconciled).toMatchObject({ pages: 0, unresolved: 1 })
  expect(store.workbooks.page(JSON.stringify(store.courseOwner()), page.id).indexHash).toBe(oldIndex.review.candidateSha256)

  store.workbooks.migrateCatalog(currentBook,oldBook,catalogLinkMigration(base.book,oldIndex,nextIndex,new Map()))
  const migrated = store.workbooks.page(JSON.stringify(store.courseOwner()), page.id)
  expect(migrated.indexHash).toBe(nextIndex.review.candidateSha256)
  expect(migrated.attributions).toMatchObject([{ index: 0, status: 'linked', targets: [{ name: 'Fruit spelling', lessonId: 'lesson', conceptId: 'fruit-current' }] }])
  expect(migrated.questions).toEqual(page.questions)
  expect(migrated.results[0]?.question.response).toBe('aple')
  expect(store.mistakes.questions()[0]?.links[0]?.conceptId).toBe('fruit-current')
  expect(store.workbooks.evidence(JSON.stringify(store.courseOwner()))[0]?.conceptId).toBe('fruit-current')
  expect((await run(reconcile, currentBook)).reconciled).toMatchObject({ pages: 0, sources: 0, unresolved: 0 })
})
