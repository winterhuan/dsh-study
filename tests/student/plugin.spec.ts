import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import SkillRegistry, { renderSkillContent } from '@deepseek-ai/dsh-skill'
import SystemPrompt from '@deepseek-ai/dsh-system-prompt'
import ToolRuntime, { type ToolRunContext } from '@deepseek-ai/dsh-tools'
import { apply as applyNativeToolExecutor, inject as nativeToolExecutorInject } from '@deepseek-ai/dsh-tool-executor-native'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import * as student from '../../src/student/agent.ts'
import { createStudySkillProvider } from '../../src/student/skill-provider.ts'

async function fixture() {
  const cwd = await mkdtemp(join(tmpdir(), 'dsh-student-test-'))
  onTestFinished(() => rm(cwd, { recursive: true, force: true }))
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await ctx.plugin(SystemPrompt)
  await ctx.plugin(ToolRuntime)
  await ctx.plugin({ apply: applyNativeToolExecutor, inject: nativeToolExecutorInject })
  await ctx.plugin(SkillRegistry)
  await ctx.plugin(LocalFileSystem, { cwd })
  const plugin = ctx.plugin(student)
  await plugin.await()
  const policy = { resolve: vi.fn(() => undefined) }
  function execution(name = 'study_status', signal = new AbortController().signal, sessionId = 'student-session'): ToolRunContext {
    const agent = { session: { id: sessionId, header: { cwd } }, ctx: { root: ctx, get: (name: string) => name === 'sandboxPolicy' ? policy : ctx.get(name) } } as Agent
    const callId = 'study-call' as ToolRunContext['callId']
    return { agent, signal, callId, rootCallId: callId, name, arguments: {}, token: Symbol('study') as ToolRunContext['token'], deferContext() {}, concludeTurn() {} }
  }
  return { cwd, ctx, plugin, execution }
}

describe('independently loaded student plugin', () => {
  it('provides a platform shell in the learning preset for actions such as printing', async () => {
    const patch = await readFile(new URL('../../cordis.patch.yml', import.meta.url), 'utf8')
    expect(patch).toContain("name: '@deepseek-ai/dsh-tool-bash'\n            disabled: !!js process.platform === 'win32'")
    expect(patch).toContain("name: '@deepseek-ai/dsh-tool-pwsh'\n            disabled: !!js process.platform !== 'win32'")
  })

  it('loads the study skill through the DSH provider and disposes all contributions', async () => {
    const { ctx, plugin } = await fixture()
    expect((await ctx.skills.list()).map(item => item.name)).toEqual(['study'])
    const provider = createStudySkillProvider()
    const candidates = await provider.list({})
    if (!Array.isArray(candidates)) throw new Error('Expected a complete catalog')
    const candidate = candidates[0]!
    const skill = (await provider.get(candidate, {}))!
    expect(renderSkillContent(skill)).toContain('Base directory for this skill:')
    if (skill.resourceBase?.kind !== 'directory') throw new Error('Expected a resource directory')
    expect(await readdir(skill.resourceBase.path)).toEqual(['SKILL.md'])
    expect(await provider.get({ ...candidate, path: '/etc/passwd' }, {})).toBeUndefined()
    expect(ctx.tools.get('study_status')).toBeUndefined()
    expect(ctx.tools.get('study_review')).toBeUndefined()
    expect(ctx.tools.get('study_update')).toBeUndefined()
    await plugin.dispose()
    expect(await ctx.skills.list()).toEqual([])
    expect(ctx.tools.get('study_update')).toBeUndefined()
    expect(ctx.tools.get('study_status')).toBeUndefined()
    expect(ctx.tools.get('study_review')).toBeUndefined()
    expect(ctx.tools.get('study_course')).toBeUndefined()
  })

  it('keeps the real resident parameter JSON below the accepted ceiling', async () => {
    const { ctx } = await fixture()
    const schemas = ctx.tools.schemas().filter(tool => tool.name.startsWith('study_'))
    expect(schemas.map(tool => tool.name)).toEqual(['study_course', 'study_learning_feedback'])
    expect(schemas.reduce((sum, tool) => sum + JSON.stringify(tool.parameters).length, 0)).toBeLessThanOrEqual(30000)
  })
})
