// @vitest-environment jsdom
import { Context } from '@deepseek-ai/cordis'
import { apply as applyRemote, inject as remoteInject } from '@deepseek-ai/dsh-api-gateway/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { expect, it, onTestFinished, vi } from 'vitest'
import { apply, inject } from '../../src/student/client/sidebar.tsx'
import { en } from '../../src/student/client/locales.ts'
import type { OpenmaicPlaybackResult } from '../../src/student/openmaic/playback.ts'
import type { KnowledgeGeneration } from '../../src/student/knowledge/schema.ts'
import type { StudentSessionId } from '../../src/student/types.ts'

it('keeps playback Session-bound while registering the primary knowledge library', async () => {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  const value: OpenmaicPlaybackResult = { status: 'unavailable', reason: 'offline test' }
  const call = vi.fn(async () => ({ ok: true, value }))
  const unexpected = () => { throw new Error('Unexpected playback transport operation') }
  ctx.provide('typert', { remotes: { register: () => () => {} }, contexts: { getClient: () => undefined } })
  ctx.provide('connection', {
    interactions: 'none', isLoopback: true,
    generation: createSnapshotStore(undefined), state: createSnapshotStore(undefined),
    rpc: { call, open: unexpected }, start: unexpected, openWebSocket: unexpected,
  })
  await ctx.plugin({ inject: remoteInject, apply: applyRemote })
  const subscribe = vi.spyOn(ctx.remote, '$on').mockImplementation(() => () => {})
  onTestFinished(() => subscribe.mockRestore())
  await ctx.plugin(SlotRegistry)
  ctx.slots.register({ name: 'root', children: {
    main: { kind: 'keyed', scope: 'root' },
    'sidebar.panellist': { kind: 'list', scope: 'root' },
    'shell.overlay': { kind: 'list', scope: 'root' },
    'plugins.item': { kind: 'list', scope: 'root' },
    'sidebar.right.pane.tab': { kind: 'keyed', scope: 'session' },
    'conversation.chat.turnTail': { kind: 'list', scope: 'session' },
  } }, () => null)
  ctx.provide('locale', { register: () => () => {}, bind: () => (key: keyof typeof en) => en[key] })
  ctx.provide('resources', { register: () => () => {} })
  const create = vi.fn().mockResolvedValue('new-learning')
  const refresh = vi.fn(async () => {})
  ctx.provide('sessions', { refresh, list: createSnapshotStore({ byId: {} }), create })
  ctx.provide('workspaces', { list: createSnapshotStore({ items: [{ workspaceId: 'books', sessionIds: ['playback-session'] }] }) })
  const openSession = vi.fn()
  ctx.provide('uiWorkspace', { openSession })
  ctx.provide('uiSession', { adapter: { current: createSnapshotStore({ key: undefined }) } })
  ctx.provide('sidebarRightTabs', { register: () => () => {} })
  ctx.provide('sidebarRight', { mounted: createSnapshotStore(undefined), openTab: vi.fn() })
  ctx.provide('conversation', {})
  ctx.provide('layout', { selectPanel: vi.fn() })
  await ctx.plugin({ inject, apply })

  expect(ctx.slots.entries('plugins.item').some(entry => entry.options.id === 'student')).toBe(true)

  expect(ctx.slots.entries('main').some(entry => entry.options.key === 'student')).toBe(false)
  expect(ctx.slots.entries('sidebar.panellist').some(entry => entry.options.id === 'student')).toBe(false)
  expect(ctx.slots.entries('main').some(entry => entry.options.key === 'student-knowledge')).toBe(true)
  expect(ctx.slots.entries('sidebar.panellist').some(entry => entry.options.id === 'student-knowledge')).toBe(true)
  expect(ctx.slots.entries('student.knowledge.mistakes')).toHaveLength(1)
  expect(ctx.slots.entries('student.mistakes')).toHaveLength(1)
  const tools = ctx.slots.entries('student.knowledge.tools')[0]!
  const { textbookActions } = (tools.inject as () => { textbookActions(id: StudentSessionId): { openSession(id: string): Promise<void> } })()
  await textbookActions('playback-session' as StudentSessionId).openSession('textbook-complete')
  expect(refresh).toHaveBeenCalledOnce()
  expect(openSession).toHaveBeenLastCalledWith('textbook-complete')
  expect(refresh.mock.invocationCallOrder[0]).toBeLessThan(openSession.mock.invocationCallOrder[0]!)
  const removed = subscribe.mock.calls.find(([event]) => event === 'api-session/removed')![1] as (id: StudentSessionId) => void
  removed('ordinary-session' as StudentSessionId)
  expect(refresh).toHaveBeenCalledTimes(1)
  removed('textbook-complete' as StudentSessionId)
  removed('mistake-complete' as StudentSessionId)
  expect(refresh).toHaveBeenCalledTimes(3)
  const entry = ctx.slots.entries('student.desk')[0]
  expect(entry?.inject).toBeTypeOf('function')
  const factory = entry!.inject as () => { openLesson: (sessionId: StudentSessionId, lessonId: string) => Promise<OpenmaicPlaybackResult> }
  const sessionId = 'playback-session' as StudentSessionId
  const open = factory().openLesson(sessionId, 'playback-lesson')
  await expect(open).resolves.toEqual(value)
  expect(call).toHaveBeenCalledExactlyOnceWith('/api', 'studentOpenmaicPlayback/open', { args: { sessionId: 'playback-session', lessonId: 'playback-lesson' } }, expect.any(AbortSignal))
  const library = ctx.slots.entries('student.knowledge.textbooks')[0]!
  const { generation, pairPhone } = (library.inject as () => { pairPhone(id: StudentSessionId): Promise<unknown>; generation: {
    create(source: StudentSessionId): Promise<StudentSessionId>
    submit(target: StudentSessionId, selection: KnowledgeGeneration, id: string): Promise<void>
  } })()
  const target = await generation.create(sessionId)
  expect(create).toHaveBeenCalledExactlyOnceWith({ workspaceId: 'books', agentPreset: 'student' })
  const selection: KnowledgeGeneration = { bookId: 'book', indexSha256: 'a'.repeat(64), target: { unit: 'Unit One' }, mode: 'course' }
  await generation.submit(target, selection, 'generate')
  expect(call).toHaveBeenLastCalledWith('/api', 'student/submitIntent', { args: { sessionId: 'new-learning', request: { requestId: 'generate', intent: { version: 2, nativeSessionId: 'new-learning', generation: selection, request: expect.stringContaining('openmaic_generate') } } } }, expect.any(AbortSignal))
  expect(openSession).toHaveBeenLastCalledWith('new-learning')
  await pairPhone(sessionId)
  expect(call).toHaveBeenLastCalledWith('/api', 'student/mistakePair', { args: { sessionId } }, expect.any(AbortSignal))
})
