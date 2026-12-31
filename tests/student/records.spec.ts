import { Context } from '@deepseek-ai/cordis'
import type { ToolCallId } from '@deepseek-ai/dsh-llm'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import { apply as openmaicAgent } from '../../src/index.ts'
import type { Agent } from '@deepseek-ai/dsh-agent'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import { mkdtemp, mkdir, writeFile, readFile, rm, symlink, lstat } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { expect, it, onTestFinished, vi } from 'vitest'
import { z } from 'zod'
import { OpenmaicError } from '../../src/student/openmaic/connection.ts'
import { StudentRecords } from '../../src/student/records/service.ts'
import { StudentRecordStore, recordHash } from '../../src/student/records/store.ts'
import { admitCourse, courseOperation, courseRequests } from '../../src/student/records/courses.ts'
import { registerCourseTool } from '../../src/student/records/tool.ts'
import { applicationStudyFiles, workspaceStudyFiles } from '../../src/student/files/application.ts'
import { TextbookStore } from '../../src/student/textbooks/store.ts'
import { readKnowledge } from '../../src/student/knowledge/read.ts'
import { knowledgeIndexSchema } from '../../src/student/knowledge/schema.ts'
import { consolidateConcepts } from '../../src/student/knowledge/concepts.ts'
import { catalogLinkMigration } from '../../src/student/knowledge/migration.ts'
import { NOW } from './fixtures.ts'
import { audioFixture } from './audio-fixture.ts'

function seedOwner(path: string, workspace: string, learnerId = 'child', termId = 'term-1') {
  const db = new DatabaseSync(path)
  try {
    db.prepare('INSERT INTO learners VALUES(?,?,?)').run(learnerId, '小禾', NOW)
    db.prepare("INSERT INTO terms(term_id,learner_id,label,grade,row_revision) VALUES(?,?,?,2,1)").run(termId, learnerId, '2026–2027 first')
    db.prepare('INSERT INTO workspace_settings VALUES(1,?,?,?,1)').run(recordHash(workspace), learnerId, termId)
  } finally { db.close() }
}

async function createFixture() {
  const root = await mkdtemp(join(homedir(), '.cache', 'student-v2-')), cwd = join(root, 'workspace')
  await mkdir(cwd)
  const ctx = new Context()
  await ctx.plugin(StudentRecords, { root: join(root, 'private') })
  await ctx.plugin(LocalFileSystem, { cwd })
  const policy = { mode: 'workspace-write', workspaceRoot: cwd }
  ctx.provide('sandboxPolicy', { resolve: () => policy })
  ctx.provide('userQuestions', { ask: vi.fn().mockResolvedValue({ answers: [{ id: 'course-requirement', selected: ['确认生成'] }] }) })
  ctx.provide('studentOpenmaic', { connection: { baseUrl: 'https://class.test' } })
  const agent = { ctx, session: { id: 'course-session', header: { cwd } }, model: { current: () => ({ provider: 'fixture', model: 'review' }) } } as Agent
  const exec = { agent, signal: new AbortController().signal }, service = ctx.studentRecords
  const store = service.ensure(exec), source = workspaceStudyFiles(exec)
  seedOwner(store.path, cwd)
  const files = applicationStudyFiles(exec), textbooks = new TextbookStore(cwd, files)
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) })
  return { root, cwd, ctx, agent, exec, policy, service, store, source, files, textbooks }
}

async function courseFixture(requirement?: string, withAudio = false) {
  const fixture = await createFixture()
  const model = { provider: 'fixture', model: 'vision' }, bookId = 'math-book'
  await fixture.textbooks.command({ action: 'create', id: bookId, title: 'Counting', subject: 'math', expectedPages: 1 }, model)
  const photo = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'white' } }).png().toBuffer()
  const upload = { bookId, pageId: 'page', position: 1, printedPage: '1' }
  let page = await fixture.textbooks.upload(upload, photo)
  expect(await fixture.textbooks.upload(upload, photo)).toEqual(page)
  page = await fixture.textbooks.savePage({ ...page, status: 'parsing', job: { id: 'parse', model } }, page.revision)
  page = await fixture.textbooks.parsed(page, 'There are three dots: ● ● ●.', [], [])
  page = (await fixture.textbooks.command({ action: 'edit', bookId, pageId: page.id, revision: page.revision, markdown: 'There are three dots: ● ● ●.', printedPage: '1', position: 1, confirm: true, useCandidate: false }, model)).page!
  const content = { bookId, pages: [{ id: page.id, position: 1, sha256: page.sha256, contentPath: page.content!.path, contentSha256: recordHash('There are three dots: ● ● ●.') }], lessons: [{ id: 'count', title: 'Count dots', unit: 'Counting', pageIds: [page.id], supplemental: false }], concepts: [] }
  const index = knowledgeIndexSchema.parse({ format: 1, ...content, review: { model: 'jev-test', candidateSha256: recordHash(JSON.stringify(content)), requests: ['a'.repeat(64)], at: new Date(NOW).toISOString(), minimumScore: 1, threshold: 0.7 } })
  index.review.candidateSha256 = recordHash(JSON.stringify({ bookId: index.bookId, pages: index.pages, lessons: index.lessons, concepts: index.concepts }))
  await fixture.textbooks.saveRecord(`.study/textbooks/${bookId}/knowledge.json`, index, undefined)
  const catalog = await readKnowledge(fixture.cwd, fixture.files, { kind: 'catalog' }, fixture.exec.signal)
  if (catalog.kind !== 'catalog') throw new Error('Expected a catalog.')
  expect(catalog.books[0]?.indexState).toBe('current')
  const selection = { bookId, indexSha256: index.review.candidateSha256, mode: 'course' as const, target: { lessonId: 'count' }, ...(requirement ? { requirement } : {}) }
  if (withAudio) await fixture.store.audio.upload({ bookId, lessonId: 'count', indexSha256: index.review.candidateSha256, title: 'Counting demonstration', filename: 'count.wav', description: 'Listen and count', data: audioFixture().toString('base64') }, index.lessons[0]!, fixture.exec.signal)
  const request = await admitCourse(fixture.exec, 'request-1', recordHash('request-1'), selection, catalog.books)
  return { ...fixture, request, selection, catalog, page, model, id: request.id }
}

