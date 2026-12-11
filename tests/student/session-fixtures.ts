import type { Context } from '@deepseek-ai/cordis'
import { SessionId } from '@deepseek-ai/dsh-session'
import type { Session, SessionHeaderMeta } from '@deepseek-ai/dsh-session'
import SessionStore from '@deepseek-ai/dsh-session-store'
import { createLiveSession, createUnpublishedSession, MemorySessionDataService } from '@deepseek-ai/dsh-agent-loop-testkit'

/** Mount alpha4's real Session data provider and Store for Student Host fixtures. */
export async function mountSessionFixture(ctx: Context): Promise<void> {
  await ctx.plugin(MemorySessionDataService)
  await ctx.plugin(SessionStore)
}

/** Publish a fixture Session through the same Store lifecycle used by DSH. */
export function createSessionFixture(ctx: Context, id: string, meta?: SessionHeaderMeta): Promise<Session> {
  return createLiveSession(ctx, { id: SessionId(id), ...(meta ? { meta } : {}) })
}

/** Create a detached fixture Session from an existing log with the Store's projections. */
export function createUnpublishedSessionFixture(ctx: Context, id: string, seed: readonly import('@deepseek-ai/dsh-session').SessionEvent[]): Promise<Session> {
  return createUnpublishedSession(ctx, { id: SessionId(id), seed, projections: ctx.sessions.messageProjections })
}
