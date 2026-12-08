// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import type { SessionListState, SessionSummary } from '@deepseek-ai/dsh-api-session-controller/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots'
import { KnowledgeHome } from '../../src/student/client/learning-content.tsx'
import { en } from '../../src/student/client/locales.ts'

afterEach(cleanup)
const t = (key: keyof typeof en) => en[key]
function summary(id: string, patch: Partial<SessionSummary> = {}): SessionSummary {
  return { id: SessionId(id), cwd: '/books', displayTitle: id, running: false, retainedBy: {}, blank: false, updatedAt: 1, ...patch }
}
function show(initial: SessionSummary[], phase: SessionListState['phase'] = 'ready') {
  let state: SessionListState = { ids: [], byId: {}, phase, projectionsBySession: {} }
  function update(items: SessionSummary[], phase: SessionListState['phase']) { state = { ids: items.map(item => item.id), byId: Object.fromEntries(items.map(item => [item.id, item])), phase, projectionsBySession: {} } }
  update(initial, phase)
  const useSessions: PropsRuntime<'main'>['useSessions'] = selector => selector(state)
  const useResource = vi.fn(() => ({ status: 'live' as const }))
  const renderSlot = vi.fn((_slot: string, _owner: object) => <div>Library content</div>)
  const view = () => <KnowledgeHome {...{ t, useSessions, useResource, renderSlot }} />
  const { rerender } = render(view())
  return { renderSlot, useResource, update(items: SessionSummary[], phase: SessionListState['phase'] = 'ready') { update(items, phase); rerender(view()) } }
}

it('waits for the initial session list instead of claiming there is no learning session', () => {
  const f = show([], 'pending')
  expect(screen.getByLabelText(en.menuLoading).getAttribute('aria-busy')).toBe('true')
  expect(screen.queryByText(en.menuNoSession)).toBeNull()
  expect(f.useResource).not.toHaveBeenCalled()
  f.update([summary('saved-student', { projectionValues: { agentPreset: 'student' } })])
  expect(screen.queryByLabelText(en.menuLoading)).toBeNull()
  expect(screen.getByRole('tab', { name: en.menuShelf })).toBeTruthy()
  expect(f.renderSlot).toHaveBeenCalledWith('student.knowledge.textbooks', expect.objectContaining({ workspaceSessionId: SessionId('saved-student') }))
})

it('opens a cold workspace before its optional preset summary is available', () => {
  const f = show([summary('cold')])
  expect(screen.queryByText(en.menuNoSession)).toBeNull()
  expect(f.renderSlot).toHaveBeenCalledWith('student.knowledge.textbooks', expect.objectContaining({ workspaceSessionId: SessionId('cold') }))
  f.update([summary('cold', { projectionValues: { agentPreset: 'student' } })])
  expect(screen.getByRole('tab', { name: en.menuShelf })).toBeTruthy()
})

it('does not select background workers, subagents or explicitly different presets', () => {
  const f = show([
    summary('textbook-review-11111111-1111-1111-1111-111111111111'),
    summary('background', { cwd: `/records/student-imports/${'a'.repeat(64)}` }),
    summary('child', { parentId: SessionId('parent') }),
    summary('delegated', { origin: 'subagent' }),
    summary('standard', { projectionValues: { agentPreset: 'standard' } }),
  ])
  expect(screen.getByText(en.menuNoSession)).toBeTruthy()
  expect(f.renderSlot).not.toHaveBeenCalled()
  expect(f.useResource).not.toHaveBeenCalled()
})

it('shows the empty state only after an empty session list has arrived', () => {
  show([])
  expect(screen.getByText(en.menuNoSession)).toBeTruthy()
  expect(screen.queryByLabelText(en.menuLoading)).toBeNull()
})


it('mounts mistakes on demand and pauses their reads when returning to the bookshelf', () => {
  const f = show([summary('library')])
  expect(f.renderSlot.mock.calls.some(call => call[0] === 'student.knowledge.mistakes')).toBe(false)
  fireEvent.click(screen.getByRole('tab', { name: en.menuMistakeShelf }))
  expect(f.renderSlot).toHaveBeenLastCalledWith('student.knowledge.mistakes', { sessionId: SessionId('library'), active: true })
  fireEvent.click(screen.getByRole('tab', { name: en.menuShelf }))
  expect(f.renderSlot).toHaveBeenLastCalledWith('student.knowledge.mistakes', { sessionId: SessionId('library'), active: false })
})
