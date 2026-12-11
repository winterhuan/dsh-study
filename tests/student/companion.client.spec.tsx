// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { CompanionStage } from '../../src/student/client/companion/CompanionStage.tsx'
import { CompanionOverlay } from '../../src/student/client/companion/CompanionOverlay.tsx'
import { createCompanionRig } from '../../src/student/client/companion/avatar-3d-rig.ts'
import { clearCompanionBus, publishCompanionContext, reportAssistantReply, reportCompanionListening, reportCompanionSignal, setCompanionExamQuiet } from '../../src/student/client/companion/companion-bus.ts'
import { TtsSettings } from '../../src/student/client/tts-settings.tsx'
import { en } from '../../src/student/client/locales.ts'
import { en as settingsEn } from '../../src/student/client/openmaic-settings-copy.ts'

afterEach(() => { cleanup(); localStorage.clear(); clearCompanionBus(); vi.restoreAllMocks(); vi.unstubAllGlobals() })
const t = (key: keyof typeof en) => en[key]
const st = (key: keyof typeof settingsEn) => settingsEn[key]

it('switches between cartoon tutor and adventure personas, persists preference, collapses cleanly and fires contextual actions', () => {
  const onAction = vi.fn()
  const { unmount } = render(<CompanionStage sessionId="s1" visible working={false} pendingRewards={2} showOnboarding={false} onAction={onAction} t={t} />)

  expect(screen.getByRole('img', { name: en.compCharTeacher }).getAttribute('data-companion-character')).toBe('teacher')
  expect(screen.getByText(en.compPendingRewards.replace('{n}', '2'))).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.compActRewards }))
  expect(onAction).toHaveBeenCalledWith('rewards')

  fireEvent.click(screen.getByRole('button', { name: en.compCharOtter }))
  expect(screen.getByRole('img', { name: en.compCharOtter }).getAttribute('data-companion-character')).toBe('otter')

  fireEvent.click(screen.getByRole('button', { name: en.compCollapse }))
  expect(screen.getByRole('button', { name: en.compExpand })).toBeTruthy()
  unmount()

  // Persisted persona and collapsed preference restore across mounts
  render(<CompanionStage sessionId="s1" visible working={false} pendingRewards={0} showOnboarding onAction={onAction} t={t} />)
  expect(screen.getByRole('img', { name: en.compCharOtter })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.compExpand }))
  fireEvent.click(screen.getByRole('button', { name: en.compActOnboarding }))
  expect(onAction).toHaveBeenCalledWith('onboarding')
})

it('reacts to thinking, listening and encouragement signals and plays host TTS or falls back to browser speech', async () => {
  const speak = vi.fn()
  const cancel = vi.fn()
  vi.stubGlobal('speechSynthesis', { speak, cancel, getVoices: () => [] })
  vi.stubGlobal('SpeechSynthesisUtterance', class {
    lang = ''
    rate = 1
    voice = null
    onboundary: (() => void) | null = null
    onend: (() => void) | null = null
    onerror: (() => void) | null = null
    constructor(public text: string) {}
  })

  const synthesize = vi.fn(async () => ({ mode: 'browser' as const }))
  const view = render(<CompanionStage sessionId="s2" visible working={false} pendingRewards={0} showOnboarding={false} recommendedTopicTitle="Subtraction" synthesize={synthesize} onAction={vi.fn()} t={t} />)

  // Thinking state when assistant is running
  view.rerender(<CompanionStage sessionId="s2" visible working pendingRewards={0} showOnboarding={false} recommendedTopicTitle="Subtraction" synthesize={synthesize} onAction={vi.fn()} t={t} />)
  expect(screen.getByRole('img').getAttribute('data-companion-mood')).toBe('thinking')

  // Listening state when learner records audio
  view.rerender(<CompanionStage sessionId="s2" visible working={false} pendingRewards={0} showOnboarding={false} recommendedTopicTitle="Subtraction" synthesize={synthesize} onAction={vi.fn()} t={t} />)
  reportCompanionListening('s2', true)
  await waitFor(() => expect(screen.getByRole('img').getAttribute('data-companion-mood')).toBe('listening'))
  reportCompanionListening('s2', false)

  // Celebrating pulse
  reportCompanionSignal('s2', 'celebrating')
  await waitFor(() => expect(screen.getByRole('img').getAttribute('data-companion-mood')).toBe('celebrating'))

  // Auto-read settled assistant reply through host TTS -> browser fallback
  fireEvent.click(screen.getByRole('checkbox', { name: en.compAutoSpeak }))
  reportAssistantReply('s2', 1, 'Great thinking! Try breaking 17 into 10 and 7.')
  await waitFor(() => expect(synthesize).toHaveBeenCalledWith(expect.objectContaining({ text: 'Great thinking! Try breaking 17 into 10 and 7.', language: 'en' }), expect.any(AbortSignal)))
  await waitFor(() => expect(speak).toHaveBeenCalledOnce())
})

