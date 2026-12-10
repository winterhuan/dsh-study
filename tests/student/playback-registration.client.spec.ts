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
  const value: OpenmaicPlaybackResult = { status: 'opened', classroomUrl: 'https://open.maic.chat/classroom/original' }
  const popup = { opener: window, closed: false, location: { replace: vi.fn() }, close: vi.fn() }
  const openTab = vi.spyOn(window, 'open').mockReturnValue(popup as Window)
  onTestFinished(() => openTab.mockRestore())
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
    'sidebar.right.pane.tab.title': { kind: 'keyed', scope: 'session' },
    'conversation.composer': { kind: 'chain', scope: 'session' },
    'conversation.chat.turnTail': { kind: 'list', scope: 'session' },
  } }, () => null)
  ctx.provide('locale', { register: () => () => {}, bind: () => (key: keyof typeof en) => en[key] })
  const registerResource = vi.fn(() => () => {})
  ctx.provide('resources', { register: registerResource })
  const create = vi.fn().mockResolvedValue('new-learning')
  const refresh = vi.fn(async () => {})
  const release = vi.fn()
  const retain = vi.fn(() => ({ release }))
  ctx.provide('sessions', { retain, refresh, list: createSnapshotStore({ byId: {} }), create })
  const archived = 'textbook-11111111-1111-1111-1111-111111111111'
  ctx.provide('workspaces', { list: createSnapshotStore({ items: [{ workspaceId: 'books', sessionIds: ['playback-session'] }], archivedSessionIds: [archived] }) })
  const openSession = vi.fn()
  const unarchiveSession = vi.fn(async () => {})
  ctx.provide('uiWorkspace', { openSession, unarchiveSession })
  ctx.provide('uiSession', { adapter: { current: createSnapshotStore({ key: undefined }) } })
  ctx.provide('sidebarRightTabs', { register: () => () => {} })
  const openResource = vi.fn()
  ctx.provide('sidebarRight', { mounted: createSnapshotStore(undefined), openTab: vi.fn(), openResource, active: vi.fn() })
  ctx.provide('conversation', {})
  ctx.provide('uiConversation', { userText: { register: vi.fn(() => () => {}) } })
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
  await textbookActions('playback-session' as StudentSessionId).openSession('textbook-11111111-1111-1111-1111-111111111111')
  expect(refresh).toHaveBeenCalledOnce()
  expect(unarchiveSession).toHaveBeenCalledExactlyOnceWith(archived)
  expect(openSession).toHaveBeenCalledExactlyOnceWith(archived)
  expect(refresh.mock.invocationCallOrder[0]).toBeLessThan(openSession.mock.invocationCallOrder[0]!)
  expect(openResource).not.toHaveBeenCalled()
  expect(registerResource.mock.calls.flat().some(value => value.protocol === 'student-task')).toBe(false)
  await textbookActions('playback-session' as StudentSessionId).openSession('mistake-22222222-2222-2222-2222-222222222222')
  expect(unarchiveSession).toHaveBeenCalledTimes(1)
  expect(openSession).toHaveBeenLastCalledWith('mistake-22222222-2222-2222-2222-222222222222')
  expect(subscribe.mock.calls.some(([event]) => event === 'api-session/removed')).toBe(true)
  const readOnly = ctx.slots.entries('conversation.composer')[0]!
  const select = readOnly.select as (owner: { sessionId: string }) => unknown
  expect(select({ sessionId: 'textbook-11111111-1111-1111-1111-111111111111' })).not.toBeNull()
  expect(select({ sessionId: 'new-learning' })).toBeNull()
  const entry = ctx.slots.entries('student.desk')[0]
  expect(entry?.inject).toBeTypeOf('function')
  const factory = entry!.inject as () => { openLesson: (sessionId: StudentSessionId, lessonId: string) => Promise<OpenmaicPlaybackResult> }
  const sessionId = 'playback-session' as StudentSessionId
  const open = factory().openLesson(sessionId, 'playback-lesson')
  expect(openTab).toHaveBeenCalledWith('about:blank', '_blank')
  expect(popup.opener).toBeNull()
  await expect(open).resolves.toEqual(value)
  expect(popup.location.replace).toHaveBeenCalledWith(value.classroomUrl)
  expect(call).toHaveBeenCalledExactlyOnceWith('/api', 'studentOpenmaicPlayback/open', { args: { sessionId: 'playback-session', lessonId: 'playback-lesson' } }, expect.any(AbortSignal))
  const library = ctx.slots.entries('student.knowledge.textbooks')[0]!
  const { generation, pairPhone } = (library.inject as () => { pairPhone(id: StudentSessionId): Promise<unknown>; generation: {
    openCourse(source: StudentSessionId, id: string): Promise<void>
    create(source: StudentSessionId): Promise<StudentSessionId>
    submit(target: StudentSessionId, selection: KnowledgeGeneration, id: string): Promise<void>
  } })()
  await generation.openCourse(sessionId, 'playback-lesson')
  expect(openTab).toHaveBeenCalledTimes(2)
  expect(popup.location.replace).toHaveBeenCalledTimes(2)
  const target = await generation.create(sessionId)
  expect(create).toHaveBeenCalledExactlyOnceWith({ workspaceId: 'books', agentPreset: 'student' })
  const selection: KnowledgeGeneration = { bookId: 'book', indexSha256: 'a'.repeat(64), target: { unit: 'Unit One' }, mode: 'course' }
  await generation.submit(target, selection, 'generate')
  expect(call).toHaveBeenLastCalledWith('/api', 'student/submitIntent', { args: { sessionId: 'new-learning', request: { requestId: 'generate', intent: { version: 2, nativeSessionId: 'new-learning', generation: selection, request: expect.stringContaining('openmaic_generate') } } } }, expect.any(AbortSignal))
  expect(openSession).toHaveBeenLastCalledWith('new-learning')
  await pairPhone(sessionId)
  expect(call).toHaveBeenLastCalledWith('/api', 'student/mistakePair', { args: { sessionId } }, expect.any(AbortSignal))
})
