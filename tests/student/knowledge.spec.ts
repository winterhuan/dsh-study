import { createHash } from 'node:crypto'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { knowledgeLinks } from '../../src/student/knowledge/links.ts'
import { knowledgeIndexSchema } from '../../src/student/knowledge/schema.ts'
import { readKnowledge, selectedGenerationScope, selectedKnowledgeLesson } from '../../src/student/knowledge/read.ts'
import { nodeStudyFiles } from '../../src/student/files/node.ts'
import { bookSchema, pageSchema } from '../../src/student/textbooks/schema.ts'

const hash = (text: string) => createHash('sha256').update(text).digest('hex')
async function fixture() {
  const cwd = await mkdtemp(join(tmpdir(), 'student-knowledge-'))
  onTestFinished(() => rm(cwd, { recursive: true, force: true }))
  const root = '.study/textbooks/book', pageRoot = `${root}/pages/one`
  await mkdir(join(cwd, pageRoot, 'revisions'), { recursive: true })
  const book = bookSchema.parse({ format: 1, id: 'book', title: 'Book', subject: 'math', expectedPages: 1, revision: 1 })
  const page = pageSchema.parse({ format: 1, id: 'one', bookId: 'book', position: 1, printedPage: '1', sha256: hash('photo'), mediaType: 'image/png', width: 20, height: 20, original: `${pageRoot}/original.png`, revision: 1, status: 'confirmed', updatedAt: 1, content: { path: `${pageRoot}/revisions/one.md`, assets: [], issues: [], source: 'agent' } })
  await writeFile(join(cwd, root, 'book.json'), JSON.stringify(book))
  await writeFile(join(cwd, pageRoot, 'page.json'), JSON.stringify(page))
  await writeFile(join(cwd, page.original), 'photo')
  await writeFile(join(cwd, page.content!.path), '# Lesson\n\nContent')
  const data = { bookId: book.id, pages: [{ id: page.id, sha256: page.sha256, contentSha256: hash('# Lesson\n\nContent'), contentPath: page.content!.path, position: 1 }], lessons: [{ id: 'lesson', unit: 'Unit', title: 'Lesson', pageIds: [page.id], supplemental: false }], concepts: [{ id: 'concept', name: 'Concept', definition: 'Definition', example: 'Example', foundation: 'Foundation', sources: [{ lessonId: 'lesson', pageId: page.id }], related: [] }] }
  const index = knowledgeIndexSchema.parse({ format: 1, ...data, review: { model: 'jev-1.14.0', at: '2026-11-29T00:00:00Z', candidateSha256: hash(JSON.stringify(data)), requests: ['a'.repeat(64)], minimumScore: 0.9, threshold: 0.7 } })
  const save = async () => writeFile(join(cwd, root, 'knowledge.json'), JSON.stringify(index))
  const signal = new AbortController().signal
  const read = (request: Parameters<typeof readKnowledge>[2]) => readKnowledge(cwd, nodeStudyFiles(cwd), request, signal)
  return { cwd, index, page, save, read }
}

it('serves reviewed lessons and exact revision sources without model calls or learner files', async () => {
  const { index, save, read, page } = await fixture()
  expect(await read({ kind: 'catalog' })).toMatchObject({ books: [{ index: null, indexState: 'missing' }] })
  await save()
  expect(await read({ kind: 'catalog' })).toMatchObject({ books: [{ index, indexState: 'current' }] })
  expect(await read({ kind: 'page', bookId: 'book', pageId: page.id, revision: 1 })).toMatchObject({ kind: 'page', markdown: '# Lesson\n\nContent' })
  expect(await read({ kind: 'image', bookId: 'book', pageId: page.id, revision: 1, image: 'original', index: 0 })).toMatchObject({ kind: 'image', data: Buffer.from('photo').toString('base64') })
  await expect(read({ kind: 'page', bookId: 'book', pageId: page.id, revision: 0 })).rejects.toMatchObject({ code: 'conflict' })
  await expect(read({ kind: 'image', bookId: 'book', pageId: page.id, revision: 1, image: 'asset', index: 1 })).rejects.toMatchObject({ code: 'missing' })
})

it('rejects broken evidence and tampered indices, and marks changed content stale', async () => {
  const { cwd, index, page, save, read } = await fixture()
  const broken = structuredClone(index)
  broken.concepts[0]!.sources[0]!.pageId = 'missing'
  expect(knowledgeIndexSchema.safeParse(broken).success).toBe(false)
  broken.concepts = []
  broken.lessons.push({ ...broken.lessons[0]!, id: 'duplicate' })
  expect(knowledgeIndexSchema.safeParse(broken).success).toBe(false)
  index.review.minimumScore = 0.5
  await save()
  expect(await read({ kind: 'catalog' })).toMatchObject({ books: [{ indexState: 'unreviewed' }] })
  index.review.minimumScore = 0.9
  await save()
  await writeFile(join(cwd, page.content!.path), 'Changed under the same file name')
  expect(await read({ kind: 'catalog' })).toMatchObject({ books: [{ indexState: 'stale' }] })
  index.lessons[0]!.title = 'Unaudited replacement'
  await save()
  expect(await read({ kind: 'catalog' })).toMatchObject({ books: [{ indexState: 'invalid', index: null }] })
})

