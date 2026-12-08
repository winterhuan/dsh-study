import * as prompts from '../../src/student/client/prompts.ts'
import { estimateMessage, estimateToolsTokens } from '../../upstream/packages/llm/token-meter/src/estimate.ts'
import { Context } from '@deepseek-ai/cordis'
import AgentLoop from '@deepseek-ai/dsh-agent-loop'
import { mountAgentLoopTestDependencies } from '@deepseek-ai/dsh-agent-loop-testkit'
import SessionQuery from '@deepseek-ai/dsh-session-query'
import * as JsonlPersistence from '@deepseek-ai/dsh-session-persistence-jsonl'
import LocalFileSystem from '@deepseek-ai/dsh-fs-local'
import SandboxPolicy from '@deepseek-ai/dsh-sandbox-policy'
import SkillRegistry from '@deepseek-ai/dsh-skill'
import { SessionId } from '@deepseek-ai/dsh-session'
import { LlmAdapter, createUserMessage, type GenerateOptions, type StreamChunk } from '@deepseek-ai/dsh-llm'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { expect, it, onTestFinished, vi } from 'vitest'
import * as Student from '../../src/student/agent.ts'
import { StudentRecords } from '../../src/student/records/service.ts'
import { deliverLearning } from '../../src/student/learning/activity-service.ts'
import { sourceSchema } from '../../src/student/learning/activity-schema.ts'

class Replies extends LlmAdapter {
  requests: GenerateOptions[] = []
  beforeReply?: (options: GenerateOptions) => Promise<void>
  async listModels(provider: string) { return [{ provider, id: 'native-fixture', name: 'Native fixture' }] }
  async *stream(options: GenerateOptions): AsyncIterable<StreamChunk> {
    this.requests.push(options)
    await this.beforeReply?.(options)
    options.signal?.throwIfAborted()
    yield { type: 'block-start', index: 0, blockType: 'text' }
    yield { type: 'text-delta', index: 0, text: 'Original answer received.' }
    yield { type: 'block-end', index: 0, block: { type: 'text', text: 'Original answer received.' } }
    yield { type: 'finish', reason: { kind: 'stop' } }
  }
}
async function fixture() {
  const cwd = await mkdtemp(join(tmpdir(), 'student-native-capture-'))
  const ctx = new Context()
  const failures: unknown[] = []
  ctx.on('agent/error', ({ error }) => { failures.push(error) })
  onTestFinished(async () => { await ctx.fiber.dispose(); await rm(cwd, { recursive: true, force: true }) })
  await ctx.plugin(LocalFileSystem, { cwd })
  await mountAgentLoopTestDependencies(ctx, { workingDirectory: true })
  await ctx.plugin(SandboxPolicy, { mode: 'danger-full-access' })
  await ctx.plugin(SessionQuery)
  await ctx.plugin(SkillRegistry)
  await ctx.plugin(StudentRecords, { root: join(cwd, 'records') })
  ctx.provide('studentOpenmaic', { connection: { baseUrl: 'https://class.test' }, pollIntervalMs: 5000, maxWaitMs: 600000 })
  await ctx.plugin(JsonlPersistence, { root: join(cwd, 'history'), compression: 'zstd' })
  await ctx.plugin(AgentLoop, { agents: [] })
  const adapter = new Replies()
  ctx.llm.registerAdapter(['native-fixture'], adapter)
  const handle = await ctx.agents.create({ sessionId: SessionId('native-main'), agentOptions: { provider: 'native-fixture', model: 'native-fixture' }, meta: { cwd }, setup: async agentCtx => { await agentCtx.plugin(Student) } })
  const agent = handle.agent
  const answer = async (text = '24') => { agent.followup(createUserMessage({ source: { kind: 'user' }, content: [{ type: 'text', text }] })); await agent.whenIdle(); expect(failures).toEqual([]) }
  return { ctx, agent, handle, adapter, cwd, answer }
}

it('measures the added tool context against the same native first-turn request', async () => {
  const f = await fixture()
  await f.answer('Start learning.')
  const request = f.adapter.requests[0]!
  expect(request.tools?.filter(tool => ['study_course', 'study_activity', 'openmaic_generate'].includes(tool.name))).toMatchSnapshot()
  expect(request.messages.filter(message => message.role === 'system').flatMap(message => message.content)).toMatchSnapshot()
  const before = structuredClone(request.tools ?? []).filter(tool => !['study_course', 'study_activity'].includes(tool.name))
  const messages = request.messages.reduce((sum, message) => sum + estimateMessage(message), 0)
  const prior = messages + estimateToolsTokens({ tools: before } as never)
  const current = messages + estimateToolsTokens({ tools: request.tools } as never)
  process.stdout.write(JSON.stringify({ measurement: 'same native first-turn fixed-density estimate', before: prior, after: current, added: current - prior }) + '\n')
  expect(current - prior).toBeGreaterThan(0)
  expect(current - prior).toBeLessThan(1000)
})


it('exposes course generation and on-demand conversational tutoring in the learning session', async () => {
  const f = await fixture()
  await f.answer(prompts.knowledgeGenerationPrompt())
  const request = f.adapter.requests[0]!
  expect(request.tools?.map(tool => tool.name)).toEqual(expect.arrayContaining(['study_course', 'openmaic_generate', 'openmaic_render', 'openmaic_widget', 'openmaic_slide']))
  expect(request.tools?.map(tool => tool.name)).not.toEqual(expect.arrayContaining(['study_status', 'study_review']))
  expect(JSON.stringify(request.messages)).not.toMatch(/study_status|study_review|references\//u)
  const teaching = await f.ctx.skills.get('openmaic-teach', { scope: f.agent })
  expect(teaching).toBeDefined()
  expect(teaching?.content).toMatchSnapshot()
})

it('retains a pending delivery after a failed durability acknowledgement and never starts its message twice', async () => {
  const f = await fixture(), store = f.ctx.studentRecords.current(f.cwd), owner = store.courseOwner()
  const source = sourceSchema.parse({ title: 'Original question', subject: 'math', hash: 'a'.repeat(64), selection: { kind: 'mistake', mistakeId: 'original', revision: 1 }, text: '27 + 8 = ?', images: [], original: { answer: '34', reference: '35', note: 'Make ten', judgment: 'wrong', grading: 'parent' } })
  const activity = store.learning.start(owner, f.agent.session.id, 'start', {}, source, [])
  const flush = vi.spyOn(f.ctx.sessions, 'flush').mockResolvedValueOnce(false)
  try {
    await expect(deliverLearning(f.agent)).rejects.toThrow('回答已保留')
    expect(store.learning.deliveries(owner, f.agent.session.id)[0]?.state).toBe('pending')
    await f.agent.whenIdle()
    await deliverLearning(f.agent)
    await f.agent.whenIdle()
    expect(store.learning.deliveries(owner, f.agent.session.id)[0]?.state).toBe('delivered')
    const messages = f.agent.session.snapshotEvents().filter(e => e.type === 'user/message' && 'studentActivity' in e.data.source && e.data.source.studentActivity.id === activity.id)
    expect(messages).toHaveLength(1)
    expect(f.adapter.requests).toHaveLength(1)
  } finally { flush.mockRestore() }
})
