import { Context } from '@deepseek-ai/cordis'
import { SessionLogOffset } from '@deepseek-ai/dsh-session'
import { Session } from '@deepseek-ai/dsh-session-store'
import type { SessionStoredStateRows } from '@deepseek-ai/dsh-session-data'
import SessionProjections from '@deepseek-ai/dsh-session-projection'
import type { MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit'
import { createUserMessage, createAssistantMessage } from '@deepseek-ai/dsh-llm'
import { expect, it, onTestFinished } from 'vitest'
import { StudentRecent } from '../../src/student/tutoring/recent.ts'
import type {} from '../../src/student/remote-service.ts'
import { createSessionFixture, mountSessionFixture } from './session-fixtures.ts'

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
  const snap = session.readonlyView().getState('studentRecent')!
  const checkpoint: SessionStoredStateRows = {
    studentRecent: { ver: snap.meta.stateVersion, seq: snap.meta.seq, val: structuredClone(snap.value) },
  }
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
  expect(ctx.studentRecent.evidenceFromEvents(events)).toEqual({ attempts: ctx.studentRecent.attempts(session), recent: ctx.studentRecent.entries(session) })
  const detached = ctx.studentRecent.entries(session)
  detached[0]!.answer = 'mutated'
  expect(ctx.studentRecent.entries(session)[0]!.answer).toBe('5')
  const replayedData = (ctx.sessionData as MemorySessionDataService).replayDecodedLog(
    { header: session.header, events, inheritedEventCount: SessionLogOffset(0), eventState: 'snapshot' },
    { checkpoint },
  )
  const prepared = Session.fromData(replayedData, { mode: 'restore' })
  expect(ctx.studentRecent.entries(prepared)).toEqual(ctx.studentRecent.entries(session))
  expect(ctx.studentRecent.accepted(prepared, 'answer')).toBe(true)
  expect(ctx.studentRecent.accepted(prepared, 'missing')).toBe(false)
})
