import type { Context } from '@deepseek-ai/cordis'
import type { AgentHandle, CreateAgentOptions } from '@deepseek-ai/dsh-agent'
import { createHash } from 'node:crypto'
import { mkdir, realpath } from 'node:fs/promises'
import { join, basename } from 'node:path'
import type {} from '@deepseek-ai/dsh-session-persistence'
import type {} from '@deepseek-ai/dsh-session-query'
import type {} from '@deepseek-ai/dsh-session-title'
import type {} from '@deepseek-ai/dsh-workspace'
import { isStudentTaskSession, isStudentTaskWorkspace } from './task-session.ts'

/** Run source-limited workers outside learning workspaces and retain their native histories. */
export async function createImportAgent(ctx: Context, workspace: string, options: Omit<CreateAgentOptions, 'meta'>): Promise<AgentHandle> {
  const directory = join(ctx.studentRecords.root, 'student-imports', createHash('sha256').update(workspace).digest('hex'))
  await mkdir(directory, { recursive: true, mode: 0o700 })
  const cwd = await realpath(directory)
  const registry = ctx.get('workspaceRegistry')
  const project = await registry?.create(cwd, `课本后台处理 · ${basename(workspace)}`)
  const handle = await ctx.agents.create({ ...options, meta: { cwd } })
  try { await project?.attachSession(handle.agent.id) }
  catch (error) { await handle.dispose(); throw error }
  return handle
}

/** Hide legacy import records without deleting them or resuming their temporary tools. */
export function registerTaskSessions(ctx: Context): void {
  ctx.on('agent/created', ({ agent, source }) => {
    if (source === 'startup' || !isStudentTaskSession(agent.id)) return
    agent.ctx.effect(() => agent.ctx.tools.restrict({ allow: [] }))
    agent.ctx.on('agent/pre-step', async () => ({ kind: 'reject' }))
  })
  ctx.inject(['workspaceRegistry', 'sessionPersistence', 'sessionQuery'], async scope => {
    for (const { header } of await scope.sessionPersistence.list()) {
      if (!isStudentTaskSession(header.id) || isStudentTaskWorkspace(header.cwd) || header.origin === 'subagent' || scope.workspaceRegistry.archivedSessionIds.includes(header.id)) continue
      try {
        const title = await scope.sessionQuery.readTitle(header.id)
        if (/^(课本解析|课本知识|错题识别) · /u.test(title?.title ?? '')) await scope.workspaceRegistry.archiveSession(header.id)
      } catch (error) { scope.logger.warn('Student import record could not be archived: %s', error) }
    }
  })
}
