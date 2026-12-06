import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { expect, it, onTestFinished } from 'vitest'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { nodeStudyFiles } from '../../src/student/files/node.ts'
import { TextbookStore } from '../../src/student/textbooks/store.ts'
import { organizationKey, validateOrganization, type OrganizationPlan } from '../../src/student/textbooks/organization.ts'

const model = { provider: 'fixture', model: 'vision' }
async function fixture() {
  const cwd = await mkdtemp(join(tmpdir(), 'textbook-order-'))
  const records = new StudentRecordStore(join(cwd, 'records.sqlite'), cwd)
  onTestFinished(async () => { records.close(); await rm(cwd, { recursive: true, force: true }) })
  const files = records.files(nodeStudyFiles(cwd)), store = new TextbookStore(cwd, files)
  let book = (await store.command({ action: 'create', id: 'math', title: '数学', subject: 'math', expectedPages: 5 }, model)).book!
  const originals = new Map<string, Buffer>()
  for (const [index, id] of ['page-2', 'partial-1', 'cover', 'page-1', 'foreign'].entries()) {
    const bytes = await sharp({ create: { width: 30, height: 40, channels: 3, background: { r: index * 40, g: 100, b: 200 } } }).png().toBuffer()
    originals.set(id, bytes)
    const received = await store.upload({ bookId: book.id, pageId: id, position: index + 1, printedPage: '', requestId: id }, bytes, model)
    const parsing = await store.savePage({ ...received, status: 'parsing' }, received.revision)
    await store.parsed(parsing, `# ${id}`, [], [])
  }
  const pages = await store.pages(book.id)
  book = await store.saveOrganization(book, { state: 'running', key: organizationKey({ book, pages }), attempts: 1, sessionId: 'order-1', message: '正在整理' })
  const input = { book, pages }
  const plan: OrganizationPlan = { pages: [
    { id: 'cover', action: 'keep', printedPage: '封面', replacementId: null, reason: '数学二年级上册封面完整' },
    { id: 'page-1', action: 'keep', printedPage: '1', replacementId: null, reason: '第一页完整展示标题和全部习题' },
    { id: 'page-2', action: 'keep', printedPage: '2', replacementId: null, reason: '第二页完整，接续第一页练习' },
    { id: 'partial-1', action: 'duplicate', printedPage: '1', replacementId: 'page-1', reason: '仅拍到第一页上部，完整版本包含同一题和图示' },
    { id: 'foreign', action: 'foreign', printedPage: '', replacementId: null, reason: '整张为无关的购物票据，没有教材内容' },
  ], issues: [] }
  return { cwd, records, files, store, input, plan, originals }
}

it('selects the complete shot, orders pages and retains excluded originals across retries and reopening', async () => {
  const { cwd, records, store, input, plan, originals } = await fixture()
  await store.organize(input, plan)
  const reopened = new TextbookStore(cwd, records.files(nodeStudyFiles(cwd)))
  const pages = await reopened.pages('math')
  expect(pages.filter(page => !page.excluded).map(page => [page.id, page.position, page.printedPage])).toEqual([['cover', 1, '封面'], ['page-1', 2, '1'], ['page-2', 3, '2']])
  expect(await reopened.book('math')).toMatchObject({ expectedPages: 3, organization: { state: 'ready', key: organizationKey({ book: input.book, pages }) } })
  expect(pages.find(page => page.id === 'partial-1')).toMatchObject({ excluded: true, selection: { replacementId: 'page-1' } })
  for (const page of pages) {
    expect(await reopened.bytes(page.original)).toEqual(originals.get(page.id))
    expect((await reopened.bytes(page.content!.path)).toString()).toBe(`# ${page.id}`)
  }
  expect(await store.upload({ bookId: 'math', pageId: 'partial-1', position: 2, printedPage: '', requestId: 'partial-1' }, originals.get('partial-1')!, model)).toMatchObject({ excluded: true, position: 4 })
  records.verifyIntegrity()
})