it('combines math aliases, preserves directed comparisons and redirects edges independent of order', () => {
  const concepts = ['求两个数量相差多少', '求两个数量的差', '求比一个数少几的数', '求比一个数多几的数'].map((name, i) => ({
    name, id: `c${i}`, definition: name, foundation: '基准', example: '5和3', sources: [{ pageId: `p${i}`, lessonId: 'l' }], related: i === 0 ? ['c1', 'c2'] : [],
  }))
  const result = consolidateConcepts('math', concepts, recordHash)
  expect(result).toHaveLength(3)
  expect(result[0]?.sources).toHaveLength(2)
  expect(result[0]?.related).toEqual([result[1]?.id])
  expect(consolidateConcepts('math', [...concepts].reverse(), recordHash).map(c => c.id).sort()).toEqual(result.map(c => c.id).sort())
  expect(consolidateConcepts('other', concepts, recordHash)).toHaveLength(4)
})

it('migrates only unambiguous aliases on an unchanged source, never a reused ordinal', async () => {
  const { catalog } = await courseFixture(), { book, index } = catalog.books[0]!
  const old = structuredClone(index!), page = old.pages[0]!
  const source = { lessonId: 'count', pageId: page.id }
  old.concepts.push({ id: 'c1', name: '求两个数量相差多少', definition: '差', example: '差', foundation: '比较', sources: [source], related: [] })
  const link = { ...source, bookId: book.id, contentSha256: page.contentSha256, indexSha256: old.review.candidateSha256, conceptId: 'c1', label: 'old' }
  const next = structuredClone(old), migrate = () => catalogLinkMigration(book, old, next, new Map())(link)
  next.review.candidateSha256 = 'b'.repeat(64)
  next.concepts[0]!.name = '求比一个数少几的数'
  expect(migrate()).toBe(link)
  next.concepts.push({ ...next.concepts[0]!, id: 'c2', name: '求两个数量的差' })
  expect(migrate()).toMatchObject({ conceptId: 'c2', indexSha256: next.review.candidateSha256 })
  next.concepts.push({ ...next.concepts[1]!, id: 'c3' })
  expect(migrate()).toBe(link)
  next.concepts.pop()
  next.pages[0]!.contentSha256 = 'c'.repeat(64)
  expect(migrate()).toBe(link)
})

it('publishes the catalog and linked questions atomically, carrying evidence only across link changes', async () => {
  const { store, catalog, selection } = await courseFixture(), index = catalog.books[0]!.index!
  const path = `.study/textbooks/${index.bookId}/knowledge.json`, key = 'question/q'
  const q = { id: 'q', batchId: 'b', number: '1', stem: 'Count', answer: '2', reference: '3', note: '', judgment: 'wrong' as const, grading: 'parent' as const, confirmed: true, errorTags: [], regions: [{ pageId: 'p', x: 0, y: 0, width: 1, height: 1 }], links: [{ bookId: index.bookId, pageId: 'page', lessonId: 'count', indexSha256: selection.indexSha256, contentSha256: index.pages[0]!.contentSha256, label: 'Count dots' }] }
  store.mistakes.write('batch/b',0,'batch',{},() => ({ id: 'b', title: 'Math', subject: 'math', date: '', closed: true, pages: [] }))
  const first = store.mistakes.write(key, 0, 'init', {}, () => q)
  index.lessons[0]!.id = 'count-new'
  const { bookId, pages, lessons, concepts } = index
  index.review.candidateSha256 = recordHash(JSON.stringify({ bookId, pages, lessons, concepts }))
  const update = { path, body: JSON.stringify(index), expected: String(store.read(path)!.revision) }
  expect(() => store.commit([update, { path: '.study/textbooks/bad/book.json', body: '{}', expected: null }])).toThrow()
  expect(store.mistakes.row(key)).toEqual(first)
  store.commit([update])
  const migrated = store.mistakes.questionsWithRevision()[0]!
  expect(migrated.equivalentRevisions).toEqual([first.revision])
  expect(migrated.question.links[0]).toMatchObject({ lessonId: 'count-new', indexSha256: index.review.candidateSha256 })
  store.mistakes.write(key, migrated.revision, 'edit', {}, () => ({ ...migrated.question, answer: '1' }))
  expect(store.mistakes.questionsWithRevision()[0]?.equivalentRevisions).toBeUndefined()
})

