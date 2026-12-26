import { Context } from '@deepseek-ai/cordis'
import { SessionId } from '@deepseek-ai/dsh-session'
import TypertRegistry from '@deepseek-ai/dsh-typert-registry'
import RemoteAccessService from '@deepseek-ai/dsh-api-remote-access'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { mkdtemp, mkdir, rm } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { expect, it, onTestFinished } from 'vitest'
import { StudentRecords } from '../../src/student/records/service.ts'
import { StudentOpenmaicPlayback } from '../../src/student/openmaic/playback.ts'
import { createSessionFixture, mountSessionFixture } from './session-fixtures.ts'

it('returns the saved classroom without an OpenMAIC connection or browser and retains local ownership checks', async () => {
  const root = await mkdtemp(join(homedir(), '.study-playback-test-')), cwd = join(root, 'workspace')
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(root, { recursive: true, force: true }) })
  await mkdir(cwd)
  await mountSessionFixture(ctx); await ctx.plugin(TypertRegistry); await ctx.plugin(RemoteAccessService)
  await ctx.plugin(StudentRecords, { root: join(root, 'private') })
  ctx.provide('sandboxPolicy', { resolve: () => ({ mode: 'workspace-write', workspaceRoot: cwd }) } as Context['sandboxPolicy'])
  const session = await createSessionFixture(ctx, 'main', { cwd }), agent = { session, ctx } as Agent
  ctx.provide('agents', { get: id => id === session.id ? agent : undefined } as Context['agents'])
  await ctx.plugin(StudentOpenmaicPlayback)
  const store = ctx.studentRecords.current(cwd), owner = store.courseOwner()
  const lesson = { id: 'course', status: 'ready', title: 'Example', requirement: 'Learn', base: 'https://open.maic.chat', classroomId: 'original-classroom', learnerKey: 'user:original', ...owner, createdAt: '2026-12-10T00:00:00Z', updatedAt: '2026-12-10T00:00:00Z' }
  store.admitInteractive('course', { id: 'course', requestId: 'course', hash: 'hash', sessionId: session.id, ...owner, selection: { bookId: 'book', indexSha256: 'a'.repeat(64), mode: 'course', target: { lessonId: 'lesson' } }, title: 'Example', subject: 'math', sourcePath: 'source', sourceHash: 'hash', createdAt: 1 }, '', lesson)
  const open = (id = 'course', signal = new AbortController().signal) => ctx.studentOpenmaicPlayback.open(session.id, id, signal)
  const profile = () => store.learningProfile.read(JSON.stringify(owner))
  store.learningProfile.synced(JSON.stringify(owner), 'course')
  await expect(open('course', AbortSignal.abort())).rejects.toThrow()
  expect(profile().courseProgress).toBeUndefined()
  expect(await open()).toEqual({ status: 'opened', classroomUrl: 'https://open.maic.chat/classroom/original-classroom' })
  expect(store.learningProfile.read(JSON.stringify(owner)).lastCourseId).toBe('course')
  expect(profile().courseProgress).toEqual({ course: 'active' })
  store.learningProfile.command(JSON.stringify(owner), { action: 'course-progress', id: 'course', revision: profile().revision, state: 'done' })
  await open()
  expect(profile().courseProgress).toEqual({ course: 'done' })
  expect(await open('missing')).toMatchObject({ status: 'unavailable' })
  expect(await ctx.studentOpenmaicPlayback.open(SessionId('foreign'), 'course', new AbortController().signal)).toMatchObject({ status: 'unavailable' })
  store.saveInteractive('course', 'lesson', { ...lesson, termId: 'other-term' })
  expect(await open()).toMatchObject({ status: 'ownership-unresolved' })
  store.saveInteractive('course', 'lesson', { ...lesson, classroomId: '../login?token=secret' })
  expect(await open()).toMatchObject({ status: 'unavailable' })
  store.saveInteractive('course', 'lesson', lesson)
  await expect(open('course', AbortSignal.abort())).rejects.toThrow()
})
