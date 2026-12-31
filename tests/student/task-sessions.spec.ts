import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { join } from 'node:path'
import { expect, it, onTestFinished, vi } from 'vitest'
import { registerTaskSessions } from '../../src/student/task-sessions.ts'
import { isStudentTaskSession } from '../../src/student/task-session.ts'

it('identifies independent visual reviewers as restricted import records', () => {
  expect(isStudentTaskSession('textbook-review-11111111-1111-1111-1111-111111111111')).toBe(true)
  expect(isStudentTaskSession('textbook-review-learning-session')).toBe(false)
})

it('archives only legacy import records and makes restored workers unable to run', async () => {
  const ctx = new Context(), archived = Promise.withResolvers<void>()
  onTestFinished(() => ctx.fiber.dispose())
  const id = 'textbook-11111111-1111-1111-1111-111111111111'
  const hidden = 'mistake-22222222-2222-2222-2222-222222222222'
  const ordinary = 'learning-session'
  const background = 'textbook-33333333-3333-3333-3333-333333333333'
  const archiveSession = vi.fn(async () => { archived.resolve() })
  const deleteWorkspace = vi.fn(async () => true)
  ctx.provide('workspaceRegistry', {
    archivedSessionIds: [], archiveSession, delete: deleteWorkspace,
    environments: { mainDirectory: (id: string) => ({
      'student-imports': join('/records', 'student-imports', 'a'.repeat(64)),
      ordinary: join('/records', 'project'),
      lookalike: join('/unrelated', 'student-imports', 'b'.repeat(64)),
    })[id] },
    list: () => [
      { id: 'student-imports', defaultEnvironmentId: 'student-imports', title: 'Renamed import workspace' },
      { id: 'ordinary', defaultEnvironmentId: 'ordinary', title: '课本后台处理 · unrelated' },
      { id: 'lookalike', defaultEnvironmentId: 'lookalike', title: '课本后台处理 · other' },
    ],
  } as Context['workspaceRegistry'])
  ctx.provide('studentRecords', { root: '/records' } as Context['studentRecords'])
  ctx.provide('sessionPersistence', { list: async () => [{ header: { id: background, cwd: `/records/student-imports/${'a'.repeat(64)}` } }, { header: { id: ordinary } }, { header: { id: hidden, origin: 'subagent' } }, { header: { id } }] } as Context['sessionPersistence'])
  ctx.provide('sessionQuery', { readTitle: async () => ({ title: '课本解析 · 英语 · 第 1 张' }) } as Context['sessionQuery'])
  registerTaskSessions(ctx)
  await archived.promise
  expect(deleteWorkspace).toHaveBeenCalledExactlyOnceWith('student-imports')
  expect(archiveSession).toHaveBeenCalledExactlyOnceWith(id)
  const restrict = vi.fn(() => () => {}), on = vi.fn(), effect = (fn: () => unknown) => fn()
  const agent = { id, ctx: { effect, on, tools: { restrict } } } as Agent
  await ctx.serial('agent/created', { agent, source: 'resume' })
  expect(restrict).toHaveBeenCalledExactlyOnceWith({ allow: [] })
  expect(on.mock.calls[0]![0]).toBe('agent/pre-step')
  await expect(on.mock.calls[0]![1]()).resolves.toEqual({ kind: 'reject' })
  await expect(ctx.serial('agent/created', { agent, source: 'startup' })).resolves.toBeUndefined()
  await expect(ctx.serial('agent/created', { agent: { id: ordinary } as Agent, source: 'resume' })).resolves.toBeUndefined()
})