it('commits automatic corrections through the SQL page revision guard and retains the previous draft', async () => {
  const { textbooks } = await createFixture(), model = { provider: 'fixture', model: 'vision' }
  await textbooks.command({ action: 'create', id: 'book', title: 'English', subject: 'english', expectedPages: 1 }, model)
  const photo = await sharp({ create: { width: 2, height: 2, channels: 3, background: 'white' } }).png().toBuffer()
  let page = await textbooks.upload({ bookId: 'book', pageId: 'page', position: 1, printedPage: '1', requestId: 'upload' }, photo, model)
  page = await textbooks.savePage({ ...page, status: 'parsing' }, page.revision)
  page = await textbooks.parsed(page, '# Initial draft', [], [])
  const path = page.content!.path
  page = (await textbooks.command({ action: 'queue', bookId: 'book', pageId: 'page', revision: page.revision }, model)).page!
  page = await textbooks.savePage({ ...page, status: 'parsing', job: { ...page.job!, correction: { attempt: 1, feedback: 'Missing a word' } } }, page.revision)
  const result = await textbooks.parsed(page, '# Corrected draft', [], [])
  expect(result).toMatchObject({ status: 'review', revision: page.revision + 1, content: { path, source: 'agent' } })
  expect(result.candidate).toBeUndefined()
  expect((await textbooks.bytes(path)).toString()).toBe('# Corrected draft')
  expect((await textbooks.bytes(`.study/textbooks/book/pages/page/content/revision-${page.revision}.md`)).toString()).toBe('# Initial draft')
})

it('admits a textbook once and submits the chosen material as a separate attachment', async () => {
  const f = await courseFixture()
  expect(await admitCourse(f.exec, 'request-1', recordHash('request-1'), f.selection, f.catalog.books)).toEqual(f.request)
  await expect(admitCourse(f.exec, 'request-1', recordHash('different'), f.selection, f.catalog.books)).rejects.toThrow('different')
  const run = vi.fn().mockRejectedValueOnce(new Error('upload failed')).mockResolvedValueOnce({ status: 'generating', jobId: 'job', learnerKey: 'child' }).mockResolvedValueOnce({ status: 'ready', jobId: 'job', classroomId: 'room', learnerKey: 'child' })
  Object.assign(f.ctx.studentOpenmaic, { generation: () => ({ run }) })
  const command = { action: 'continue' as const, id: f.id }
  await expect(courseOperation(f.exec, command)).rejects.toThrow('upload failed')
  expect(await courseOperation(f.exec, command)).toMatchObject({ status: 'generating' })
  expect(run.mock.calls[1]?.[0]).toMatchObject({ blockId: f.id, material: { text: expect.stringContaining('three dots') } })
  expect(run.mock.calls[1]?.[0].requirement).not.toContain('three dots')
  expect(await courseOperation(f.exec, command)).toMatchObject({ status: 'ready', classroomId: 'room' })
  expect(run.mock.calls[2]?.[0]).not.toHaveProperty('material')
  expect(courseRequests(f.store)).toHaveLength(1)
  const observations = [{ responseId: 'answer', source: { questionId: 'q', submittedAnswer: '2', submission: { id: 'submitted', seq: 0, createdAt: '2026-12-10T00:00:00Z' } }, question: { snapshot: { id: 'q', type: 'short_answer', question: 'How many?' } } }]
  Object.assign(f.ctx.studentOpenmaic, { feedback: () => ({ prepare: async () => ({ binding: {} }), read: async () => ({ observations }) }) })
  const result = await courseOperation(f.exec, { action: 'results', id: f.id })
  expect(result).toMatchObject({ answers: [{ answer: '2', grade: null }] })
  Object.assign(observations[0]!, { official: { result: { earned: 10, aiComment: 'Official feedback' } } })
  expect(await courseOperation(f.exec, { action: 'results', id: f.id })).toMatchObject({ answers: [{ answer: '2', grade: 10, feedback: 'Official feedback' }] })
  Object.assign(f.ctx.studentOpenmaic, { feedback: () => ({ prepare: async () => { throw new OpenmaicError('service-unavailable') } }) })
  expect(await courseOperation(f.exec, { action: 'results', id: f.id })).toMatchObject({ cached: true, answers: [{ answer: '2', grade: 10 }] })
  expect(JSON.parse(String(f.store.interactive(f.id)!.result))).toHaveLength(1)
})

