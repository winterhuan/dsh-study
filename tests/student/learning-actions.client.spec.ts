// @vitest-environment jsdom
import { Context } from '@deepseek-ai/cordis'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { expect, it, onTestFinished, vi } from 'vitest'
import { createLearningActions } from '../../src/student/client/learning-actions.ts'
import { activitySchema, type LearningCommand } from '../../src/student/learning/activity-schema.ts'
import { en } from '../../src/student/client/locales.ts'

it('reuses the admitted answer revision after a draft flush and a lost answer response', async () => {
  const ctx = new Context()
  onTestFinished(async () => { await ctx.fiber.dispose(); localStorage.clear() })
  const activity = activitySchema.parse({ id: 'activity', owner: { learnerId: 'child', termId: 'term' }, sessionId: 'session', state: 'active', revision: 1, createdAt: 1, updatedAt: 1,
    source: { title: 'Greetings', subject: 'english', hash: 'a'.repeat(64), selection: { kind: 'passage', bookId: 'book', lessonId: 'lesson', indexSha256: 'b'.repeat(64) }, text: 'Hello', images: [] },
    checkpoint: { questionId: 'question' }, questions: [{ id: 'question', prompt: 'Reply', type: 'text', revision: 1, instance: 'instance', nonce: 'nonce', originId: 'question', accepting: true, createdAt: 1 }], attempts: [], events: [] })
  const requests: LearningCommand[] = []
  let failed = false
  const learning = vi.fn(async (_id, command: LearningCommand) => {
    requests.push(structuredClone(command))
    if (command.action === 'answer' && !failed) { failed = true; throw new Error('response lost') }
    return { ok: true, value: { activity: { ...activity, revision: 2, checkpoint: { ...activity.checkpoint, draft: 'Hello' } }, sourceState: 'current', delivery: [] } }
  })
  ctx.provide('remote', { student: { learning } })
  const api = createLearningActions(ctx, key => en[key])
  api.schedule(activity, { ...activity.checkpoint, draft: 'Hello' }, vi.fn(), vi.fn())
  const command: LearningCommand = { action: 'answer', id: activity.id, requestId: 'answer', revision: 1, questionId: 'question', questionRevision: 1, instance: 'instance', nonce: 'nonce', answer: 'Hello', skipped: false }
  await expect(api.command(SessionId('session'), command)).rejects.toThrow('response lost')
  await api.command(SessionId('session'), command)
  expect(requests.map(r => r.action)).toEqual(['checkpoint', 'answer', 'answer'])
  expect(requests[1]).toEqual(requests[2])
  expect(requests[1]).toMatchObject({ revision: 2 })
})