it('keeps unique unclear pages and does not equate the upload count with book completeness', async () => {
  const { store, input, plan } = await fixture()
  input.book = (await store.command({ action: 'configure', bookId: 'math', revision: input.book.revision, title: '数学', expectedPages: null }, model)).book!
  plan.pages[3] = { ...plan.pages[3]!, action: 'uncertain', printedPage: '', replacementId: null, reason: '独有教材内容被遮住，当前没有完整替代照片' }
  await store.organize(input, plan)
  expect(await store.page('math', 'partial-1')).toMatchObject({ excluded: false })
  expect(await store.book('math')).toMatchObject({ expectedPages: null, organization: { state: 'needs-correction' } })
})

it('rejects incomplete decisions, cross-page substitutions, chains and reordered numeric pages', async () => {
  const { input, plan } = await fixture()
  expect(() => validateOrganization({ ...plan, pages: plan.pages.slice(1) }, input)).toThrow()
  expect(() => validateOrganization({ ...plan, pages: [...plan.pages, plan.pages[0]] }, input)).toThrow()
  for (const patch of [{ replacementId: 'foreign' }, { replacementId: 'not-in-book' }, { printedPage: '8' }]) {
    expect(() => validateOrganization({ ...plan, pages: plan.pages.map(page => page.id === 'partial-1' ? { ...page, ...patch } : page) }, input)).toThrow()
  }
  expect(() => validateOrganization({ ...plan, pages: [plan.pages[0], plan.pages[2], plan.pages[1], ...plan.pages.slice(3)] }, input)).toThrow()
  for (const patch of [{ status: 'confirmed' as const }, { selection: { source: 'manual' as const, reason: '手动保留' } }]) {
    expect(() => validateOrganization(plan, { ...input, pages: input.pages.map(page => page.id === 'partial-1' ? { ...page, ...patch } : page) })).toThrow()
  }
})

it('rejects stale plans after uploads or human corrections before changing any order', async () => {
  const { store, input, plan } = await fixture()
  const page = await store.page('math', 'page-2')
  await store.savePage({ ...page, status: 'confirmed' }, page.revision)
  await expect(store.organize(input, plan)).rejects.toMatchObject({ code: 'conflict' })
  expect((await store.pages('math')).map(page => page.id)).toEqual(input.pages.map(page => page.id))
  expect((await store.book('math')).expectedPages).toBe(5)
})

it('rolls back the book and all pages if any batch member fails validation', async () => {
  const { files, records, store, input, plan } = await fixture()
  files.writeBatch = async changes => {
    const last = changes.at(-1)!
    changes[changes.length - 1] = { ...last, body: JSON.stringify({ ...JSON.parse(last.body), position: -1 }) }
    records.commit(changes)
  }
  await expect(store.organize(input, plan)).rejects.toThrow()
  expect(await store.book('math')).toEqual(input.book)
  expect(await store.pages('math')).toEqual(input.pages)
  records.verifyIntegrity()
})

it('restoring an excluded shot protects it from automatic removal', async () => {
  const { store, input, plan } = await fixture()
  await store.organize(input, plan)
  const page = await store.page('math', 'partial-1')
  const restored = (await store.command({ action: 'exclude', bookId: 'math', pageId: page.id, revision: page.revision, excluded: false }, model)).page!
  expect(restored).toMatchObject({ excluded: false, selection: { source: 'manual' } })
  const current = { book: await store.book('math'), pages: await store.pages('math') }
  expect(current.book.organization!.key).not.toBe(organizationKey(current))
})

it('preserves deliberately repeated pages and their canonical photo', async () => {
  const { store, input, plan, originals } = await fixture()
  let repeat = await store.upload({ bookId: 'math', pageId: 'repeat', position: 6, printedPage: '2', requestId: 'repeat' }, originals.get('page-2')!, model)
  repeat = await store.parsed(await store.savePage({ ...repeat, status: 'parsing' }, repeat.revision), '# repeated page 2', [], [])
  await store.command({ action: 'duplicate', bookId: 'math', pageId: repeat.id, revision: repeat.revision, duplicateOf: 'page-2' }, model)
  input.pages = await store.pages('math')
  plan.pages.splice(3, 0, { id: repeat.id, printedPage: '2', action: 'keep', replacementId: null, reason: '人工指定的重复页，保留原页关系' })
  await store.organize(input, plan)
  expect(await store.page('math', repeat.id)).toMatchObject({ excluded: false, duplicateOf: 'page-2', selection: { source: 'manual' } })
})
