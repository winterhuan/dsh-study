// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { RewardDiorama, type RewardDioramaProps } from '../src/student/client/reward-diorama.tsx'
import { LearningRewards } from '../src/student/client/learning-rewards.tsx'
import { zh, type Translate } from '../src/student/client/locales.ts'
import { clearCompanionBus, companionAudioState, setCompanionExamQuiet, setStudyAudio } from '../src/student/client/companion/companion-bus.ts'
import type { DioramaItemId } from '../src/student/client/scene3d/diorama-models.ts'
import type { RewardView } from '../src/student/rewards/schema.ts'

const t: Translate = key => zh[key]

const ITEM_META: Record<DioramaItemId, { name: string; fact: string }> = {
  shell: { name: zh.rwShell, fact: zh.rwShellFact },
  otter: { name: zh.rwOtter, fact: zh.rwOtterFact },
  turtle: { name: zh.rwTurtle, fact: zh.rwTurtleFact },
  whale: { name: zh.rwWhale, fact: zh.rwWhaleFact },
  sprout: { name: zh.rwSprout, fact: zh.rwSproutFact },
  fox: { name: zh.rwFox, fact: zh.rwFoxFact },
  pond: { name: zh.rwPond, fact: zh.rwPondFact },
  newSprout: { name: zh.rwNewSprout, fact: zh.rwNewSproutFact },
  planet: { name: zh.rwPlanet, fact: zh.rwPlanetFact },
  rocket: { name: zh.rwRocket, fact: zh.rwRocketFact },
  saturn: { name: zh.rwSaturn, fact: zh.rwSaturnFact },
  probe: { name: zh.rwProbe, fact: zh.rwProbeFact },
}

function baseProps(overrides: Partial<RewardDioramaProps> = {}): RewardDioramaProps {
  return {
    theme: 'ocean',
    unlockedIds: ['shell', 'otter'],
    hasRemember: false,
    placements: { otter: { slot: 0, facing: 0 }, shell: { slot: 2, facing: 0 } },
    companionCharacter: 'otter',
    visible: true,
    available: true,
    busy: false,
    revision: 1,
    onSavePlacements: vi.fn(async () => {}),
    itemMeta: ITEM_META,
    t,
    ...overrides,
  }
}

function dioramaRegion(): HTMLElement {
  return screen.getByRole('region', { name: zh.dioramaStageLabel })
}

function slotButton(slotNumber: number): HTMLElement {
  return within(dioramaRegion()).getByRole('button', { name: zh.dioramaSlotLabel.replace('{n}', String(slotNumber)) })
}

function stubBrowserSpeech() {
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
  return { speak, cancel }
}

function rewardView(revision = 1, count = 5): RewardView {
  return {
    settings: { revision, theme: 'ocean', startedAt: 100, agreement: null },
    count,
    receipts: [],
    total: 0,
    offset: 0,
    pending: [],
    pendingTotal: 0,
    agreementProgress: 0,
  }
}

afterEach(() => {
  cleanup()
  clearCompanionBus()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it('falls back to the 2D picture book in jsdom and only renders unlocked collectibles', () => {
  render(<RewardDiorama {...baseProps({ placements: { otter: { slot: 0, facing: 0 }, shell: { slot: 2, facing: 0 }, turtle: { slot: 1, facing: 0 } } })} />)
  const region = dioramaRegion()
  expect(region.getAttribute('data-diorama-3d')).toBe('false')
  expect(screen.getByText(zh.dioramaFallback)).toBeTruthy()
  const art = region.querySelector('img')
  expect(art?.getAttribute('src')).toMatch(/^data:image\/svg\+xml,/)
  expect(within(region).getByRole('button', { name: zh.rwShell })).toBeTruthy()
  expect(within(region).getByRole('button', { name: zh.rwOtter })).toBeTruthy()
  expect(within(region).queryByRole('button', { name: zh.rwTurtle })).toBeNull()
  expect(within(region).queryByRole('button', { name: zh.rwWhale })).toBeNull()

  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaEdit }))
  expect(slotButton(2).textContent).not.toContain(zh.rwTurtle)
  expect(slotButton(3).textContent).toContain(zh.rwShell)
})

