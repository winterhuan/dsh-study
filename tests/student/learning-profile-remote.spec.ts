import { Context } from '@deepseek-ai/cordis'
import { SessionId, SessionLogOffset } from '@deepseek-ai/dsh-session'
import { Session } from '@deepseek-ai/dsh-session-store'
import type { SessionStoredStateRows } from '@deepseek-ai/dsh-session-data'
import SessionProjections from '@deepseek-ai/dsh-session-projection'
import type { MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit'
import SessionQuery from '@deepseek-ai/dsh-session-query'
import TypertRegistry from '@deepseek-ai/dsh-typert-registry'
import RemoteAccessService from '@deepseek-ai/dsh-api-remote-access'
import { createUserMessage, ToolCallId } from '@deepseek-ai/dsh-llm'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished, vi } from 'vitest'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { StudentRecent } from '../../src/student/tutoring/recent.ts'
import { StudentRecords } from '../../src/student/records/service.ts'
import { StudentProfile } from '../../src/student/profile/service.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import { createSessionFixture, mountSessionFixture } from './session-fixtures.ts'

async function fixture() {
  const root = await mkdtemp(join(homedir(), '.study-profile-test-')), cwd = join(root, 'workspace')
  await mkdir(cwd)
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) })
  await mountSessionFixture(ctx); await ctx.plugin(SessionProjections); await ctx.plugin(SessionQuery)
  await ctx.plugin(TypertRegistry); await ctx.plugin(RemoteAccessService)
  await ctx.plugin(StudentRecords, { root: join(root, 'private') }); await ctx.plugin(StudentRecent)
  ctx.provide('sandboxPolicy', { resolve: () => ({ mode: 'workspace-write', workspaceRoot: cwd }) } as Context['sandboxPolicy'])
  const session = await createSessionFixture(ctx, 'main', { cwd })
  const agent = { session, ctx } as Agent
  ctx.provide('agents', { get: id => id === session.id ? agent : undefined } as Context['agents'])
  const books: KnowledgeBook[] = []
  ctx.provide('student', { knowledge: vi.fn(async () => ({ kind: 'catalog', books })) } as Context['student'])
  await ctx.plugin(StudentProfile, { refreshIntervalMs: 3000, maxWireBytes: 1_048_576 })
  return { ctx, cwd, session, books, signal: new AbortController().signal }
}
it('aggregates only authorized same-workspace attempts, retains unknown hints and paginates without losing totals', async () => {
  const { ctx, cwd, session, signal } = await fixture()
  const owner = ctx.studentRecords.current(cwd).courseOwner(), key = JSON.stringify(owner)
  const denied = await createSessionFixture(ctx, 'denied', { cwd })
  const foreign = await createSessionFixture(ctx, 'foreign', { cwd: '/not-this-workspace' })
  vi.spyOn(ctx.remoteAccess, 'allows').mockImplementation(resource => resource.kind !== 'session' || resource.id !== denied.id)
  const material = { owner, selection: { kind: 'passage' as const, bookId: 'book', lessonId: 'lesson', indexSha256: 'a'.repeat(64) } }
  const append = (target: typeof session, id: string, assigned = material) => {
    const message = createUserMessage({ source: { kind: 'user', rpcId: id, studentRequestHash: id, studentAttempt: { question: id, answer: 'answer', recording: false, material: assigned } }, content: [{ type: 'text', text: 'answer' }] })
    target.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [message] })
  }
  for (let i = 0; i < 35; i++) append(session, 'answer-' + i)
  append(denied, 'private-answer'); append(foreign, 'foreign-answer')
  append(session, 'other-learner', { ...material, owner: { ...owner, learnerId: 'someone-else' } })
  ctx.studentRecords.current(cwd).learningProfile.assess(key, session.id, { attemptId: 'answer-2', outcome: 'incorrect', hint: 'unknown', reason: 'Tutor explanation' })
  const first = await ctx.studentProfile.read(session.id, { weekly: true }, signal), second = await ctx.studentProfile.read(session.id, { offset: 30 }, signal)
  expect(first.total).toBe(35); expect(first.evidence).toHaveLength(30); expect(second.evidence).toHaveLength(5)
  const all = [...first.evidence, ...second.evidence]
  expect(new Set(all.map(row => row.id)).size).toBe(35)
  expect(all.some(row => /private|foreign|other-learner/.test(row.id))).toBe(false)
  expect(all.find(row => row.id.endsWith('/answer-2'))).toMatchObject({ outcome: 'incorrect', hint: 'unknown', feedback: 'Tutor explanation' })
  expect(all.find(row => row.id.endsWith('/answer-3'))).toMatchObject({ outcome: 'unknown', hint: 'unknown' })
  expect(first.topics.every(row => row.selection === null)).toBe(true)
  expect(ctx.student.knowledge).toHaveBeenCalledTimes(2)
  expect(first.weekly?.count).toBe(35)
  const history = await ctx.studentProfile.practiceContext(session.id, material.selection, signal)
  expect(history).not.toMatch(/private-answer|foreign-answer|other-learner/)
  expect(history).toContain('answer-')
  expect(await ctx.studentProfile.practiceContext(session.id, { ...material.selection, indexSha256: 'b'.repeat(64) }, signal)).toContain('没有可用历史')

})
it('saves user edits, rejects stale saves and stops an active watch on cancellation', async () => {
  const { ctx, session, signal } = await fixture()
  const profile = await ctx.studentProfile.update(session.id, { action: 'save', revision: 0, fields: { name: 'Student', grade: '2', progress: 'Subtraction', goal: 'Explain borrowing' } }, signal)
  expect(profile.revision).toBe(1)
  await expect(ctx.studentProfile.update(session.id, { action: 'save', revision: 0, fields: profile.fields }, signal)).rejects.toThrow('已更新')
  expect((await ctx.studentProfile.read(session.id, {}, signal)).profile.fields).toEqual(profile.fields)
  const controller = new AbortController(), iterator = ctx.studentProfile.watch(session.id, {}, controller.signal)
  expect((await iterator.next()).done).toBe(false)
  controller.abort()
  expect((await iterator.next()).done).toBe(true)
})
it('restores original aid material after a different selection enters the inbox', async () => {
  const { ctx, session, cwd } = await fixture()
  const material = { owner: ctx.studentRecords.current(cwd).courseOwner(), selection: { kind: 'passage' as const, bookId: 'book', lessonId: 'original', indexSha256: 'a'.repeat(64) } }
  const message = createUserMessage({ source: { kind: 'user', rpcId: 'learn', studentRequestHash: 'hash', studentLearning: { title: 'Original', selection: material.selection, material } }, content: [{ type: 'text', text: 'Learn' }] })
  session.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [message] })
  session.append('user/message', message, { surfaceOp: 'append' })
  session.append('tool/call', { callId: ToolCallId('aid'), name: 'openmaic_render', arguments: '{}', turn: 1, step: 0 })
  const snap = session.readonlyView().getState('studentRecent')!
  const checkpoint: SessionStoredStateRows = {
    studentRecent: { ver: snap.meta.stateVersion, seq: snap.meta.seq, val: structuredClone(snap.value) },
  }
  const later = createUserMessage({ source: { kind: 'user', rpcId: 'later', studentRequestHash: 'hash2', studentLearning: { title: 'Other', selection: { ...material.selection, lessonId: 'other' }, material: { ...material, selection: { ...material.selection, lessonId: 'other' } } } }, content: [{ type: 'text', text: 'Other' }] })
  session.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [later] })
  expect(ctx.studentRecent.materialFor(session, { kind: 'aid', callId: 'aid' })).toEqual(material)
  const events = session.snapshotEvents()
  const replayedData = (ctx.sessionData as MemorySessionDataService).replayDecodedLog(
    { header: session.header, events, inheritedEventCount: SessionLogOffset(0), eventState: 'snapshot' },
    { checkpoint },
  )
  const prepared = Session.fromData(replayedData, { mode: 'restore' })
  expect(ctx.studentRecent.materialFor(prepared, { kind: 'aid', callId: 'aid' })).toEqual(material)
  expect(prepared.readonlyView().getState('studentRecent')?.value).toEqual(session.readonlyView().getState('studentRecent')?.value)
})

