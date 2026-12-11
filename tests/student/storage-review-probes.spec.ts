import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { expect, it, onTestFinished, vi } from 'vitest'
import { StudentRecords } from '../../src/student/records/service.ts'
import { recordHash } from '../../src/student/records/store.ts'
import { admitCourse, courseOperation, courseRequests } from '../../src/student/records/courses.ts'
import { applicationStudyFiles, workspaceStudyFiles } from '../../src/student/files/application.ts'
import { TextbookStore } from '../../src/student/textbooks/store.ts'
import { readKnowledge } from '../../src/student/knowledge/read.ts'
import { knowledgeIndexSchema } from '../../src/student/knowledge/schema.ts'
import { canonical } from '../../src/student/learning/shared.ts'
import type { OpenmaicInputObservation } from '../../src/student/openmaic/feedback-schema.ts'
import { NOW } from './fixtures.ts'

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
  const db = new DatabaseSync(store.path)
  try {
    db.prepare('INSERT INTO learners VALUES(?,?,?)').run('child', '小禾', NOW)
    db.prepare("INSERT INTO terms(term_id,learner_id,label,grade,settings_json,row_revision) VALUES(?,?,?,2,'{}',1)").run('term-1', 'child', '2026–2027 first')
    db.prepare('INSERT INTO workspace_settings VALUES(1,?,?,?,1)').run(recordHash(cwd), 'child', 'term-1')
  } finally { db.close() }
  const files = applicationStudyFiles(exec), textbooks = new TextbookStore(cwd, files)
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) })
  return { root, cwd, ctx, agent, exec, policy, service, store, source, files, textbooks }
}

async function courseFixture(requirement?: string) {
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
  const request = await admitCourse(fixture.exec, 'request-1', recordHash('request-1'), selection, catalog.books)
  const snapshot = { id: 'official', type: 'single' as const, question: 'How many dots: ● ● ●?', options: [{ value: 'A', label: '3' }, { value: 'B', label: '2' }], answer: ['A'], analysis: 'Three dots.' }
  const target = { goalId: 'm.count', familyId: 'math.count', scope: { id: 'three', description: 'Count three', modality: 'written' as const, numberMax: 3 } }
  return { ...fixture, request, selection, catalog, page, model, id: request.id, snapshot, target }
}
async function publishedFixture() {
  const fixture = await courseFixture()
  const lesson = JSON.parse(String(fixture.store.interactive(fixture.id)!.lesson))
  fixture.store.saveInteractive(fixture.id, 'lesson', { ...lesson, status: 'ready', learnerKey: 'one-account', classroomId: 'classroom', jobId: 'job' })
  const binding = { ...fixture.target, bindingId: 'binding', learnerId: 'child', termId: 'term-1', blockId: fixture.id }
  const observation: OpenmaicInputObservation = { binding, questionId: 'academic', responseId: 'response', question: { bindingId: 'binding', sceneId: 'scene', questionId: 'official', snapshot: fixture.snapshot, snapshotHash: recordHash(canonical(fixture.snapshot)), revision: { kind: 'manifest', stageRev: 1, sceneRev: 1 } }, source: { kind: 'openmaic', bindingId: 'binding', attemptId: 'external-session', sceneId: 'scene', questionId: 'official', submission: { id: 'submission', seq: 0, createdAt: new Date().toISOString() }, submittedAnswer: 'A' }, sourceStatus: 'known', result: 'correct', grading: 'aligned' }
  const observations = [observation]
  const feedback = { prepare: vi.fn(async () => ({ binding })), read: vi.fn(async () => ({ observations: structuredClone(observations) })) }
  Object.assign(fixture.ctx.studentOpenmaic, { feedback: () => feedback })
  const results = () => courseOperation(fixture.exec, { action: 'results', id: fixture.id })
  return { ...fixture, observation, observations, feedback, results }
}