async function generationTool(f: Awaited<ReturnType<typeof courseFixture>>, run: ReturnType<typeof vi.fn>) {
  Object.assign(f.ctx.studentOpenmaic, { generation: () => ({ run }), pollIntervalMs: 1, maxWaitMs: 600000 })
  await mountAgentLoopTestDependencies(f.ctx)
  await f.ctx.plugin(SkillRegistry)
  openmaicAgent(f.ctx)
  let calls = 0
  return async (options: Record<string, unknown>, signal = f.exec.signal) => {
    const batch = await f.ctx.tools.execute({ agent: f.agent, signal, calls: [{ type: 'tool-call', id: `generate-${++calls}` as ToolCallId, name: 'openmaic_generate', arguments: JSON.stringify({ blockId: f.id, ...options }) }] })
    return batch.results[0]!.result
  }
}

it('generates through the official tool contract, preserves user instructions and returns the classroom link', async () => {
  const original = '每次一个任务，先尝试再提示，最后两道独立检验。'
  const f = await courseFixture(original)
  const run = vi.fn().mockResolvedValueOnce({ status: 'generating', jobId: 'job', learnerKey: 'child' }).mockResolvedValue({ status: 'ready', jobId: 'job', classroomId: 'room', learnerKey: 'child', url: 'https://class.test/classroom/room' })
  const generate = await generationTool(f, run)
  const result = await generate({ requirement: 'Count three dots.' })
  expect(result.isError).toBe(false)
  expect(result.content).toEqual([{ type: 'text', text: 'Classroom ID: room\nClassroom URL:\nhttps://class.test/classroom/room' }])
  expect(run).toHaveBeenCalledTimes(2)
  const submitted = run.mock.calls[0]![0]
  expect(submitted).toMatchObject({ requirement: `用户要求：\n${original}\n\n制课说明：\nCount three dots.`, material: { text: expect.stringContaining('three dots'), images: [expect.objectContaining({ filename: 'page-1.webp' })] } })
  expect(run.mock.calls[1]![0]).toEqual({ learnerId: 'child', termId: 'term-1', blockId: f.id, jobId: 'job' })
  expect(await generate({ requirement: 'Count three dots.' })).toMatchObject({ isError: false, content: result.content })
  expect(run).toHaveBeenCalledTimes(2)
})

it('admits only lesson audio, exposes it to teaching and preserves it after removal from the library', async () => {
  const f = await courseFixture(undefined, true)
  const recording = f.request.audio![0]!
  expect(await courseOperation(f.exec, { action: 'read', id: f.id })).toMatchObject({ request: { audio: [recording] }, source: expect.stringContaining('Counting demonstration') })
  f.store.audio.remove(f.selection.bookId, recording.id)
  const run = vi.fn().mockResolvedValue({ status: 'ready', jobId: 'job', classroomId: 'room', learnerKey: 'child', url: 'https://class.test/classroom/room' })
  const generate = await generationTool(f, run)
  expect(await generate({ requirement: 'Listen to the demonstration and count.' })).toMatchObject({ isError: false })
  expect(run.mock.calls[0]![0].material.audio).toEqual([{ filename: 'count.wav', mediaType: 'audio/wav', data: audioFixture().toString('base64') }])
  const ask = vi.mocked(f.ctx.userQuestions.ask)
  expect(ask.mock.calls[0]![0].questions[0]!.detail).toContain('Counting demonstration')
  await expect(admitCourse(f.exec, 'another', recordHash('another'), { ...f.selection, audioIds: [recording.id] }, f.catalog.books)).rejects.toThrow('所选音频')
  const without = await admitCourse(f.exec, 'without', recordHash('without'), { ...f.selection, audioIds: [] }, f.catalog.books)
  expect(without.audio).toBeUndefined()
})

it('reads complete classroom content across review pages without changing the course', async () => {
  const f = await courseFixture()
  const page = z.object({ contentHash: z.string(), text: z.string(), nextOffset: z.number().nullable() })
  const review = async (offset = 0) => page.parse(await courseOperation(f.exec, { action: 'review', id: f.id, offset }))
  await expect(review()).rejects.toThrow('not ready')
  const generate = await generationTool(f, vi.fn().mockResolvedValue({ status: 'ready', jobId: 'job', classroomId: 'room', learnerKey: 'child', url: 'https://class.test/classroom/room' }))
  expect(await generate({ requirement: 'Count three dots.' })).toMatchObject({ isError: false })
  const saved = f.store.interactive(f.id)
  const scenes = [
    { type: 'quiz', content: { questions: [{ type: 'single', question: 'Which one?', options: [{ value: 'A', label: 'Sun' }], answer: ['A'], analysis: 'The sun warms the water.' }] } },
    { type: 'slide', title: 'Clouds', content: { canvas: { elements: [{ type: 'shape', text: { content: '<p>Sun, vapor, cloud</p>' } }] } }, actions: [{ type: 'discussion', topic: 'What changed?' }] },
    { type: 'interactive', content: { html: '<button>Submit a guess</button>' } },
    { type: 'slide', content: { canvas: { elements: [] } }, actions: [{ type: 'speech', text: 'x'.repeat(8100) + 'End.' }] },
  ]
  const content = vi.fn().mockResolvedValue({ contentHash: 'revision', scenes })
  Object.assign(f.ctx.studentOpenmaic, { feedback: () => ({ content }) })
  const first = await review()
  expect(first).toMatchObject({ contentHash: 'revision', nextOffset: 8000 })
  expect(first.text).toHaveLength(8000)
  expect(content).toHaveBeenCalledWith(expect.objectContaining({ classroomId: 'room', blockId: f.id, learnerKey: 'child' }), f.exec.signal)
  const last = await review(first.nextOffset!)
  expect(last).toMatchObject({ contentHash: first.contentHash, nextOffset: null })
  expect(JSON.parse(first.text + last.text)).toEqual(scenes)
  content.mockRejectedValueOnce(new OpenmaicError('permission-denied'))
  await expect(review()).rejects.toMatchObject({ code: 'permission-denied' })
  expect(f.store.interactive(f.id)).toEqual(saved)
})