it('keeps older course evidence beyond the card limit and filters one course without a latest-page lookup', async () => {
  const { ctx, cwd, session, signal } = await fixture()
  const store = ctx.studentRecords.current(cwd), owner = store.courseOwner()
  for (let i = 0; i < 82; i++) {
    const id = 'course-' + i
    store.admitInteractive(id, { id, requestId: id, hash: id, sessionId: session.id, ...owner, selection: { bookId: 'book', indexSha256: 'a'.repeat(64), mode: 'course', target: { lessonId: 'lesson' } }, title: id, subject: 'math', sourcePath: 'source', sourceHash: 'hash', createdAt: i }, '', {})
    store.saveInteractive(id, 'result', [{ id: 'answer', question: '1 + 1?', answer: '2', grade: null, feedback: '', correct: true }])
  }
  const value = await ctx.studentProfile.read(session.id, { courseId: 'course-0' }, signal)
  expect(value.total).toBe(1)
  expect(value.evidence[0]).toMatchObject({ courseId: 'course-0', at: null, hint: 'unknown' })
  expect(value.topics.reduce((sum, topic) => sum + topic.evidenceCount, 0)).toBe(82)
})

it('records feedback only for actual source-bound attempts and rejects fabricated attempts and concept assignment', async () => {
  const { ctx, cwd, session, signal } = await fixture()
  const { default: ToolRuntime } = await import('@deepseek-ai/dsh-tools')
  const { apply, inject } = await import('@deepseek-ai/dsh-tool-registry-native')
  const { registerLearningFeedback } = await import('../../src/student/profile/tool.ts')
  const { default: SystemPrompt } = await import('@deepseek-ai/dsh-system-prompt')
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  await ctx.plugin({ apply, inject })
  registerLearningFeedback(ctx)
  const agent = ctx.agents.get(session.id)!
  await ctx.plugin({ inject: ['tools'], apply(scope: Context) { Object.assign(agent, { ctx: scope }) } })
  const material = { owner: ctx.studentRecords.current(cwd).courseOwner(), selection: { kind: 'mistake' as const, mistakeId: 'q', revision: 1 } }
  const message = createUserMessage({ source: { kind: 'user', rpcId: 'attempt', studentRequestHash: 'attempt', studentAttempt: { question: '27 + 8?', answer: '34', recording: false, material } }, content: [{ type: 'text', text: '34' }] })
  session.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [message] })
  const run = async (args: object) => {
    const batch = await ctx.tools.execute({ agent, signal, calls: [{ type: 'tool-call', id: ToolCallId(crypto.randomUUID()), name: 'study_learning_feedback', arguments: JSON.stringify(args) }] })
    return JSON.stringify(batch)
  }
  expect(await run({ attemptId: 'forged', outcome: 'correct', hint: 'independent', reason: 'Invented' })).toContain('No source-bound')
  expect(await run({ attemptId: 'attempt' })).toContain('27 + 8?')
  expect(await run({ attemptId: 'attempt', outcome: 'incorrect', hint: 'unknown', reason: 'Check ones', conceptId: 'invented' })).toContain('Choose a concept')
  const assessment = { attemptId: 'attempt', outcome: 'incorrect', hint: 'unknown', reason: 'Check ones' }
  expect(await run(assessment)).toContain('recorded')
  expect(await run(assessment)).toContain('recorded')
  expect(await run({ ...assessment, outcome: 'correct' })).toContain('already has an assessment')
  const result = await ctx.studentProfile.read(session.id, {}, signal)
  expect(result.evidence).toHaveLength(1)
  expect(result.evidence[0]).toMatchObject({ question: '27 + 8?', answer: '34', outcome: 'incorrect', hint: 'unknown' })
})

