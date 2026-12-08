// @vitest-environment jsdom
import { render, cleanup, act } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { LearningCard } from '../../src/student/client/learning-card.tsx'
import { activitySchema } from '../../src/student/learning/activity-schema.ts'
import { en } from '../../src/student/client/locales.ts'

afterEach(cleanup)
it('accepts drafts only from the bound frame and detaches it when the question leaves the conversation', () => {
  const activity = activitySchema.parse({ id: 'activity', owner: { learnerId: 'child', termId: 'term' }, sessionId: 'session', state: 'active', revision: 1, createdAt: 1, updatedAt: 1,
    source: { title: 'Greetings', subject: 'english', hash: 'a'.repeat(64), selection: { kind: 'passage', bookId: 'book', lessonId: 'lesson', indexSha256: 'b'.repeat(64) }, text: 'Hello', images: [] },
    checkpoint: { questionId: 'question' }, questions: [{ id: 'question', prompt: 'Reply', type: 'text', presentation: 'card', revision: 1, instance: 'instance', nonce: 'nonce', originId: 'question', accepting: true, createdAt: 1 }], attempts: [], events: [] })
  const schedule = vi.fn(), api = { recover: () => undefined, schedule }
  const useResource = () => ({ status: 'live', value: { data: { activity, sourceState: 'current', delivery: [] } } })
  const view = render(<LearningCard sessionId={SessionId('session')} id="activity" questionId="question" api={api} useResource={useResource} t={key => en[key]} />)
  const frame = view.container.querySelector('iframe')!, source = frame.contentWindow
  const data = { type: 'student-answer', version: 1, instance: 'instance', nonce: 'nonce', questionId: 'question', revision: 1, requestId: 'draft', action: 'draft', answer: 'Hello' }
  act(() => window.dispatchEvent(new MessageEvent('message', { source: window, data })))
  expect(schedule).not.toHaveBeenCalled()
  act(() => window.dispatchEvent(new MessageEvent('message', { source, data: { ...data, nonce: 'forged' } })))
  expect(schedule).not.toHaveBeenCalled()
  act(() => window.dispatchEvent(new MessageEvent('message', { source, data })))
  expect(schedule).toHaveBeenCalledOnce()
  view.unmount()
  act(() => window.dispatchEvent(new MessageEvent('message', { source, data })))
  expect(schedule).toHaveBeenCalledOnce()
})

it('renders answer evidence without recovering an unrelated local draft', () => {
  const activity = activitySchema.parse({ id: 'activity', owner: { learnerId: 'child', termId: 'term' }, sessionId: 'session', state: 'active', revision: 2, createdAt: 1, updatedAt: 1,
    source: { title: 'Greetings', subject: 'english', hash: 'a'.repeat(64), selection: { kind: 'passage', bookId: 'book', lessonId: 'lesson', indexSha256: 'b'.repeat(64) }, text: 'Hello', images: [] },
    checkpoint: { questionId: 'question' }, questions: [{ id: 'question', prompt: 'Reply', type: 'text', revision: 1, instance: 'instance', nonce: 'nonce', originId: 'question', accepting: false, createdAt: 1 }],
    attempts: [{ id: 'attempt', questionId: 'question', questionRevision: 1, answer: 'Hello', skipped: false, hints: [], at: 1, feedback: [], deliveryId: 'delivery' }], events: [] })
  const recover = vi.fn(() => activity.checkpoint)
  const view = render(<LearningCard sessionId={SessionId('session')} id="activity" attemptId="attempt" api={{ recover }} useResource={() => ({ status: 'live', value: { data: { activity, sourceState: 'current', delivery: [] } } })} t={key => en[key]} />)
  expect(recover).not.toHaveBeenCalled()
  expect(view.container.textContent).toContain(en.learningSaved)
  expect(view.container.textContent).not.toContain(en.learningDraftRecovered)
})