it('retains composed instructions and options after an upload failure and a UI retry', async () => {
  const original = '最后两道独立检验。'
  const f = await courseFixture(original)
  const run = vi.fn().mockRejectedValueOnce(new Error('upload failed')).mockResolvedValue({ status: 'generating', jobId: 'job', learnerKey: 'child' })
  const generate = await generationTool(f, run)
  expect(await generate({ requirement: 'Count three.' })).toMatchObject({ isError: true })
  await courseOperation(f.exec, { action: 'continue', id: f.id })
  expect(run.mock.calls[1]![0]).toEqual(run.mock.calls[0]![0])
  expect(run.mock.calls[1]![0].requirement.split(original)).toHaveLength(2)
  await expect(courseOperation(f.exec, { action: 'continue', id: f.id, requirement: 'Different course' })).rejects.toThrow('original instructions')
  expect(run).toHaveBeenCalledTimes(2)
})

it('does not duplicate the original requirements and rejects combined instructions over the provider limit', async () => {
  const original = '先尝试再提示。'
  const f = await courseFixture(original)
  const run = vi.fn().mockRejectedValue(new Error('upload failed'))
  Object.assign(f.ctx.studentOpenmaic, { generation: () => ({ run }) })
  const requirement = `数一数。${original}`
  await expect(courseOperation(f.exec, { action: 'continue', id: f.id, requirement })).rejects.toThrow('upload failed')
  expect(run.mock.calls[0]![0].requirement).toBe(requirement)
  await expect(courseOperation(f.exec, { action: 'continue', id: f.id, requirement: 'a'.repeat(8000) })).rejects.toThrow()
  expect(run).toHaveBeenCalledTimes(1)
})

it('reviews the exact outbound text, including the original request, before contacting OpenMAIC', async () => {
  const f = await courseFixture('两道题。')
  const run = vi.fn().mockResolvedValue({ status: 'generating', jobId: 'job', learnerKey: 'child' })
  Object.assign(f.ctx.studentOpenmaic, { generation: () => ({ run }) })
  const ask = vi.mocked(f.ctx.userQuestions.ask)
  const next = (requirement?: string) => courseOperation(f.exec, { action: 'continue', id: f.id, requirement })
  const detail = '用户要求：\n两道题。\n\n制课说明：\n用积木演示。'
  ask.mockResolvedValueOnce({ answers: [{ id: 'course-requirement', selected: ['暂不生成'] }] })
  await expect(next('用积木演示。')).rejects.toThrow('已保留')
  expect(ask.mock.calls[0]![0].questions[0]!.detail).toBe(detail)
  ask.mockResolvedValueOnce({ answers: [{ id: 'course-requirement', selected: [], custom: '换成数圆点。' }] })
  await expect(next()).rejects.toThrow('换成数圆点。')
  expect(run).not.toHaveBeenCalled()
  await next('数圆点。')
  expect(run).toHaveBeenCalledTimes(1)
  expect(run.mock.calls[0]![0].requirement).toBe(ask.mock.calls[2]![0].questions[0]!.detail)
  expect(run.mock.calls[0]![0].requirement).toContain('数圆点。')
  await next()
  expect(ask).toHaveBeenCalledTimes(3)
})

it('keeps the latest draft when an older confirmation arrives late', async () => {
  const f = await courseFixture()
  const ask = vi.mocked(f.ctx.userQuestions.ask)
  const reviewing = Promise.withResolvers<void>()
  const release = Promise.withResolvers<void>()
  ask.mockImplementationOnce(async () => {
    reviewing.resolve()
    await release.promise
    return { answers: [{ id: 'course-requirement', selected: ['确认生成'] }] }
  })
  const pending = courseOperation(f.exec, { action: 'continue', id: f.id, requirement: 'A' })
  await reviewing.promise
  ask.mockResolvedValueOnce({ answers: [] })
  await expect(courseOperation(f.exec, { action: 'continue', id: f.id, requirement: 'B' })).rejects.toThrow('已保留')
  release.resolve()
  await expect(pending).rejects.toThrow('最新版本')
  expect(JSON.parse(String(f.store.interactive(f.id)!.lesson))).toMatchObject({ status: 'planned', requirement: 'B' })
})