it('awards native answers through the authorized Remote and keeps filtered evidence addressable', async () => {
  const { ctx, cwd, session, signal } = await fixture()
  const store = ctx.studentRecords.current(cwd), owner = store.courseOwner()
  // A fixed clock is needed only for the opt-in boundary; session events retain their real timestamps.
  const clock = vi.spyOn(Date, 'now').mockReturnValue(1)
  try { await ctx.studentProfile.reward(session.id, { action: 'theme', revision: 0, theme: 'forest' }, signal) }
  finally { clock.mockRestore() }
  const message = createUserMessage({ source: { kind: 'user', rpcId: 'reward-answer', studentRequestHash: 'reward-answer', studentAttempt: { question: '27 + 8?', answer: '34', recording: false, material: { owner, selection: { kind: 'mistake', mistakeId: 'q', revision: 1 } } } }, content: [{ type: 'text', text: '34' }] })
  session.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [message] })
  store.learningProfile.assess(JSON.stringify(owner), session.id, { attemptId: 'reward-answer', outcome: 'incorrect', hint: 'unknown', reason: 'Try making ten' })
  const before = await ctx.studentProfile.read(session.id, {}, signal)
  expect(before.rewards.pending).toHaveLength(1)
  const evidenceId = before.rewards.pending[0]!.id
  const award = await ctx.studentProfile.reward(session.id, { action: 'claim', evidenceId }, signal)
  expect(award).toMatchObject({ added: true, rewards: { count: 1, pending: [] }, receipt: { kind: 'try' } })
  expect((await ctx.studentProfile.reward(session.id, { action: 'claim', evidenceId }, signal)).added).toBe(false)
  expect((await ctx.studentProfile.read(session.id, { evidenceId }, signal)).evidence).toHaveLength(1)
  expect((await ctx.studentProfile.read(session.id, { evidenceId: 'missing' }, signal)).total).toBe(0)
  await expect(ctx.studentProfile.reward(session.id, { action: 'claim', evidenceId: 'fabricated' }, signal)).rejects.toThrow()
  const canceled = new AbortController(); canceled.abort()
  await expect(ctx.studentProfile.reward(session.id, { action: 'theme', revision: 1, theme: 'space' }, canceled.signal)).rejects.toThrow()
  expect((await ctx.studentProfile.read(session.id, {}, signal)).rewards.settings.theme).toBe('forest')
  vi.spyOn(ctx.remoteAccess, 'allows').mockReturnValue(false)
  expect((await ctx.studentProfile.read(session.id, {}, signal)).rewards.count).toBe(0)
  await expect(ctx.studentProfile.reward(session.id, { action: 'claim', evidenceId }, signal)).rejects.toThrow()
})