it('blocks traversal and excluded page reads', async () => {
  const { cwd, page, read } = await fixture()
  await expect(read({ kind: 'page', bookId: '../outside', pageId: 'one', revision: 1 })).rejects.toThrow()
  await writeFile(join(cwd, '.study/textbooks/book/pages/one/page.json'), JSON.stringify({ ...page, excluded: true }))
  await expect(read({ kind: 'page', bookId: 'book', pageId: 'one', revision: 1 })).rejects.toMatchObject({ code: 'conflict' })
})

it('rejects a replaced original and reordered lesson sources', async () => {
  const { cwd, page, index, read } = await fixture()
  await writeFile(join(cwd, page.original), 'replacement photo')
  await expect(read({ kind: 'image', bookId: 'book', pageId: 'one', revision: 1, image: 'original', index: 0 })).rejects.toMatchObject({ code: 'conflict' })
  index.pages.push({ ...index.pages[0]!, id: 'two', position: 2 })
  index.lessons[0]!.pageIds.push('two')
  expect(knowledgeIndexSchema.safeParse(index).success).toBe(true)
  index.lessons[0]!.pageIds.reverse()
  expect(knowledgeIndexSchema.safeParse(index).success).toBe(false)
})


it('binds lesson starts to confirmed source pages and the exact reviewed index', async () => {
  const { save, read, index, cwd, page } = await fixture()
  await save()
  const catalog = await read({ kind: 'catalog' })
  if (catalog.kind !== 'catalog') throw new Error('Expected catalog')
  const selection = { bookId: 'book', lessonId: 'lesson', indexSha256: index.review.candidateSha256 }
  expect(selectedKnowledgeLesson(catalog.books, selection)).toMatchObject({ lesson: { id: 'lesson' }, pages: [{ contentPath: page.content!.path }] })
  expect(() => selectedKnowledgeLesson(catalog.books, { ...selection, indexSha256: 'f'.repeat(64) })).toThrow('目录')
  expect(() => selectedKnowledgeLesson(catalog.books, { ...selection, bookId: 'other' })).toThrow('目录')
  catalog.books[0]!.pages[0]!.status = 'review'
  expect(() => selectedKnowledgeLesson(catalog.books, selection)).toThrow('校对')
  await writeFile(join(cwd, page.content!.path), 'Changed source')
  const stale = await read({ kind: 'catalog' })
  if (stale.kind !== 'catalog') throw new Error('Expected catalog')
  expect(() => selectedKnowledgeLesson(stale.books, selection)).toThrow('目录')
})

it('resolves every chapter of the reviewed unit, excluding other units and supplements', async () => {
  const { save, read, index } = await fixture()
  await save()
  const catalog = await read({ kind: 'catalog' })
  if (catalog.kind !== 'catalog') throw new Error('Expected catalog')
  const first = index.lessons[0]!
  catalog.books[0]!.index!.lessons.push({ ...first, id: 'second' }, { ...first, id: 'appendix', supplemental: true }, { ...first, unit: 'Other', id: 'other' })
  const selection = { bookId: index.bookId, indexSha256: index.review.candidateSha256, target: { unit: first.unit } }
  expect(selectedGenerationScope(catalog.books, selection).lessons.map(item => item.id)).toEqual([first.id, 'second'])
  expect(() => selectedGenerationScope(catalog.books, { ...selection, indexSha256: 'f'.repeat(64) })).toThrow('目录')
  expect(() => selectedGenerationScope(catalog.books, { ...selection, target: { lessonId: 'appendix' } })).toThrow('目录')
})


it('builds association choices from current content and removes lesson choices when sources change', async () => {
  const { cwd, page, save, read } = await fixture()
  await save()
  const catalog = await read({ kind: 'catalog' })
  if (catalog.kind !== 'catalog') throw new Error('Expected catalog')
  expect(knowledgeLinks(catalog.books)).toMatchObject([
    { pageId: 'one', contentSha256: hash('# Lesson\n\nContent') },
    { lessonId: 'lesson' },
    { conceptId: 'concept' },
  ])
  await writeFile(join(cwd, page.content!.path), 'Edited source')
  const changed = await read({ kind: 'catalog' })
  if (changed.kind !== 'catalog') throw new Error('Expected catalog')
  expect(changed.books[0]?.indexState).toBe('stale')
  expect(knowledgeLinks(changed.books)).toEqual([{ bookId: 'book', pageId: 'one', contentSha256: hash('Edited source'), label: 'Book · 1' }])
})

it('requires independent receipts for current sources and keeps changed sources stale', async () => {
  const { cwd, index, page, save, read } = await fixture()
  index.review.adjudications = ['b'.repeat(64)]
  index.review.uncontestedMinimumScore = index.review.minimumScore
  await save()
  expect(await read({ kind: 'catalog' })).toMatchObject({ books: [{ indexState: 'invalid' }] })
  await writeFile(join(cwd, page.content!.path), 'Changed source')
  expect(await read({ kind: 'catalog' })).toMatchObject({ books: [{ indexState: 'stale' }] })
})