it('cancels local tool waiting and resumes the saved job with the same original arguments', async () => {
  const f = await courseFixture('两道题。')
  const saved = Promise.withResolvers<void>()
  const save = f.store.saveInteractive.bind(f.store)
  vi.spyOn(f.store, 'saveInteractive').mockImplementation((...args) => { save(...args); if (args[1] === 'lesson' && JSON.parse(String(f.store.interactive(f.id)!.lesson)).jobId) saved.resolve() })
  const run = vi.fn().mockResolvedValueOnce({ status: 'generating', jobId: 'job', learnerKey: 'child' }).mockResolvedValue({ status: 'ready', jobId: 'job', classroomId: 'room', learnerKey: 'child', url: 'https://class.test/classroom/room' })
  const generate = await generationTool(f, run)
  Object.assign(f.ctx.studentOpenmaic, { pollIntervalMs: 60000 })
  const controller = new AbortController()
  const options = { requirement: '数三点。' }
  const pending = generate(options, controller.signal)
  await saved.promise
  controller.abort()
  expect(await pending).toMatchObject({ isError: true })
  expect(await generate(options)).toMatchObject({ isError: false })
  expect(run.mock.calls[1]![0]).toEqual({ learnerId: 'child', termId: 'term-1', blockId: f.id, jobId: 'job' })
})

it('resumes a previously submitted course without changing its saved provider instructions', async () => {
  const f = await courseFixture('两道题。')
  const lesson = JSON.parse(String(f.store.interactive(f.id)!.lesson))
  f.store.saveInteractive(f.id, 'lesson', { ...lesson, requirement: 'Count dots.', status: 'generating', jobId: 'old-job' })
  await f.ctx.fiber.dispose()
  const restarted = new Context()
  onTestFinished(() => restarted.fiber.dispose())
  await restarted.plugin(StudentRecords, { root: join(f.root, 'private') })
  await restarted.plugin(LocalFileSystem, { cwd: f.cwd })
  restarted.provide('sandboxPolicy', { resolve: () => f.policy })
  restarted.provide('studentOpenmaic', { connection: { baseUrl: 'https://class.test' } })
  const resumedAgent = { ...f.agent, ctx: restarted }
  Object.assign(f, { ctx: restarted, agent: resumedAgent, exec: { ...f.exec, agent: resumedAgent }, store: restarted.studentRecords.current(f.cwd) })
  expect(f.store.interactive(f.id)?.lesson).toContain('old-job')
  const run = vi.fn().mockResolvedValue({ status: 'ready', jobId: 'old-job', classroomId: 'room', learnerKey: 'child', url: 'https://class.test/classroom/room' })
  const generate = await generationTool(f, run)
  expect(await generate({ requirement: 'Count dots.' })).toMatchObject({ isError: false })
  expect(run.mock.calls[0]![0]).toEqual({ learnerId: 'child', termId: 'term-1', blockId: f.id, jobId: 'old-job' })
})

it('reports a failed generation without automatically submitting another classroom', async () => {
  const f = await courseFixture()
  const run = vi.fn().mockResolvedValueOnce({ status: 'generating', jobId: 'job', learnerKey: 'child' }).mockResolvedValueOnce({ status: 'failed', jobId: 'job', learnerKey: 'child' })
  const generate = await generationTool(f, run)
  expect(await generate({ requirement: 'Count three.' })).toMatchObject({ isError: true })
  expect(run).toHaveBeenCalledTimes(2)
  expect(await courseOperation(f.exec, { action: 'read', id: f.id })).toMatchObject({ lesson: { status: 'failed', jobId: 'job' } })
})

it('keeps human confirmation outside OpenMAIC wait timeout and returns clear non-retryable guidance when confirmation cannot be answered', async () => {
  const f = await courseFixture()
  const run = vi.fn().mockResolvedValue({ status: 'ready', jobId: 'job', classroomId: 'room', learnerKey: 'child', url: 'https://class.test/classroom/room' })
  const generate = await generationTool(f, run)
  Object.assign(f.ctx.studentOpenmaic, { maxWaitMs: 40, pollIntervalMs: 10 })
  expect(f.ctx.tools.get('openmaic_generate', f.agent)?.timeoutMs).toBeUndefined()

  const ask = vi.mocked(f.ctx.userQuestions.ask)
  ask.mockRejectedValueOnce(new Error('no user-questions answerer accepted the request'))
  const unavailable = await generate({ requirement: '先读课文再互动。' })
  expect(unavailable.isError).toBe(true)
  expect(JSON.stringify(unavailable.content)).toContain('尚未收到用户点击“确认生成”')
  expect(JSON.stringify(unavailable.content)).toContain('请勿自动重试')
  expect(run).not.toHaveBeenCalled()

  // Waiting longer than maxWaitMs for human approval must NOT time out as an OpenMAIC error.
  ask.mockImplementationOnce(async () => {
    await new Promise(resolve => setTimeout(resolve, 90))
    return { answers: [{ id: 'course-requirement', selected: ['确认生成'] }] }
  })
  const ok = await generate({ requirement: '先读课文再互动。' })
  expect(ok.isError).toBe(false)
  expect(ok.content).toEqual([{ type: 'text', text: 'Classroom ID: room\nClassroom URL:\nhttps://class.test/classroom/room' }])
  expect(run).toHaveBeenCalledTimes(1)
})