it('computes sparse vocabulary states from all authorized evidence before mixed-subject pagination', async () => {
  const { ctx, cwd, session, signal } = await fixture()
  const { source } = await import('./english-p1-fixtures.ts')
  const store = ctx.studentRecords.current(cwd), owner = store.courseOwner(), ownerKey = JSON.stringify(owner)
  const apple = store.vocabulary.command(ownerKey, { action: 'add', requestId: 'apple', term: 'apple', source }, 1).entry!
  const banana = store.vocabulary.command(ownerKey, { action: 'add', requestId: 'banana', term: 'banana', source }, 1).entry!
  const append = (target: typeof session, id: string, vocabulary: boolean) => {
    const selection = vocabulary ? { kind: 'vocabulary' as const, bookId: source.bookId, lessonId: source.lessonId, indexSha256: source.indexSha256!, entryIds: [apple.id, banana.id] } : { kind: 'passage' as const, bookId: 'math', lessonId: 'math', indexSha256: source.indexSha256! }
    const message = createUserMessage({ source: { kind: 'user', rpcId: id, studentRequestHash: id, studentAttempt: { question: vocabulary ? 'Spell apple' : '1 + 1?', answer: vocabulary ? 'apple' : '2', recording: false, material: { owner, selection } } }, content: [{ type: 'text', text: 'answer' }] })
    target.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [message] })
  }
  append(session, 'old-apple', true)
  store.learningProfile.assess(ownerKey, session.id, { attemptId: 'old-apple', outcome: 'incorrect', hint: 'independent', reason: 'Needs another try' })
  for (let i = 0; i < 35; i++) append(session, 'math-' + i, false)
  const denied = await createSessionFixture(ctx, 'denied-vocabulary', { cwd })
  append(denied, 'private-word', true)
  store.learningProfile.assess(ownerKey, denied.id, { attemptId: 'private-word', outcome: 'correct', hint: 'independent', reason: 'Correct' })
  vi.spyOn(ctx.remoteAccess, 'allows').mockImplementation(resource => resource.kind !== 'session' || resource.id !== denied.id)
  const first = await ctx.studentProfile.read(session.id, {}, signal)
  expect(first.evidence).toHaveLength(30)
  expect(first.evidence.some(row => row.id.endsWith('/old-apple'))).toBe(false)
  expect(first.english?.vocabularyStates).toEqual({ [apple.id]: 'weak' })
  const second = await ctx.studentProfile.read(session.id, { offset: 30 }, signal)
  expect(second.english?.vocabularyStates).toEqual(first.english?.vocabularyStates)
})