it('shows the fact of a selected collectible, reads it aloud, and yields to active study audio', async () => {
  const { speak } = stubBrowserSpeech()
  const synthesizeSpeech = vi.fn(async () => ({ mode: 'browser' as const }))
  render(<RewardDiorama {...baseProps({ synthesizeSpeech })} />)
  const region = dioramaRegion()

  fireEvent.click(within(region).getByRole('button', { name: zh.rwOtter }))
  expect(within(region).getByText(zh.rwOtterFact)).toBeTruthy()
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaReadFact }))
  await waitFor(() => expect(synthesizeSpeech).toHaveBeenCalledWith(expect.objectContaining({ text: zh.rwOtterFact }), expect.any(AbortSignal)))
  await waitFor(() => expect(speak).toHaveBeenCalledOnce())
  expect(within(region).getByRole('button', { name: zh.dioramaStopRead })).toBeTruthy()

  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaStopRead }))
  const owner = {}
  act(() => setStudyAudio(owner, true))
  expect(companionAudioState()).toBe('playback')
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaReadFact }))
  expect(synthesizeSpeech).toHaveBeenCalledTimes(1)
  expect(speak).toHaveBeenCalledTimes(1)
  expect(within(region).getByText(zh.dioramaAudioBusy)).toBeTruthy()
  expect(companionAudioState()).toBe('playback')
})

it('arranges unlocked items in edit mode, blocks occupied slots, rotates and saves through the rewards command', async () => {
  const command = vi.fn(async () => ({ rewards: rewardView(), receipt: null, added: false }))
  const notify = vi.fn()
  render(<LearningRewards
    entry={0}
    data={rewardView(3, 5)}
    available
    command={command}
    evidence={vi.fn()}
    home={vi.fn()}
    refresh={vi.fn()}
    page={0}
    setPage={vi.fn()}
    notify={notify}
    t={t}
  />)
  const region = await screen.findByRole('region', { name: zh.dioramaStageLabel })
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaEdit }))
  fireEvent.click(within(region).getByRole('button', { name: zh.rwOtter }))

  fireEvent.click(slotButton(3))
  expect(within(region).getByText(zh.dioramaSlotOccupied)).toBeTruthy()
  expect(slotButton(3).textContent).toContain(zh.rwShell)

  fireEvent.click(slotButton(2))
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaRotate }))
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaSave }))

  await waitFor(() => expect(command).toHaveBeenCalledWith({
    action: 'diorama',
    revision: 3,
    theme: 'ocean',
    placements: { shell: { slot: 2, facing: 0 }, otter: { slot: 1, facing: 1 } },
  }))
  expect(notify).toHaveBeenCalledWith(zh.dioramaSaved, true)
})

it('switches between 3D and 2D and stops reading while exam quiet hides the 3D stage', async () => {
  const { cancel } = stubBrowserSpeech()
  const synthesizeSpeech = vi.fn(async () => ({ mode: 'browser' as const }))
  const { container } = render(<RewardDiorama {...baseProps({ synthesizeSpeech })} />)
  const region = dioramaRegion()

  expect(region.getAttribute('data-diorama-mode')).toBe('3d')
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaMode2d }))
  expect(region.getAttribute('data-diorama-mode')).toBe('2d')
  expect(within(region).queryByText(zh.dioramaFallback)).toBeNull()
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaMode3d }))
  expect(region.getAttribute('data-diorama-mode')).toBe('3d')

  fireEvent.click(within(region).getByRole('button', { name: zh.rwOtter }))
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaReadFact }))
  await waitFor(() => expect(within(region).getByRole('button', { name: zh.dioramaStopRead })).toBeTruthy())

  act(() => setCompanionExamQuiet(true))
  expect(within(region).getByText(zh.dioramaExamQuiet)).toBeTruthy()
  expect(region.getAttribute('data-diorama-3d')).toBe('false')
  expect(container.querySelector('canvas')).toBeNull()
  expect(within(region).getByRole('button', { name: zh.dioramaReadFact })).toBeTruthy()
  expect((within(region).getByRole('button', { name: zh.dioramaReadFact }) as HTMLButtonElement).disabled).toBe(true)
  expect(cancel).toHaveBeenCalled()
})