it('keeps one admitted course for repeated requests and rejects changed material', async () => {
  const f = await courseFixture()
  expect(await admitCourse(f.exec, 'request-1', recordHash('request-1'), f.selection, f.catalog.books)).toEqual(f.request)
  expect(courseRequests(f.store)).toHaveLength(1)
  await expect(admitCourse(f.exec, 'request-1', recordHash('different'), f.selection, f.catalog.books)).rejects.toThrow('different material')
})
it('sends the course design with the original requirements and retains both when resuming', async () => {
  const original = '每次一个任务，最后两道独立检验，不生成视频。'
  const design = '给一年级设计分点心的活动。先数三块点心，再分给玩偶；分完显示每个玩偶收到几块。数错时提示逐个指认，允许重试，提交后再揭示答案。'
  const requirement = `用户要求：\n${original}\n\n制课说明：\n${design}`
  const f = await courseFixture(original)
  const run = vi.fn()
    .mockResolvedValueOnce({ status: 'generating', jobId: 'job', learnerKey: 'one-account' })
    .mockResolvedValueOnce({ status: 'ready', jobId: 'job', learnerKey: 'one-account', classroomId: 'classroom', url: 'https://class.test/classroom/classroom' })
  Object.assign(f.ctx.studentOpenmaic, { generation: () => ({ run }) })
  const command = { action: 'continue' as const, id: f.id, requirement: design }
  expect(await courseOperation(f.exec, command)).toMatchObject({ status: 'generating', requirement })
  expect(run).toHaveBeenNthCalledWith(1, expect.objectContaining({
    requirement,
    material: { filename: 'Count dots.md', text: expect.stringContaining('There are three dots'), images: [expect.objectContaining({ filename: 'page-1.webp' })] },
  }), f.exec.signal)
  await expect(courseOperation(f.exec, { ...command, requirement: '改为讲解四则运算。' })).rejects.toThrow('original instructions')
  expect(run).toHaveBeenCalledTimes(1)
  expect(await courseOperation(f.exec, command)).toMatchObject({ status: 'ready', requirement })
  expect(run).toHaveBeenNthCalledWith(2, { learnerId: 'child', termId: 'term-1', blockId: f.id, jobId: 'job' }, f.exec.signal)
  expect(JSON.parse(String(f.store.interactive(f.id)!.lesson))).toMatchObject({ requirement })
})
it('rejects a course owned by a different learner or term', async () => {
  const f = await publishedFixture()
  vi.spyOn(f.store, 'courseOwner').mockReturnValue({ learnerId: 'other-child', termId: 'term-1' })
  await expect(f.results()).rejects.toThrow('different learner or term')
  expect(f.feedback.read).not.toHaveBeenCalled()
})
it('retains the original response across repeated reads and refuses changed answers', async () => {
  const f = await publishedFixture()
  const first = await f.results()
  expect(await f.results()).toEqual(first)
  f.observation.source.submittedAnswer = 'B'
  await expect(f.results()).rejects.toThrow('original classroom answer changed')
  expect(JSON.parse(String(f.store.interactive(f.id)!.result))).toMatchObject([{ id: 'response', answer: 'A' }])
})
it('keeps delayed submissions and multiple provider sessions by response identity', async () => {
  const f = await publishedFixture()
  await f.results()
  f.observations.splice(0, 1, { ...f.observation, responseId: 'late', source: { ...f.observation.source, attemptId: 'earlier-session', submission: { id: 'late', seq: 0, createdAt: '2026-12-03T12:00:00Z' }, submittedAnswer: 'B' } })
  expect(await f.results()).toMatchObject({ answers: [{ id: 'response', answer: 'A' }, { id: 'late', answer: 'B' }] })
})
it('retains an official score when later reads omit its review', async () => {
  const f = await publishedFixture()
  f.observation.official = { result: { earned: 10, aiComment: 'Three dots.' } } as NonNullable<OpenmaicInputObservation['official']>
  expect(await f.results()).toMatchObject({ answers: [{ grade: 10, feedback: 'Three dots.' }] })
  delete f.observation.official
  f.observations.push({ ...f.observation, responseId: 'second', source: { ...f.observation.source, submission: { ...f.observation.source.submission, id: 'second', seq: 1 } } })
  expect(await f.results()).toMatchObject({ answers: [{ id: 'response', grade: 10 }, { id: 'second', grade: null }] })
})
it('distinguishes no submissions from ungraded submissions and saves later official grades', async () => {
  const f = await publishedFixture()
  f.observations.length = 0
  expect(await f.results()).toEqual({ answers: [] })
  f.observations.push(f.observation)
  expect(await f.results()).toMatchObject({ answers: [{ answer: 'A', grade: null }] })
  f.observation.official = { result: { earned: 5, aiComment: 'Reviewed.' } } as NonNullable<OpenmaicInputObservation['official']>
  expect(await f.results()).toMatchObject({ answers: [{ answer: 'A', grade: 5 }] })
})
it('finishes an interrupted textbook rollback after the old Markdown was restored', async () => {
  const f = await courseFixture(), path = f.page.content!.path
  const original = await readFile(join(f.cwd, path), 'utf8')
  await writeFile(join(f.cwd, path + '.recovery.json'), JSON.stringify({ revision: f.page.revision + 1, sha256: recordHash('uncommitted'), previousSha256: recordHash(original), content: { ...f.page.content, source: 'manual' }, status: 'confirmed', position: 1, printedPage: '1' }))
  const reopened = new TextbookStore(f.cwd, f.files)
  expect(await reopened.page('math-book', 'page')).toEqual(f.page)
  expect(await reopened.page('math-book', 'page')).toEqual(f.page)
  expect(await readFile(join(f.cwd, path), 'utf8')).toBe(original)
})