it('starts progress on open and preserves completion independently of results and grades, with owner and version checks', async () => {
  const { ctx, cwd, session, signal, books } = await fixture()
  const { book } = await import('./english-p1-fixtures.ts')
  const { todayLessons } = await import('../../src/student/profile/today.ts')
  const textbook = book()
  textbook.index!.lessons.push({ ...textbook.index!.lessons[0]!, id: 'next', title: 'Animals' })
  books.push(textbook)
  const store = ctx.studentRecords.current(cwd), owner = store.courseOwner(), key = JSON.stringify(owner)
  const id = 'course', stamp = '2026-12-12T00:00:00Z'
  const admission = { id, requestId: id, hash: id, sessionId: session.id, ...owner, selection: { bookId: 'english', indexSha256: 'a'.repeat(64), mode: 'course', target: { lessonId: 'lesson' } }, title: id, subject: 'english', sourcePath: 'source', sourceHash: 'hash', createdAt: 1 }
  const lesson = { ...owner, id, title: id, status: 'ready', base: 'https://example.org', requirement: 'Fruit', createdAt: stamp, updatedAt: stamp, classroomId: 'room', learnerKey: 'student' }
  store.admitInteractive(id, admission, '', lesson)
  store.learningProfile.opened(key, id)
  store.learningProfile.synced(key, id)
  const read = () => ctx.studentProfile.read(session.id, {}, signal)
  const before = await read()
  expect(before.profile.courseProgress).toEqual({ course: 'active' })
  expect(todayLessons(before).plan).toEqual([])
  const fruit = before.topics.find(row => row.title === 'Fruit')!
  expect(fruit.textbook?.courses).toEqual([id])
  const course = { action: 'course-progress', id, revision: 0, state: 'active' } as const
  store.saveInteractive(id, 'lesson', { ...lesson, termId: 'other' })
  await expect(ctx.studentProfile.update(session.id, course, signal)).rejects.toThrow()
  store.saveInteractive(id, 'lesson', lesson)
  await ctx.studentProfile.update(session.id, course, signal)
  await expect(ctx.studentProfile.update(session.id, course, signal)).rejects.toThrow('已更新')
  await ctx.studentProfile.update(session.id, { ...course, state: 'done', revision: 1 }, signal)
  store.learningProfile.opened(key, id)
  const current = { action: 'lesson-progress', id: fruit.id, subject: fruit.subject, revision: 2, state: 'active' } as const
  await ctx.studentProfile.update(session.id, current, signal)
  expect(todayLessons(await read()).plan[0]).toMatchObject({ reason: 'assigned', lesson: { title: 'Fruit' } })
  await ctx.studentProfile.update(session.id, { ...current, state: 'done', revision: 3 }, signal)
  const after = await read()
  expect(after.profile.courseProgress).toEqual({ course: 'done' })
  expect(after.total).toBe(0)
  expect(todayLessons(after).plan[0]).toMatchObject({ reason: 'next', lesson: { title: 'Animals' } })
  expect(store.learningProfile.read('other').completedLessons).toBeUndefined()
  textbook.indexState = 'stale'
  await expect(ctx.studentProfile.update(session.id, { ...current, revision: 4 }, signal)).rejects.toThrow('目录')
  expect(todayLessons(await read()).plan).toEqual([])
})

it('counts only current workbook rounds and uses a matching listening position to offer practice', async () => {
  const { ctx, cwd, session, signal, books } = await fixture()
  const { book, source } = await import('./english-p1-fixtures.ts')
  const { todayLessons } = await import('../../src/student/profile/today.ts')
  const { default: sharp } = await import('sharp')
  const { seedWorkbookTextbook } = await import('./workbook-fixture.ts')
  books.push(book())
  const store = ctx.studentRecords.current(cwd), key = JSON.stringify(store.courseOwner())
  seedWorkbookTextbook(store.path,book())
  const call = (command: import('../../src/student/workbooks/schema.ts').WorkbookCommand) => store.workbooks.command(key, session.id, command, books)
  await call({ action: 'create', id: 'wb', bookId: 'english', title: 'Fruit' })
  const data = (await sharp({ create: { width: 10, height: 10, channels: 3, background: 'white' } }).png().toBuffer()).toString('base64')
  const page = (await call({ action: 'upload', workbookId: 'wb', number: 1, data })).page!
  const ready = (await call({ action: 'save', pageId: page.id, revision: page.revision, number: 1, title: 'Fruit', date: '', indexHash: source.indexSha256!, lessons: ['lesson'], confirm: true,
    questions: ['apple', ''].map((response, i) => ({ number: String(i + 1), prompt: 'Fruit ' + i, reference: '', teacher: 'none', response, status: response ? 'correct' : 'blank' })),
  })).page!
  const read = async () => todayLessons(await ctx.studentProfile.read(session.id, {}, signal), [source]).workbooks
  expect(await read()).toMatchObject([{ title: 'Fruit', textbook: { remaining: 1 } }])
  await call({ action: 'archive', workbookId: 'wb', archived: true })
  expect(await read()).toEqual([])
  await call({ action: 'archive', workbookId: 'wb', archived: false })
  await call({ action: 'answer', pageId: page.id, revision: ready.revision, answers: ['', 'pear'], submit: true })
  expect(await read()).toEqual([])
})
