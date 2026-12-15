// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { en } from '../../src/student/client/locales.ts'
import { nextResume } from '../../src/student/client/companion/companion-guide.ts'
import { safeDock } from '../../src/student/client/companion/companion-dock.ts'
import { TutoringAnswerForm } from '../../src/student/client/tutoring-answer.tsx'
import { observeStudyMedia } from '../../src/student/client/companion/audio-priority.ts'
import { clearCompanionBus, companionAudioState, setStudyAudio, readCompanionBus, setCompanionExamQuiet } from '../../src/student/client/companion/companion-bus.ts'

const t = (key: keyof typeof en) => en[key]
afterEach(() => { cleanup(); clearCompanionBus() })

it('compares eligible positions by session, then recency, without treating position as completion', () => {
  const sessionId = SessionId('session-a')
  const common = { bookId: 'b', lessonId: 'l', indexSha256: 'f'.repeat(64), sessionId, index: 3, updatedAt: 100 }
  const listen = { ...common, audioId: 'a', revision: 2, sha256: 'a'.repeat(64) }
  const recite = { ...common, maskMode: 'clue' as const, total: 7, completedCount: 1, contentSha256: 'c'.repeat(64), updatedAt: 200 }
  expect(nextResume(sessionId, listen, recite)?.kind).toBe('recitation')
  expect(nextResume(sessionId, listen, { ...recite, sessionId: SessionId('session-b') })?.kind).toBe('listening')
  expect(nextResume(sessionId, undefined, { ...recite, index: 7 })).toBeUndefined()
})

it('moves a floating stage away from submit and returns no position if the viewport is full', () => {
  const viewport = { left: 0, top: 0, right: 390, bottom: 670 }
  const target = { x: 54, y: 510 }
  const dock = safeDock(320, 144, viewport, target, [{ ...viewport, top: 500 }])
  expect(dock!.y + 144).toBeLessThan(500)
  expect(safeDock(320, 144, viewport, target, [viewport])).toBeUndefined()
})

it('reveals a first step only on demand and drafts other questions without submission', () => {
  const draftHint = vi.fn(), submit = vi.fn()
  const form = (question: string) => <TutoringAnswerForm sourceKind="turn" callId="turn-1" sessionId="s"
    initialQuestion={question} draftHint={draftHint} submit={submit} t={t} />
  const view = render(form('32 - 8'))
  expect(screen.queryByText(/reach 30/)).toBeNull()
  expect(readCompanionBus('s').exercise).toBeUndefined()
  const hintButton = screen.getByRole('button', { name: en.compHint })
  fireEvent.focusIn(hintButton)
  expect(readCompanionBus('s').exercise?.ask).toBeTypeOf('function')
  fireEvent.click(hintButton)
  expect(readCompanionBus('s').exercise?.hint).toMatch(/reach 30/)
  fireEvent.pointerDown(document.body)
  expect(readCompanionBus('s').exercise).toBeUndefined()
  expect(screen.getByText(/reach 30/)).toBeTruthy()
  expect(draftHint).not.toHaveBeenCalled()
  view.rerender(form('Which word fits?'))
  expect(screen.queryByText(/reach 30/)).toBeNull()
  const ask = screen.getByRole('button', { name: en.compDraftAction })
  setCompanionExamQuiet(true)
  fireEvent.click(ask)
  expect(draftHint).not.toHaveBeenCalled()
  setCompanionExamQuiet(false)
  fireEvent.click(ask)
  expect(draftHint).toHaveBeenCalledWith(expect.stringContaining('Which word fits?'))
  expect(submit).not.toHaveBeenCalled()
  view.unmount()
  expect(readCompanionBus('s').exercise).toBeUndefined()
})

it('keeps a recording quiet through overlapping native media and releases a removed player', async () => {
  const stop = observeStudyMedia()
  const recorder = {}
  const view = render(<audio controls />)
  try {
    const player = view.container.querySelector('audio')!
    fireEvent.play(player)
    expect(companionAudioState()).toBe('playback')
    setStudyAudio(recorder, true, true)
    fireEvent.pause(player)
    expect(companionAudioState()).toBe('recording')
    fireEvent.play(player)
    setStudyAudio(recorder, false)
    expect(companionAudioState()).toBe('playback')
    view.unmount()
    await Promise.resolve()
    expect(companionAudioState()).toBe('free')
  } finally { stop() }
})
