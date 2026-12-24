import { chmod, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  extractJsonPayload,
  isPaseoRoute,
  listPaseoStudyModels,
  PASEO_POOL_PROVIDER,
  paseoModelSupportsImage,
  resetPaseoBridgeCachesForTest,
  runPaseoStructuredTask,
} from '../../src/student/fast-model/paseo.ts'

const tempDirs: string[] = []
const originalPaseoBin = process.env.PASEO_BIN
const originalAgentId = process.env.PASEO_AGENT_ID
const originalWorkspaceId = process.env.PASEO_WORKSPACE_ID

afterEach(async () => {
  resetPaseoBridgeCachesForTest()
  if (originalPaseoBin === undefined) delete process.env.PASEO_BIN
  else process.env.PASEO_BIN = originalPaseoBin
  if (originalAgentId === undefined) delete process.env.PASEO_AGENT_ID
  else process.env.PASEO_AGENT_ID = originalAgentId
  if (originalWorkspaceId === undefined) delete process.env.PASEO_WORKSPACE_ID
  else process.env.PASEO_WORKSPACE_ID = originalWorkspaceId
  while (tempDirs.length) {
    const dir = tempDirs.pop()!
    await rm(dir, { recursive: true, force: true })
  }
})

describe('paseo bridge helpers', () => {
  it('detects paseo routes and image capabilities accurately', () => {
    expect(isPaseoRoute({ provider: 'deepseek', model: 'deepseek-chat' })).toBe(false)
    expect(isPaseoRoute({ provider: PASEO_POOL_PROVIDER, model: 'codex-vision' })).toBe(true)
    expect(isPaseoRoute({ provider: 'paseo:codex-dafeiyu', model: 'gpt-6-luna' })).toBe(true)
    expect(isPaseoRoute(undefined)).toBe(false)

    expect(paseoModelSupportsImage('gpt-6-luna')).toBe(true)
    expect(paseoModelSupportsImage('gpt-6.3-astra')).toBe(false)
    expect(paseoModelSupportsImage('deepseek-v4.1-flash')).toBe(true)
    expect(paseoModelSupportsImage('gemini-4-neon-cc-format')).toBe(true)
  })

  it('extracts JSON from raw, fenced, and prose-wrapped assistant outputs', () => {
    expect(extractJsonPayload('{"ok":true,"n":3}')).toEqual({ ok: true, n: 3 })
    expect(extractJsonPayload('Here is the result:\n```json\n{"questions":[{"stem":"1+1=2"}]}\n```')).toEqual({
      questions: [{ stem: '1+1=2' }],
    })
    expect(extractJsonPayload('Result: {"text":"braces } inside string \\"quoted\\"","items":[1,2]} done.')).toEqual({
      text: 'braces } inside string "quoted"',
      items: [1, 2],
    })
    expect(() => extractJsonPayload('no json here')).toThrow('Paseo 模型未返回有效 JSON')
  })

  it('lists failover pools, strips caller paseo env, fails over across pool providers, and cleans up temp images & agents', async () => {
    const workDir = await mkdtemp(join(tmpdir(), 'dsh-study-paseo-test-'))
    tempDirs.push(workDir)
    const runnerRoot = join(workDir, 'records')
    const logPath = join(workDir, 'calls.jsonl')
    const fakePaseo = join(workDir, 'fake-paseo.mjs')

    await writeFile(fakePaseo, `#!/usr/bin/env node
import { appendFileSync, existsSync } from 'node:fs'
const args = process.argv.slice(2)
const logPath = ${JSON.stringify(logPath)}
appendFileSync(logPath, JSON.stringify({
  args,
  hasAgentEnv: Boolean(process.env.PASEO_AGENT_ID),
  hasWorkspaceEnv: Boolean(process.env.PASEO_WORKSPACE_ID),
}) + '\\n')

if (args[0] === 'provider' && args[1] === 'ls') {
  console.log(JSON.stringify([
    { provider: 'codex-dafeiyu', available: true },
    { provider: 'codex-key-ruo', available: true },
    { provider: 'codebuddy-code', available: true },
  ]))
  process.exit(0)
}
if (args[0] === 'provider' && args[1] === 'models') {
  const provider = args[3]
  if (provider.startsWith('codex')) {
    console.log(JSON.stringify([
      { id: 'gpt-6-luna', model: 'gpt-6-luna' },
      { id: 'gpt-6.3-astra', model: 'gpt-6.3-astra' },
    ]))
  } else {
    console.log(JSON.stringify([{ id: 'deepseek-v4.1-flash', model: 'deepseek-v4.1-flash' }]))
  }
  process.exit(0)
}
if (args[0] === 'workspace' && args[1] === 'ls') {
  console.log(JSON.stringify([{ id: 'wks_fixed_runner', cwd: ${JSON.stringify(join(runnerRoot, 'paseo-runner'))} }]))
  process.exit(0)
}
if (args[0] === 'run') {
  const pIdx = args.indexOf('--provider')
  const provider = args[pIdx + 1]
  const imgIdx = args.indexOf('--image')
  if (imgIdx !== -1 && !existsSync(args[imgIdx + 1])) {
    console.error('missing image attachment')
    process.exit(1)
  }
  if (provider === 'codex-dafeiyu') {
    console.error('429 rate limit exceeded on codex-dafeiyu')
    process.exit(1)
  }
  console.log(JSON.stringify({ agentId: 'agt_success_01', status: 'completed' }))
  process.exit(0)
}
if (args[0] === 'logs') {
  console.log(JSON.stringify({
    items: [
      { type: 'assistant_message', text: '\`\`\`json\\n{"ok":true,"source":"fallback"}\\n\`\`\`' },
    ],
  }))
  process.exit(0)
}
if (args[0] === 'delete') {
  console.log(JSON.stringify({ deleted: true }))
  process.exit(0)
}
process.exit(1)
`, 'utf8')
    await chmod(fakePaseo, 0o755)

    process.env.PASEO_BIN = fakePaseo
    process.env.PASEO_AGENT_ID = 'agt_parent_should_be_stripped'
    process.env.PASEO_WORKSPACE_ID = 'wks_parent_should_be_stripped'

    const catalog = await listPaseoStudyModels()
    expect(catalog.some(m => m.provider === PASEO_POOL_PROVIDER && m.model === 'codex-vision' && m.supportsImage)).toBe(true)
    expect(catalog.some(m => m.provider === PASEO_POOL_PROVIDER && m.model === 'codex-reasoning' && !m.supportsImage)).toBe(true)
    expect(catalog.some(m => m.provider === PASEO_POOL_PROVIDER && m.model === 'codebuddy-flash' && m.supportsImage)).toBe(true)
    expect(catalog.some(m => m.provider === 'paseo:codex-dafeiyu' && m.model === 'gpt-6-luna' && m.supportsImage)).toBe(true)
    expect(catalog.some(m => m.provider === 'paseo:codex-dafeiyu' && m.model === 'gpt-6.3-astra' && !m.supportsImage)).toBe(true)

    const warn = vi.fn()
    const result = await runPaseoStructuredTask({
      route: { provider: PASEO_POOL_PROVIDER, model: 'codex-vision' },
      title: '测试错题识图',
      instructions: 'Extract JSON',
      promptText: '{"pages":1}',
      images: [{ name: 'page-1.jpg', bytes: Buffer.from('fake-jpeg-bytes') }],
      runnerRoot,
      timeoutMs: 30_000,
      signal: AbortSignal.timeout(30_000),
      onWarn: warn,
      parse: raw => raw as { ok: boolean; source: string },
    })

    expect(result.value).toEqual({ ok: true, source: 'fallback' })
    expect(result.actualRoute).toEqual({ provider: 'paseo:codex-key-ruo', model: 'gpt-6-luna' })
    expect(warn).toHaveBeenCalledTimes(1)

    const calls = (await readFile(logPath, 'utf8'))
      .trim()
      .split('\n')
      .map(line => JSON.parse(line) as { args: string[]; hasAgentEnv: boolean; hasWorkspaceEnv: boolean })

    // Every subprocess call must have stripped caller Paseo env bindings
    expect(calls.every(c => !c.hasAgentEnv && !c.hasWorkspaceEnv)).toBe(true)
    // Reused dedicated runner workspace
    const runCalls = calls.filter(c => c.args[0] === 'run')
    expect(runCalls.length).toBe(2)
    expect(runCalls[0]?.args).toContain('wks_fixed_runner')
    // Deleted ephemeral Paseo agent after logs read
    expect(calls.some(c => c.args[0] === 'delete' && c.args[1] === 'agt_success_01')).toBe(true)
    // Cleaned up temporary image job directory
    const remaining = await readdir(join(runnerRoot, 'paseo-runner'))
    expect(remaining).toEqual([])
  })
})
