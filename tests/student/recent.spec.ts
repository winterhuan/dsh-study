import { Context } from '@deepseek-ai/cordis'
import { SessionId, SessionLogOffset } from '@deepseek-ai/dsh-session'
import SessionProjections from '@deepseek-ai/dsh-session-projection'
import { createUserMessage, createAssistantMessage } from '@deepseek-ai/dsh-llm'
import { expect, it, onTestFinished } from 'vitest'
import { StudentRecent } from '../../src/student/tutoring/recent.ts'
import type {} from '../../src/student/remote-service.ts'
import { createSessionFixture, createUnpublishedSessionFixture, mountSessionFixture } from './session-fixtures.ts'

it('rebuilds detached evidence and admission receipts from checkpoints plus native suffixes', async () => {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await mountSessionFixture(ctx)
  await ctx.plugin(SessionProjections)
  await ctx.plugin(StudentRecent)
  const session = await createSessionFixture(ctx, 'learning')
  const message = createUserMessage({ source: { kind: 'user', rpcId: 'answer', studentRequestHash: 'hash', studentAttempt: { question: '2 + 3?', answer: '5', recording: false } }, content: [{ type: 'text', text: '5' }] })
  session.append('agent/inbox/spliced', { target: 'next-turn', start: 0, inserted: [message] })
  session.append('user/message', message, { surfaceOp: 'append' })
  const checkpoint = ctx.sessionProjections.checkpoint(session)
  function feedback(text: string) {
    session.append('assistant/message', { turn: 1, step: 0, message: createAssistantMessage({ source: { provider: 'fixture', model: 'fixture' }, content: [{ type: 'text', text }] }), stream: [
      { type: 'chunk', time: 3, chunk: { type: 'block-start', index: 0, blockType: 'text' } },
      { type: 'text-chunks', time0: 3, index: 0, dt: [], texts: [text] },
      { type: 'chunk', time: 4, chunk: { type: 'block-end', index: 0, block: { type: 'text', text } } },
    ] }, { surfaceOp: 'append' })
  }
  feedback('Correct: five.')
  session.append('user/message', createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text: 'Unrelated chat' }] }), { surfaceOp: 'append' })
  feedback('Unrelated feedback')
  expect(ctx.studentRecent.entries(session)).toMatchObject([{ question: '2 + 3?', answer: '5', feedback: 'Correct: five.' }])
  const events = session.snapshotEvents()
  expect(ctx.studentRecent.entriesFromEvents(events)).toEqual(ctx.studentRecent.entries(session))
  expect(ctx.studentRecent.attemptsFromEvents(events)).toEqual(ctx.studentRecent.attempts(session))
  const detached = ctx.studentRecent.entries(session)
  detached[0]!.answer = 'mutated'
  expect(ctx.studentRecent.entries(session)[0]!.answer).toBe('5')
  const replay = ctx.sessionProjections.restore(checkpoint, events, SessionLogOffset(0), session.header, SessionLogOffset(0))
  expect(replay.checkpoint).toEqual(ctx.sessionProjections.checkpoint(session))
  const prepared = await createUnpublishedSessionFixture(ctx, 'reloaded', events)
  ctx.sessionProjections.hydrate(prepared, checkpoint, events, SessionLogOffset(0))
  expect(ctx.studentRecent.entries(prepared)).toEqual(ctx.studentRecent.entries(session))
  expect(ctx.studentRecent.accepted(prepared, 'answer')).toBe(true)
  expect(ctx.studentRecent.accepted(prepared, 'missing')).toBe(false)
})
