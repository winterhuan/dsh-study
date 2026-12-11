// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session'
import { LearningRewards, RewardEntry } from '../../src/student/client/learning-rewards.tsx'
import { en } from '../../src/student/client/locales.ts'
import type { RewardCommand, RewardResult, RewardView } from '../../src/student/rewards/schema.ts'

afterEach(cleanup)
const t = (key: keyof typeof en) => en[key]
const empty: RewardView = { settings: { revision: 0, theme: null, startedAt: null, agreement: null }, count: 0, receipts: [], total: 0, offset: 0, pending: [], pendingTotal: 0, agreementProgress: 0 }
const active: RewardView = { ...empty, settings: { ...empty.settings, revision: 1, theme: 'ocean', startedAt: 1 } }
function show(data = active) {
  const command = vi.fn(async (_input: RewardCommand): Promise<RewardResult> => ({ rewards: data, receipt: null, added: false }))
  const props = { data, available: true, command, evidence: vi.fn(), home: vi.fn(), refresh: vi.fn(), page: 0, setPage: vi.fn(), notify: vi.fn(), t }
  const view = render(<LearningRewards {...props} />)
  return { ...props, update: (value: RewardView | undefined, available = true) => view.rerender(<LearningRewards {...props} data={value} available={available} />) }
}
function click(name: string) { fireEvent.click(screen.getByRole('button', { name, exact: true })) }
it('requires a theme on first visit and does not claim historical records', async () => {
  const f = show(empty)
  fireEvent.click(screen.getByRole('button', { name: new RegExp(en.rwForest) }))
  await waitFor(() => expect(f.command).toHaveBeenCalledWith({ action: 'theme', revision: 0, theme: 'forest' }))
  expect(screen.getByText(en.rwOld)).toBeTruthy()
  f.update({ ...active, settings: { ...active.settings, theme: 'forest' } })
  expect(screen.getByText(en.rwSprout)).toBeTruthy()
  expect(f.command).toHaveBeenCalledOnce()
})
it('shows the real answer and feedback before a claim, prevents double clicks and offers rest after success', async () => {
  const row = { id: 'attempt', sessionId: SessionId('main'), at: 2, title: 'Addition', question: '27 + 8?', answer: '34', feedback: 'Try making ten', recording: false, outcome: 'incorrect' as const, hint: 'unknown' as const, source: 'conversation' as const }
  const f = show({ ...active, count: 4, pending: [row], pendingTotal: 1 })
  expect(screen.queryByRole('button', { name: en.rwFinish })).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: /27 \+ 8/ }))
  expect(screen.getByText(row.feedback)).toBeTruthy()
  expect(screen.getByText(en.contentAnswer + ': 34')).toBeTruthy()
  const pending = Promise.withResolvers<RewardResult>()
  f.command.mockReturnValueOnce(pending.promise)
  click(en.rwFinish); click(en.rwFinish)
  expect(f.command).toHaveBeenCalledOnce()
  pending.resolve({ rewards: { ...active, count: 5 }, receipt: { evidenceId: row.id, sessionId: row.sessionId, kind: 'try', at: 3, step: 5 }, added: true })
  await screen.findByText(en.rwEarned)
  expect(screen.getByText(en.rwTry)).toBeTruthy()
  expect(screen.getByText(en.rwOtter)).toBeTruthy()
  click(en.rwToday); expect(f.home).toHaveBeenCalledOnce()
})
it('retains family drafts across reload, disables stale saves and rebases only after explicit review', async () => {
  const f = show()
  click(en.rwFamily)
  fireEvent.change(screen.getByRole('textbox', { name: en.rwFamilyLabel }), { target: { value: 'Walk in the park' } })
  f.update(undefined, false)
  f.update({ ...active, settings: { ...active.settings, revision: 2 } })
  expect(screen.getByRole('textbox').value).toBe('Walk in the park')
  expect(screen.getByRole('button', { name: en.rwFamilySave }).disabled).toBe(true)
  click(en.rwRebase); click(en.rwFamilySave)
  await waitFor(() => expect(f.command).toHaveBeenCalledWith({ action: 'agreement', revision: 2, title: 'Walk in the park' }))
})
it('keeps answer review on save failure and never celebrates an idempotent retry', async () => {
  const row = { id: 'attempt', sessionId: SessionId('main'), at: 2, title: 'Addition', question: '27 + 8?', answer: '34', feedback: 'Try making ten', recording: false, outcome: 'incorrect' as const, hint: 'unknown' as const, source: 'conversation' as const }
  const f = show({ ...active, pending: [row], pendingTotal: 1 })
  fireEvent.click(screen.getByRole('button', { name: /27 \+ 8/ }))
  f.command.mockRejectedValueOnce(new Error('Offline'))
  click(en.rwFinish)
  await waitFor(() => expect(f.notify).toHaveBeenCalledWith('Offline', false))
  expect(screen.getByText(row.feedback)).toBeTruthy()
  click(en.rwFinish)
  await waitFor(() => expect(f.notify).toHaveBeenCalledWith(en.rwDuplicate, true))
  expect(f.command.mock.calls).toEqual([[{ action: 'claim', evidenceId: 'attempt' }], [{ action: 'claim', evidenceId: 'attempt' }]])
  expect(screen.queryByText(en.rwEarned)).toBeNull()
})
it('opens original evidence, supports paging and does not invent another collectible after completion', () => {
  const receipt = { question: '27 + 8?', evidenceId: 'answer', sessionId: SessionId('main'), kind: 'remember' as const, step: 1, at: 5 }
  const f = show({ ...active, count: 25, total: 25, receipts: [receipt] })
  expect(screen.getByText(en.rwComplete)).toBeTruthy()
  expect(screen.queryByText(/more steps/)).toBeNull()
  fireEvent.click(screen.getByRole('tab', { name: en.rwMemories }))
  expect(screen.getByText('27 + 8?')).toBeTruthy()
  click(en.rwEvidence)
  expect(f.evidence).toHaveBeenCalledWith('answer')
  click(en.wbNext); expect(f.setPage).toHaveBeenCalledWith(1)
})
it('keeps family progress separate from lifetime marks and disables mutations offline', () => {
  const f = show({ ...active, count: 10, agreementProgress: 2, settings: { ...active.settings, agreement: { title: 'A walk', start: 8, fulfilledAt: null } } })
  click(en.rwFamily)
  expect(screen.getByText(en.rwFamilyWaiting)).toBeTruthy()
  expect(screen.queryByRole('button', { name: en.rwFamilyMark })).toBeNull()
  f.update({ ...active, agreementProgress: 5, settings: { ...active.settings, agreement: { title: 'A walk', start: 0, fulfilledAt: null } } }, false)
  expect(screen.getByRole('button', { name: en.rwFamilyMark }).disabled).toBe(true)
})
it('keeps one compact home entry and a clear pending-goal label', () => {
  const open = vi.fn()
  render(<RewardEntry data={{ ...active, pendingTotal: 2 }} open={open} t={t} />)
  click(en.rwTitle)
  expect(open).toHaveBeenCalledOnce()
  expect(screen.getByText(en.rwPending.replace('{n}', '2'))).toBeTruthy()
})

it('reopens the album from home while retaining a family draft', () => {
  const props = { data: active, available: true, command: vi.fn(), evidence: vi.fn(), home: vi.fn(), refresh: vi.fn(), page: 0, setPage: vi.fn(), notify: vi.fn(), t }
  const view = render(<LearningRewards {...props} entry={1} />)
  click(en.rwFamily)
  fireEvent.change(screen.getByRole('textbox'), { target: { value: 'Explore the park' } })
  view.rerender(<LearningRewards {...props} entry={2} />)
  expect(screen.getByRole('tab', { name: en.rwCollection })).toBeTruthy()
  click(en.rwFamily)
  expect(screen.getByRole('textbox').value).toBe('Explore the park')
})

it('returns to the adventure album from a collectible card detail view via the primary button', () => {
  const f = show()
  fireEvent.click(screen.getByRole('button', { name: new RegExp(en.rwShell) }))
  click(en.rwAlbum)
  expect(screen.getByRole('tab', { name: en.rwCollection })).toBeTruthy()
  expect(f.home).not.toHaveBeenCalled()
})
