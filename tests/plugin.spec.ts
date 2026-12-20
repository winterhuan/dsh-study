/** Upstream tools run through the same scoped registry as the Study preset. */
import { Context } from '@deepseek-ai/cordis'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import { assembleContextFor } from '@deepseek-ai/dsh-agent'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import { SessionId } from '@deepseek-ai/dsh-session'
import type { ToolCallId } from '@deepseek-ai/dsh-llm'
import { expect, it, onTestFinished } from 'vitest'
import * as Openmaic from '../src/index.ts'

async function setup() {
  const ctx = new Context()
  onTestFinished(() => ctx.fiber.dispose())
  await mountAgentLoopTestDependencies(ctx)
  await ctx.plugin(SkillRegistry)
  ctx.provide('studentOpenmaic', { maxWaitMs: 600000, pollIntervalMs: 5000 })
  await ctx.plugin(AgentLoop)
  const { agent } = await ctx.agents.create({ sessionId: SessionId('openmaic'), meta: { cwd: '/work' }, setup: async scope => { await scope.plugin(Openmaic) } })
  return { ctx, agent }
}

it('registers generation, renderers, skills and their prompts only in the owning preset', async () => {
  const { ctx, agent } = await setup()
  const prompt = await ctx.systemPrompt.assemble(assembleContextFor(agent))
  for (const suffix of ['generate', 'render', 'widget', 'slide']) {
    expect(ctx.tools.get(`openmaic_${suffix}`, agent)).toBeDefined()
    expect(ctx.tools.get(`openmaic_${suffix}`)).toBeUndefined()
    expect(prompt.sections.some(section => String(section.text).includes(`openmaic_${suffix}`))).toBe(true)
  }
  expect(ctx.tools.get('study_explainer', agent)).toBeDefined()
  expect(ctx.tools.get('study_explainer')).toBeUndefined()
  expect(prompt.sections.some(section => String(section.text).includes('study_explainer'))).toBe(true)
  expect(ctx.tools.get('study_3d_lab', agent)).toBeDefined()
  expect(ctx.tools.get('study_3d_lab')).toBeUndefined()
  expect(prompt.sections.some(section => String(section.text).includes('study_3d_lab'))).toBe(true)
  expect((await ctx.skills.list({ scope: agent })).map(skill => skill.name).sort()).toEqual(['openmaic-render', 'openmaic-slide', 'openmaic-teach', 'openmaic-widget', 'study-explainer'])
})

it.each([
  ['<div class="card">hello</div>', false, 'inline'],
  ['<!doctype html><p>x</p>', true, 'document-skeleton'],
])('renders or rejects a fragment through the native executor', async (fragment, error, message) => {
  const { ctx, agent } = await setup()
  const batch = await ctx.tools.execute({ agent, signal: new AbortController().signal, calls: [{ type: 'tool-call', id: 'render' as ToolCallId, name: 'openmaic_render', arguments: JSON.stringify({ fragment, title: 'Demo' }) }] })
  const result = batch.results[0]!.result
  expect(Boolean(result.isError)).toBe(error)
  expect(JSON.stringify(result)).toContain(message)
})