it('shows a conflict notice when the external revision changes and keeps the draft', () => {
  const onSavePlacements = vi.fn(async () => {})
  const props = baseProps({ revision: 1, onSavePlacements })
  const view = render(<RewardDiorama {...props} />)
  const region = dioramaRegion()

  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaEdit }))
  fireEvent.click(within(region).getByRole('button', { name: zh.rwOtter }))
  fireEvent.click(slotButton(2))
  expect(slotButton(2).textContent).toContain(zh.rwOtter)

  view.rerender(<RewardDiorama {...props} revision={2} />)
  expect(screen.getByText(zh.dioramaConflict)).toBeTruthy()
  expect(slotButton(2).textContent).toContain(zh.rwOtter)
  expect((screen.getByRole('button', { name: zh.dioramaSave }) as HTMLButtonElement).disabled).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: zh.dioramaRebase }))
  expect(screen.queryByText(zh.dioramaConflict)).toBeNull()
  expect((screen.getByRole('button', { name: zh.dioramaSave }) as HTMLButtonElement).disabled).toBe(false)
})

it('launches subject shortcuts from the compact landmark bar and opens the agreement callback from the badge', () => {
  const onLaunchSubject = vi.fn()
  const onOpenAgreement = vi.fn()
  render(<RewardDiorama {...baseProps({
    onLaunchSubject,
    onOpenAgreement,
    agreement: { title: '周末去公园', fulfilledAt: null },
    agreementProgress: 2,
  })} />)
  const region = dioramaRegion()
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaLandmarkMath }))
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaLandmarkChinese }))
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaLandmarkEnglish }))
  expect(onLaunchSubject.mock.calls.map(call => call[0])).toEqual(['math', 'chinese', 'english'])

  const badge = within(region).getByRole('button', { name: zh.dioramaAgreementBadge.replace('{title}', '周末去公园') })
  expect(badge.textContent).toContain(zh.rwFamilyWaiting)
  fireEvent.click(badge)
  expect(onOpenAgreement).toHaveBeenCalledOnce()
})

it('opens the family agreement view from the diorama badge and forwards subject shortcuts through the album', async () => {
  const onLaunchSubject = vi.fn()
  const data = rewardView(2, 10)
  data.settings = { ...data.settings, agreement: { title: '周末去公园', start: 4, fulfilledAt: null } }
  data.agreementProgress = 2
  render(<LearningRewards
    entry={0}
    data={data}
    available
    command={vi.fn(async () => ({ rewards: data, receipt: null, added: false }))}
    evidence={vi.fn()}
    home={vi.fn()}
    refresh={vi.fn()}
    page={0}
    setPage={vi.fn()}
    notify={vi.fn()}
    onLaunchSubject={onLaunchSubject}
    t={t}
  />)
  const region = await screen.findByRole('region', { name: zh.dioramaStageLabel })
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaLandmarkMath }))
  expect(onLaunchSubject).toHaveBeenCalledWith('math')
  fireEvent.click(within(region).getByRole('button', { name: zh.dioramaAgreementBadge.replace('{title}', '周末去公园') }))
  expect(screen.getByText(zh.rwFamilyTitle)).toBeTruthy()
  expect(screen.getByText(zh.rwFamilyWaiting)).toBeTruthy()
})
