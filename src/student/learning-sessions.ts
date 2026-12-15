import type { Context } from '@deepseek-ai/cordis'
import { isStudentTaskSession, isStudentTaskWorkspace } from './task-session.ts'

/** Readable main sessions in this workspace, regardless of the active agent preset. */
export async function learningSessions(ctx: Context, cwd: string, signal: AbortSignal) {
  if (isStudentTaskWorkspace(cwd)) return []
  return (await ctx.sessionQuery.listSessions(signal)).filter(({ header }) =>
    header.cwd === cwd && !header.parentSession && header.origin !== 'subagent' &&
    !isStudentTaskSession(header.id) && ctx.remoteAccess.allows({ kind: 'session', id: header.id }))
}
