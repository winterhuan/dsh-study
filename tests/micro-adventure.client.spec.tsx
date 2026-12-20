// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { MicroAdventureBanner, type MicroAdventureProps } from '../src/student/client/micro-adventure.tsx'
import { zh, type Translate } from '../src/student/client/locales.ts'
import { clearCompanionBus, setCompanionExamQuiet } from '../src/student/client/companion/companion-bus.ts'

const t: Translate = key => zh[key]

afterEach(() => {
  cleanup()
  clearCompanionBus()
  window.localStorage.clear()
  vi.restoreAllMocks()
})

function baseProps(overrides: Partial<MicroAdventureProps> = {}): MicroAdventureProps {
  return {
    theme: 'ocean',
    totalSteps: 5,
    completedSteps: 0,
    finished: false,
    mode: 'adventure',
    onModeChange: vi.fn(),
    onOpenRewards: vi.fn(),
    onRest: vi.fn(),
    t,
    ...overrides,
  }
}

it('switches practice mode and persists the preference in localStorage', () => {
  const onModeChange = vi.fn()
  const view = render(<MicroAdventureBanner {...baseProps({ onModeChange })} />)
  fireEvent.click(screen.getByRole('button', { name: zh.adventureModeStandard }))
  expect(onModeChange).toHaveBeenCalledWith('standard')
  expect(window.localStorage.getItem('study-practice-adventure-mode:v1')).toBe('standard')

  view.rerender(<MicroAdventureBanner {...baseProps({ mode: 'standard', onModeChange })} />)
  expect(screen.queryByText(zh.adventureOceanTitle.replace('{n}', '5'))).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: zh.adventureModeAdventure }))
  expect(window.localStorage.getItem('study-practice-adventure-mode:v1')).toBe('adventure')
})

it('shows the themed story heading and gentle progress counter for all three themes', () => {
  const themes = [
    ['ocean', 'adventureOceanTitle'],
    ['forest', 'adventureForestTitle'],
    ['space', 'adventureSpaceTitle'],
  ] as const
  for (const [theme, key] of themes) {
    const view = render(<MicroAdventureBanner {...baseProps({ theme, totalSteps: 5, completedSteps: 2 })} />)
    expect(screen.getByText(zh[key].replace('{n}', '5'))).toBeTruthy()
    expect(screen.getByText(zh.adventureProgress.replace('{done}', '2').replace('{total}', '5'))).toBeTruthy()
    view.unmount()
  }
})

it('updates the progress counter as completed steps increase', () => {
  const view = render(<MicroAdventureBanner {...baseProps({ totalSteps: 5, completedSteps: 1 })} />)
  expect(screen.getByText('已装好 1 / 5 块')).toBeTruthy()
  view.rerender(<MicroAdventureBanner {...baseProps({ totalSteps: 5, completedSteps: 4 })} />)
  expect(screen.getByText('已装好 4 / 5 块')).toBeTruthy()
})

it('shows the gentle wrap-up bar and invokes diorama and rest callbacks when finished', () => {
  const onOpenRewards = vi.fn()
  const onRest = vi.fn()
  render(<MicroAdventureBanner {...baseProps({ totalSteps: 5, completedSteps: 5, finished: true, onOpenRewards, onRest })} />)
  expect(screen.getByText(zh.adventureDoneTitle)).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: zh.adventureOpenRewards }))
  expect(onOpenRewards).toHaveBeenCalledOnce()
  fireEvent.click(screen.getByRole('button', { name: zh.adventureRest }))
  expect(onRest).toHaveBeenCalledOnce()
})

it('hides the whole micro adventure surface while a formal exam is quiet', () => {
  render(<MicroAdventureBanner {...baseProps()} />)
  expect(screen.getByRole('button', { name: zh.adventureModeStandard })).toBeTruthy()
  act(() => setCompanionExamQuiet(true))
  expect(screen.queryByRole('button', { name: zh.adventureModeStandard })).toBeNull()
  expect(screen.queryByText(zh.adventureOceanTitle.replace('{n}', '5'))).toBeNull()
})

it('renders the 2D SVG vehicle fallback when WebGL is unavailable', () => {
  const { container } = render(<MicroAdventureBanner {...baseProps()} />)
  const region = screen.getByRole('region', { name: zh.adventureModeGroup })
  expect(region.getAttribute('data-adventure-3d')).toBe('false')
  expect(screen.getByRole('img', { name: zh.adventureFallback2d })).toBeTruthy()
  expect(container.querySelector('canvas')).toBeNull()
})
