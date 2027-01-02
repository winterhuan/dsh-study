// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { Context } from '@deepseek-ai/cordis'
import { apply as applyRemote, inject as remoteInject } from '@deepseek-ai/dsh-api-gateway/client'
import { SlotRegistry } from '@deepseek-ai/dsh-client-ui-renderer/client'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { afterEach, describe, expect, it, onTestFinished, vi } from 'vitest'
import * as registerModule from '../../src/student/client/app/register.tsx'
import * as sidebarShim from '../../src/student/client/sidebar.tsx'
import { StudyAppProvider, useOptionalStudyApp, useStudyApp } from '../../src/student/client/app/StudyProvider.tsx'
import { createStudyNavigator, requestExamNavigation } from '../../src/student/client/platform/navigation/navigator.ts'
import { createStudyToastController } from '../../src/student/client/platform/toast/store.ts'
import { en } from '../../src/student/client/locales.ts'
import type { StudentSessionId } from '../../src/student/types.ts'

afterEach(() => { cleanup() })

describe('Phase 2 client app registration and StudyAppProvider', () => {
  it('re-exports register entry points identically through the sidebar.tsx compatibility shim', () => {
    expect(sidebarShim.name).toBe(registerModule.name)
    expect(sidebarShim.inject).toBe(registerModule.inject)
    expect(sidebarShim.apply).toBe(registerModule.apply)
  })

  it('provides StudyAppContext to descendants and returns null outside provider', () => {
    function Probe({ required }: { required?: boolean }) {
      const value = required ? useStudyApp() : useOptionalStudyApp()
      return <div data-testid="probe">{value ? 'connected' : 'missing'}</div>
    }

    render(<Probe />)
    expect(screen.getByTestId('probe').textContent).toBe('missing')
    cleanup()

    const navigator = createStudyNavigator()
    const toast = createStudyToastController()
    render(
      <StudyAppProvider value={{ navigator, toast, actions: {} as never }}>
        <Probe required />
      </StudyAppProvider>,
    )
    expect(screen.getByTestId('probe').textContent).toBe('connected')
  })

  it('throws when useStudyApp is called outside StudyAppProvider', () => {
    function Broken() {
      useStudyApp()
      return null
    }
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {})
    try {
      expect(() => render(<Broken />)).toThrow('useStudyApp must be called inside StudyAppProvider')
    } finally {
      spy.mockRestore()
    }
  })

  it('bridges StudyNavigator exam intents and toast notifications into registered slots', async () => {
    const ctx = new Context()
    onTestFinished(() => ctx.fiber.dispose())

    const unexpected = () => { throw new Error('Unexpected transport call') }
    ctx.provide('typert', { remotes: { register: () => () => {} }, contexts: { getClient: () => undefined } })
    ctx.provide('connection', {
      interactions: 'none',
      isLoopback: true,
      generation: createSnapshotStore(undefined),
      state: createSnapshotStore(undefined),
      rpc: { call: vi.fn(async () => ({ ok: true, value: undefined })), open: unexpected },
      start: unexpected,
      openWebSocket: unexpected,
    })
    await ctx.plugin({ inject: remoteInject, apply: applyRemote })
    const offSub = vi.spyOn(ctx.remote, '$on').mockImplementation(() => () => {})
    onTestFinished(() => offSub.mockRestore())

    await ctx.plugin(SlotRegistry)
    ctx.slots.register({
      name: 'root',
      children: {
        main: { kind: 'keyed', scope: 'root' },
        'sidebar.panellist': { kind: 'list', scope: 'root' },
        'shell.overlay': { kind: 'list', scope: 'root' },
        'plugins.item': { kind: 'list', scope: 'root' },
        'sidebar.right.pane.tab': { kind: 'keyed', scope: 'session' },
        'sidebar.right.pane.tab.title': { kind: 'keyed', scope: 'session' },
        'conversation.composer': { kind: 'chain', scope: 'session' },
        'conversation.chat.turnTail': { kind: 'list', scope: 'session' },
      },
    }, () => null)

    ctx.provide('locale', { register: () => () => {}, bind: () => (key: keyof typeof en) => en[key] })
    ctx.provide('resources', { register: vi.fn(() => () => {}) })
    ctx.provide('sessions', { retain: vi.fn(() => ({ release: vi.fn() })), refresh: vi.fn(async () => {}), list: createSnapshotStore({ byId: {} }), create: vi.fn() })
    ctx.provide('workspaces', { list: createSnapshotStore({ items: [], archivedSessionIds: [] }) })
    ctx.provide('uiWorkspace', { openSession: vi.fn(), unarchiveSession: vi.fn(async () => {}) })
    ctx.provide('uiSession', { adapter: { current: createSnapshotStore({ key: undefined }) } })
    ctx.provide('sidebarRightTabs', { register: () => () => {} })
    const openTab = vi.fn()
    ctx.provide('sidebarRight', { mounted: createSnapshotStore(undefined), openTab, openResource: vi.fn(), active: vi.fn() })
    ctx.provide('conversation', {})
    ctx.provide('uiConversation', { userText: { register: vi.fn(() => () => {}) } })
    const selectPanel = vi.fn()
    ctx.provide('layout', { selectPanel })

    await ctx.plugin({ inject: registerModule.inject, apply: registerModule.apply })

    const examSlot = ctx.slots.entries('main').find(entry => entry.options.key === registerModule.EXAM_PANEL_ID)
    expect(examSlot).toBeDefined()
    const examProps = (examSlot!.inject as () => {
      notify: (message: string, success: boolean) => void
      hooks: { navigation: ReturnType<typeof createSnapshotStore<{ sequence: number; sessionId?: StudentSessionId; attemptId?: string; versionId?: string }>> }
      onMistakes: () => void
    })()

    const toastSlot = ctx.slots.entries('shell.overlay').find(entry => entry.options.id === 'student-mistakes-toast')
    expect(toastSlot).toBeDefined()
    const toastProps = (toastSlot!.inject as () => {
      hooks: { notice: ReturnType<typeof createSnapshotStore<{ id: number; message: string; tone: string; success: boolean } | undefined>> }
      dismiss: () => void
    })()

    examProps.notify('已保存试卷草稿', true)
    expect(toastProps.hooks.notice.getSnapshot()).toMatchObject({ message: '已保存试卷草稿', tone: 'success', success: true })
    toastProps.dismiss()
    expect(toastProps.hooks.notice.getSnapshot()).toBeUndefined()

    const sessionId = 'session-nav' as StudentSessionId
    requestExamNavigation({ sessionId, versionId: 'ver-42' })
    expect(examProps.hooks.navigation.getSnapshot()).toMatchObject({ sessionId, versionId: 'ver-42' })

    examProps.onMistakes()
    expect(selectPanel).toHaveBeenCalledWith(registerModule.KNOWLEDGE_PANEL_ID)
  })
})
