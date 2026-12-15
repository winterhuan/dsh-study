// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { CompanionStage } from '../../src/student/client/companion/CompanionStage.tsx'
import { CompanionOverlay } from '../../src/student/client/companion/CompanionOverlay.tsx'
import { createCompanionRig } from '../../src/student/client/companion/avatar-3d-rig.ts'
import { clearCompanionBus, publishCompanionContext, reportAssistantReply, reportCompanionListening, reportCompanionSignal, setCompanionExamQuiet, setStudyAudio, updateCompanionPrefs } from '../../src/student/client/companion/companion-bus.ts'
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
  expect(onAction).toHaveBeenCalledWith('rewards', undefined)

  expect(screen.getAllByRole('button')).toHaveLength(4)
  fireEvent.click(screen.getByRole('button', { name: en.compMore }))
  fireEvent.click(screen.getByRole('button', { name: en.compCharOtter }))
  fireEvent.click(screen.getByRole('button', { name: en.compDone }))
  expect(screen.getByRole('img', { name: en.compCharOtter }).getAttribute('data-companion-character')).toBe('otter')

  fireEvent.click(screen.getByRole('button', { name: en.compCollapse }))
  expect(screen.getByRole('button', { name: en.compExpand })).toBeTruthy()
  unmount()

  // Persisted persona and collapsed preference restore across mounts
  render(<CompanionStage sessionId="s1" visible working={false} pendingRewards={0} showOnboarding onAction={onAction} t={t} />)
  expect(screen.getByRole('img', { name: en.compCharOtter })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.compExpand }))
  fireEvent.click(screen.getByRole('button', { name: en.compActOnboarding }))
  expect(onAction).toHaveBeenCalledWith('onboarding', undefined)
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
  fireEvent.click(screen.getByRole('button', { name: en.compMore }))
  fireEvent.click(screen.getByRole('checkbox', { name: en.compAutoSpeak }))
  fireEvent.click(screen.getByRole('button', { name: en.compDone }))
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
  fireEvent.click(screen.getByRole('button', { name: en.compMore }))
  const toggle = screen.getByRole('combobox', { name: en.compToggle3d }) as HTMLSelectElement
  expect(toggle.value).toBe('3d')
  fireEvent.change(toggle, { target: { value: '2d' } })
  expect(toggle.value).toBe('2d')
})

it('uses automatic docking, preserves manual placement and silences both mounts in exams', async () => {
  const context = { sessionId: 'dock-s1', visible: true, working: false, pendingRewards: 0, showOnboarding: false, onAction: vi.fn() }
  publishCompanionContext(context)
  render(<CompanionOverlay t={t} useSessions={(() => ({})) as never} useResource={(() => ({ status: 'idle' })) as never} />)
  expect(screen.getByRole('button', { name: en.compExpand })).toBeTruthy()
  act(() => publishCompanionContext({ ...context, embedded: true }))
  expect(document.querySelector('[data-companion-dock]')).toBeNull()
  act(() => updateCompanionPrefs({ placement: 'bottom-right' }))
  fireEvent.click(screen.getByRole('button', { name: en.compMore }))
  fireEvent.change(screen.getByRole('combobox', { name: en.compSwitchPlacement }), { target: { value: 'bottom-left' } })
  expect(document.querySelector('[data-companion-dock="bottom-left"]')).toBeTruthy()
  act(() => setCompanionExamQuiet(true))
  expect(document.querySelector('[data-companion-dock]')).toBeNull()
  act(() => setCompanionExamQuiet(false))
  expect(document.querySelector('[data-companion-dock="bottom-left"]')).toBeTruthy()
  act(() => updateCompanionPrefs({ placement: 'sidebar' }))
  expect(document.querySelector('[data-companion-dock]')).toBeNull()
  render(<CompanionStage {...context} t={t} />)
  act(() => setCompanionExamQuiet(true))
  expect(screen.queryByLabelText(en.compTitle)).toBeNull()
})

it('speaks the prompt rather than an old reply, aborts preparation and ignores late speech', async () => {
  let finish!: (value: { mode: 'browser' }) => void
  const synthesize = vi.fn((_request: unknown, _signal: AbortSignal) => new Promise<{ mode: 'browser' }>(resolve => { finish = resolve }))
  const speak = vi.fn(), cancel = vi.fn()
  vi.stubGlobal('speechSynthesis', { speak, cancel })
  vi.stubGlobal('SpeechSynthesisUtterance', class {})
  reportAssistantReply('quiet', 1, 'Prior reply')
  updateCompanionPrefs({ autoSpeak: true })
  render(<CompanionStage sessionId="quiet" visible working={false} resumeListeningSentence={4} resumeTitle="At the Park"
    synthesize={synthesize} pendingRewards={3} showOnboarding={false} onAction={vi.fn()} t={t} />)
  expect(synthesize).not.toHaveBeenCalled()
  act(() => reportAssistantReply('quiet', 2, 'Late history', Date.now() - 60_000))
  expect(synthesize).not.toHaveBeenCalled()
  expect(screen.getByText('At the Park')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: en.compSpeak }))
  expect(synthesize.mock.calls[0]?.[0]).toMatchObject({ text: en.compResumeListening.replace('{n}', '4') })
  expect(screen.getByRole('button', { name: en.compStop })).toBeTruthy()
  const owner = {}
  act(() => setStudyAudio(owner, true, true))
  expect(synthesize.mock.calls[0]?.[1].aborted).toBe(true)
  expect(screen.queryByRole('button', { name: en.compSpeak })).toBeNull()
  act(() => reportAssistantReply('quiet', 3, 'Never replay'))
  await act(async () => finish({ mode: 'browser' }))
  act(() => setStudyAudio(owner, false))
  expect(synthesize).toHaveBeenCalledTimes(1)
  expect(speak).not.toHaveBeenCalled()
  expect(cancel).not.toHaveBeenCalled()
})