it('asks the learner before a model-initiated retry while a UI retry stays one click', async () => {
  const f = await courseFixture()
  const lesson = JSON.parse(String(f.store.interactive(f.id)!.lesson))
  f.store.saveInteractive(f.id, 'lesson', { ...lesson, requirement: 'Count dots.', status: 'failed', jobId: 'job', pollUrl: 'https://class.test/api/generate-classroom/job', retryable: true })
  const run = vi.fn().mockResolvedValue({ status: 'generating', jobId: 'job', learnerKey: 'child' })
  Object.assign(f.ctx.studentOpenmaic, { generation: () => ({ run }) })
  await mountAgentLoopTestDependencies(f.ctx)
  registerCourseTool(f.ctx)
  let calls = 0
  const retry = async () => {
    const batch = await f.ctx.tools.execute({ agent: f.agent, signal: f.exec.signal, calls: [{ type: 'tool-call', id: `retry-${++calls}` as ToolCallId, name: 'study_course', arguments: JSON.stringify({ action: 'retry', id: f.id }) }] })
    return batch.results[0]!.result
  }
  const ask = vi.mocked(f.ctx.userQuestions.ask)
  ask.mockRejectedValueOnce(new Error('no user-questions answerer accepted the request'))
  const unavailable = await retry()
  expect(unavailable.isError).toBe(true)
  expect(JSON.stringify(unavailable.content)).toContain('尚未收到用户点击“确认重试”')
  expect(JSON.stringify(unavailable.content)).toContain('请勿自动重试')
  expect(run).not.toHaveBeenCalled()
  ask.mockResolvedValueOnce({ answers: [{ id: 'course-retry', selected: ['暂不重试'] }] })
  expect((await retry()).isError).toBe(true)
  expect(run).not.toHaveBeenCalled()
  ask.mockResolvedValueOnce({ answers: [{ id: 'course-retry', selected: ['确认重试'] }] })
  expect((await retry()).isError).toBe(false)
  expect(ask.mock.calls.at(-1)![0].questions[0]).toMatchObject({ id: 'course-retry', header: '重试生成', options: [{ label: '确认重试' }, { label: '暂不重试' }] })
  expect(run).toHaveBeenCalledTimes(1)
  expect(run.mock.calls[0]![0]).toMatchObject({ blockId: f.id, jobId: 'job', retry: {} })
  expect(JSON.parse(String(f.store.interactive(f.id)!.lesson))).toMatchObject({ status: 'generating', jobId: 'job' })
  f.store.saveInteractive(f.id, 'lesson', { ...JSON.parse(String(f.store.interactive(f.id)!.lesson)), status: 'failed', retryable: true })
  ask.mockClear()
  expect(await courseOperation(f.exec, { action: 'retry', id: f.id })).toMatchObject({ status: 'generating' })
  expect(run).toHaveBeenCalledTimes(2)
  expect(ask).not.toHaveBeenCalled()
})

it('returns a clean resumable job message when OpenMAIC polling exceeds maxWaitMs after approval', async () => {
  const f = await courseFixture()
  const run = vi.fn().mockResolvedValue({ status: 'generating', jobId: 'job-poll', pollUrl: 'https://class.test/api/generate-classroom/job-poll', learnerKey: 'child' })
  const generate = await generationTool(f, run)
  Object.assign(f.ctx.studentOpenmaic, { maxWaitMs: 40, pollIntervalMs: 200 })
  const result = await generate({ requirement: '数三点。' })
  expect(result.isError).toBe(false)
  expect(result.content).toEqual([{ type: 'text', text: 'Job ID: job-poll\nPoll URL: https://class.test/api/generate-classroom/job-poll\nResume this course to check its progress.' }])
})

it('rejects unprotected writes and keeps invalid related writes atomic', async () => {
  const fixture = await createFixture()
  const book = { format: 1, id: 'book', title: 'Math', subject: 'math', expectedPages: 1, revision: 1 }
  fixture.store.commit([{ path: '.study/textbooks/book/book.json', body: JSON.stringify(book), expected: null }])
  fixture.policy.mode = 'danger-full-access'
  expect(() => fixture.service.ensure(fixture.exec)).toThrow('workspace-write')
  fixture.policy.mode = 'workspace-write'
  await expect(fixture.service.commit(fixture.store, [{ path: '.study/blocks/bad.json', body: '{}', expected: null }, { path: '.study/textbooks/book/book.json', body: JSON.stringify({ ...book, revision: 2 }), expected: '1' }], fixture.exec.signal)).rejects.toThrow()
  expect(fixture.store.read('.study/textbooks/book/book.json')?.revision).toBe(1)
})