it('edits and saves companion TTS mode and external endpoint in TtsSettings', async () => {
  const mutate = vi.fn(async () => true)
  const notify = vi.fn()
  const form = { state: { status: 'ready' as const, writable: true, revision: 1, value: { tts: { mode: 'auto', voice: '', baseUrl: '', model: 'tts-1' } } }, mutate }
  render(<TtsSettings form={form as never} t={st} notify={notify} />)

  fireEvent.click(screen.getByRole('tab', { name: settingsEn.ttsModeExternal }))
  fireEvent.change(screen.getByLabelText(settingsEn.ttsBaseUrl), { target: { value: 'https://tts.example.com/v1' } })
  fireEvent.change(screen.getByLabelText(settingsEn.ttsVoice), { target: { value: 'nova' } })
  fireEvent.change(screen.getByLabelText(settingsEn.ttsApiKey), { target: { value: 'sk-test-tts' } })
  fireEvent.click(screen.getByRole('button', { name: settingsEn.ttsSave }))
  await waitFor(() => expect(mutate).toHaveBeenCalledWith([
    { op: 'set', path: ['tts', 'mode'], value: 'external' },
    { op: 'set', path: ['tts', 'baseUrl'], value: 'https://tts.example.com/v1' },
    { op: 'set', path: ['tts', 'voice'], value: 'nova' },
    { op: 'set', path: ['tts', 'apiKey'], value: 'sk-test-tts' },
  ], 1))
  expect(notify).toHaveBeenCalledWith(true)
})

it('builds, animates and cleanly disposes all four 3D companion rigs and toggles 3D/2D preference', () => {
  for (const character of ['teacher', 'otter', 'fox', 'astronaut'] as const) {
    const rig = createCompanionRig(character)
    expect(rig.scene.children.length).toBeGreaterThan(0)
    for (const mood of ['idle', 'thinking', 'listening', 'speaking', 'encouraging', 'celebrating'] as const) {
      rig.update(1.2, 0.016, { mood, mouthOpen: mood === 'speaking' ? 0.75 : 0, speaking: mood === 'speaking', pointerX: 0.4, pointerY: -0.2, reducedMotion: false })
    }
    rig.dispose()
  }

  render(<CompanionStage sessionId="s3" visible working={false} pendingRewards={0} showOnboarding={false} onAction={vi.fn()} t={t} />)
  const toggle = screen.getByRole('button', { name: en.compToggle3d })
  expect(toggle.textContent).toBe(en.compRender3d)
  fireEvent.click(toggle)
  expect(toggle.textContent).toBe(en.compRender2d)
})

it('docks floating CompanionOverlay at bottom-right by default, cycles to bottom-left and sidebar, and hides during formal exams', async () => {
  publishCompanionContext({
    sessionId: 'dock-s1',
    visible: true,
    working: false,
    pendingRewards: 0,
    showOnboarding: false,
    onAction: vi.fn(),
  })
  render(<CompanionOverlay t={t} useSessions={(() => ({})) as never} useResource={(() => ({ status: 'idle' })) as never} />)
  expect(document.querySelector('[data-companion-dock="bottom-right"]')).toBeTruthy()

  // Cycle bottom-right -> bottom-left -> sidebar
  fireEvent.click(screen.getByRole('button', { name: en.compSwitchPlacement }))
  await waitFor(() => expect(document.querySelector('[data-companion-dock="bottom-left"]')).toBeTruthy())

  // Formal exam attempt silences and hides the floating overlay
  setCompanionExamQuiet(true)
  await waitFor(() => expect(document.querySelector('[data-companion-dock]')).toBeNull())
  setCompanionExamQuiet(false)
  await waitFor(() => expect(document.querySelector('[data-companion-dock="bottom-left"]')).toBeTruthy())

  // Switching to sidebar unmounts the floating overlay so only the sidebar copy renders
  fireEvent.click(screen.getByRole('button', { name: en.compSwitchPlacement }))
  await waitFor(() => expect(document.querySelector('[data-companion-dock]')).toBeNull())
})