it('restores the previous Markdown when the metadata commit fails', async () => {
  const fixture = await courseFixture(), original = await fixture.textbooks.bytes(fixture.page.content!.path)
  const interrupted = new TextbookStore(fixture.cwd, { ...fixture.files, write: async () => { throw new Error('injected commit failure') } })
  await expect(interrupted.command({ action: 'edit', bookId: 'math-book', pageId: 'page', revision: fixture.page.revision, markdown: 'Uncommitted correction.', printedPage: '1', position: 1, confirm: true, useCandidate: false }, fixture.model)).rejects.toThrow('injected')
  const reopened = new TextbookStore(fixture.cwd, fixture.files)
  expect((await reopened.page('math-book', 'page')).revision).toBe(fixture.page.revision)
  expect(await reopened.bytes(fixture.page.content!.path)).toEqual(original)
  fixture.store.verifyIntegrity()
})

it('clears old history and old backups once while retaining the same textbook bytes and new courses', async () => {
  const f = await courseFixture()
  const db = new DatabaseSync(f.store.path)
  const directory = join(f.store.path, '..', 'backups')
  const old = join(f.cwd, '.study', 'backups')
  await mkdir(old, { recursive: true })
  await writeFile(join(old, 'history.json'), '{}')
  const outside = join(f.cwd, 'unrelated')
  await mkdir(outside)
  await writeFile(join(outside, 'keep.txt'), 'keep')
  await symlink(outside, join(f.cwd, '.study', 'cleanup'), 'dir')
  for (const name of ['requests', 'course-sources', 'activity-context']) {
    const path = join(f.cwd, '.study', name)
    await mkdir(path)
    await writeFile(join(path, 'old.json'), '{}')
  }
  await mkdir(directory)
  await writeFile(join(directory, 'old-backup'), 'legacy')
  try {
    db.exec("DELETE FROM storage_metadata WHERE key='interactive-course-cutover'")
    db.exec('CREATE TABLE review_receipts(receipt_id,kind,input_hash,policy_version,model,status,verdict_json,checked_at)')
    db.prepare('INSERT INTO review_receipts VALUES(?,?,?,?,?,?,?,?)').run('old', 'plan', 'a'.repeat(64), 'old', 'old', 'passed', '{}', NOW)
    const original = await f.textbooks.bytes(f.page.content!.path)
    f.store.cutover()
    expect(db.prepare('SELECT count(*) AS n FROM review_receipts').get()?.n).toBe(1)
    await expect(readFile(join(directory, 'old-backup'))).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(readFile(join(old, 'history.json'))).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await readFile(join(outside, 'keep.txt'), 'utf8')).toBe('keep')
    for (const name of ['requests', 'course-sources', 'activity-context', 'cleanup']) await expect(lstat(join(f.cwd, '.study', name))).rejects.toMatchObject({ code: 'ENOENT' })
    expect(await f.textbooks.bytes(f.page.content!.path)).toEqual(original)
    const reopened = new StudentRecordStore(f.store.path, f.cwd)
    try { reopened.cutover(); expect(reopened.interactive(f.id)).toBeDefined(); reopened.verifyIntegrity() } finally { reopened.close() }
  } finally { db.close() }
})

it('round-trips shelf visibility through SQL metadata while retaining page records', async () => {
  const { textbooks, store } = await createFixture()
  const model = { provider: 'test', model: 'test' }
  await textbooks.command({ action: 'create', id: 'shelf', title: 'Shelf book', subject: 'math', expectedPages: 1 }, model)
  await textbooks.command({ action: 'set-enabled', bookId: 'shelf', revision: 1, enabled: false }, model)
  expect(JSON.parse(store.read('.study/textbooks/shelf/book.json')!.body).enabled).toBe(false)
  expect((await textbooks.command({ action: 'list' }, model)).books).toEqual([expect.objectContaining({ enabled: false })])
  store.verifyIntegrity()
})

it('retains the reviewed directory and editable transcription without an original image or its archive row', async () => {
  const { cwd, store, page, files, exec, textbooks, model } = await courseFixture()
  const db = new DatabaseSync(store.path)
  try {
    await rm(join(cwd, page.original))
    db.prepare('DELETE FROM textbook_page_originals WHERE page_id=?').run(page.id)
    const catalog = await readKnowledge(cwd, files, { kind: 'catalog' }, exec.signal)
    expect(catalog).toMatchObject({ kind: 'catalog', books: [{ indexState: 'current' }] })
    const current = await textbooks.page(page.bookId, page.id)
    expect(current.original).toBeFalsy()
    const changed = await textbooks.command({ action: 'edit', bookId: page.bookId, pageId: page.id, revision: current.revision,
      markdown: 'There are four dots: ● ● ● ●.', printedPage: '1', position: 1, confirm: true, useCandidate: false }, model)
    expect(changed.page?.revision).toBe(current.revision + 1)
    expect(db.prepare('SELECT 1 FROM textbook_page_originals WHERE page_id=?').get(page.id)).toBeUndefined()
    expect(await readKnowledge(cwd, files, { kind: 'catalog' }, exec.signal)).toMatchObject({ books: [{ indexState: 'stale' }] })
  } finally { db.close() }
})
