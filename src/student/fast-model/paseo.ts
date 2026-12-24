/** Paseo CLI bridge for routing Study background operations to Paseo providers and failover pools. */
import { execFile } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { mkdir, rm, writeFile } from 'node:fs/promises'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import type { AvailableStudyModel, ResolvedFastModel } from './config.ts'

/** Reserved provider ID selecting one of Study's built-in Paseo multi-provider failover pools. */
export const PASEO_POOL_PROVIDER = 'paseo-pool'

/** Prefix identifying a direct Paseo provider route (`paseo:<provider>`). */
export const PASEO_PROVIDER_PREFIX = 'paseo:'

/** One concrete Paseo execution target `{ provider, model }`. */
export interface PaseoTarget {
  provider: string
  model: string
}

/** One built-in Paseo failover pool selectable directly in Study Settings. */
interface PaseoPoolSpec {
  id: 'gemini-vision' | 'codex-vision' | 'codex-reasoning' | 'codebuddy-flash'
  label: string
  defaultModel: string
  alternateModels?: readonly string[] | undefined
  supportsImage: boolean
  fallbackProviders: readonly string[]
  pstackPoolKey?: 'codex-pool' | 'codebuddy-pool' | undefined
}

const DEFAULT_GEMINI_PROVIDERS = [
  'claude',
  'anyrouter-claude',
] as const

const DEFAULT_CODEX_PROVIDERS = [
  'codex-dafeiyu',
  'codex-chatflows',
  'codex-xiaotu',
  'codex-key-ruo',
  'codex-qingxiang',
  'codex-qingxiang-2458320131',
  'codex-xingchi',
  'codex',
  'codex-666',
] as const

const DEFAULT_CODEBUDDY_PROVIDERS = [
  'codebuddy-code',
  'codebuddy-2',
  'codebuddy-3',
  'codebuddy-4',
  'codebuddycn-1',
  'codebuddycn-2',
  'raccoon',
] as const

const BUILTIN_POOLS: readonly PaseoPoolSpec[] = [
  {
    id: 'gemini-vision',
    label: 'Gemini 视觉容灾池 (gemini-4-neon-cc-format)',
    defaultModel: 'gemini-4-neon-cc-format',
    supportsImage: true,
    fallbackProviders: DEFAULT_GEMINI_PROVIDERS,
  },
  {
    id: 'codex-vision',
    label: 'Codex 视觉容灾池 (gpt-6.1-sol)',
    defaultModel: 'gpt-6.1-sol',
    supportsImage: true,
    fallbackProviders: DEFAULT_CODEX_PROVIDERS,
    pstackPoolKey: 'codex-pool',
  },
  {
    id: 'codex-reasoning',
    label: 'Codex 推理容灾池 (gpt-6.3-astra)',
    defaultModel: 'gpt-6.3-astra',
    supportsImage: false,
    fallbackProviders: DEFAULT_CODEX_PROVIDERS,
    pstackPoolKey: 'codex-pool',
  },
  {
    id: 'codebuddy-flash',
    label: 'Flash 容灾池 (DeepSeek-V4.1-Flash · CodeBuddy+Raccoon)',
    defaultModel: 'deepseek-v4.1-flash',
    alternateModels: ['sn-deepseek-v4-1-flash-1214'],
    supportsImage: true,
    fallbackProviders: DEFAULT_CODEBUDDY_PROVIDERS,
    pstackPoolKey: 'codebuddy-pool',
  },
]

const CATALOG_TTL_MS = 30_000
/** Short-term circuit breaker cooldown (10 minutes) for a failing Paseo provider/model target. */
export const PASEO_CIRCUIT_BREAKER_COOLDOWN_MS = 10 * 60_000

interface CircuitBreakerEntry {
  openUntil: number
  failures: number
  lastError: string
}

let cachedCatalog: { expiresAt: number; models: AvailableStudyModel[]; liveProviders: string[]; providerModels: Map<string, string[]> } | undefined
let cachedRunnerWorkspace: { dir: string; id: string } | undefined
const circuitBreaker = new Map<string, CircuitBreakerEntry>()

function targetKey(target: PaseoTarget): string {
  return `${target.provider}/${target.model}`
}

/** True when a Paseo provider/model target is currently in short-term circuit-breaker cooldown. */
export function isPaseoTargetCoolingDown(target: PaseoTarget, now = Date.now()): boolean {
  const entry = circuitBreaker.get(targetKey(target))
  if (!entry) return false
  if (entry.openUntil <= now) {
    circuitBreaker.delete(targetKey(target))
    return false
  }
  return true
}

/** Record a failed Paseo target attempt and open its short-term circuit breaker. */
export function recordPaseoTargetFailure(target: PaseoTarget, reason: string, now = Date.now(), cooldownMs = PASEO_CIRCUIT_BREAKER_COOLDOWN_MS): void {
  const key = targetKey(target)
  const prev = circuitBreaker.get(key)
  circuitBreaker.set(key, {
    openUntil: now + cooldownMs,
    failures: (prev?.failures ?? 0) + 1,
    lastError: reason,
  })
}

/** Close the short-term circuit breaker for a Paseo target after a successful execution. */
export function recordPaseoTargetSuccess(target: PaseoTarget): void {
  circuitBreaker.delete(targetKey(target))
}

/** Partition failover candidates into ready targets first and cooling targets last (earliest-expiring first for half-open recovery). */
export function orderPaseoCandidatesByHealth(candidates: readonly PaseoTarget[], now = Date.now()): { ready: PaseoTarget[]; cooling: PaseoTarget[] } {
  const ready: PaseoTarget[] = []
  const coolingWithUntil: Array<{ target: PaseoTarget; openUntil: number }> = []
  for (const target of candidates) {
    const entry = circuitBreaker.get(targetKey(target))
    if (entry && entry.openUntil > now) {
      coolingWithUntil.push({ target, openUntil: entry.openUntil })
    } else {
      if (entry) circuitBreaker.delete(targetKey(target))
      ready.push(target)
    }
  }
  coolingWithUntil.sort((a, b) => a.openUntil - b.openUntil)
  return { ready, cooling: coolingWithUntil.map(item => item.target) }
}

/** Clear cached Paseo catalog, runner workspace ID, and short-term circuit breaker state (for isolated unit tests). */
export function resetPaseoBridgeCachesForTest(): void {
  cachedCatalog = undefined
  cachedRunnerWorkspace = undefined
  circuitBreaker.clear()
}

/** True when a Study route should be executed through the local Paseo daemon instead of DSH's native LLM adapters. */
export function isPaseoRoute(route?: { provider?: string; model?: string } | null): boolean {
  const provider = route?.provider?.trim() ?? ''
  return provider === PASEO_POOL_PROVIDER || provider.startsWith(PASEO_PROVIDER_PREFIX)
}

/** Heuristic capability check matching verified Paseo models (e.g. gpt-6.3-astra and gpt-6.2-sol do not read images while gpt-6.1-sol / gpt-6.1-terra / gemini / deepseek-v4.1-flash do). */
export function paseoModelSupportsImage(modelId: string): boolean {
  const lower = modelId.toLowerCase()
  if (lower.includes('astra') || lower.includes('6.2-sol') || lower.includes('6.3-sol')) return false
  if (/(6\.1-sol|6-sol|5\.6-sol|luna|terra|gemini|claude|deepseek-v4[.-]1-flash|kimi|glm-5|grok|gpt-5\.4|gpt-5\.5)/u.test(lower)) return true
  return false
}

/** Resolve the Paseo CLI executable path, checking `PASEO_BIN` and `~/.local/bin/paseo` for launchd environments. */
export function resolvePaseoBin(): string {
  const envBin = process.env.PASEO_BIN?.trim()
  if (envBin) return envBin
  const localBin = join(homedir(), '.local', 'bin', 'paseo')
  if (existsSync(localBin)) return localBin
  return 'paseo'
}

/** Build a clean child environment stripped of caller Paseo agent/workspace bindings so Study never attaches to a coding session. */
function cleanPaseoEnv(): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env }
  delete env.PASEO_AGENT_ID
  delete env.PASEO_WORKSPACE_ID
  const localBinDir = join(homedir(), '.local', 'bin')
  if (env.PATH && !env.PATH.includes(localBinDir)) {
    env.PATH = `${localBinDir}:${env.PATH}`
  }
  return env
}

/** Run `paseo` via `execFile` (no shell) with AbortSignal and timeout handling. */
function execPaseo(args: readonly string[], timeoutMs: number, signal?: AbortSignal): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason instanceof Error ? signal.reason : new Error('Aborted'))
      return
    }
    const child = execFile(
      resolvePaseoBin(),
      [...args],
      { env: cleanPaseoEnv(), timeout: timeoutMs, maxBuffer: 20 * 1024 * 1024 },
      (error, stdout, stderr) => {
        signal?.removeEventListener('abort', onAbort)
        if (error) {
          const detail = stderr.trim() || stdout.trim() || error.message
          reject(new Error(detail))
          return
        }
        resolve({ stdout, stderr })
      },
    )
    const onAbort = () => {
      try { child.kill('SIGTERM') } catch { /* ignore */ }
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

/** Parse optional provider ordering from `~/.claude/pstack-models.md` failover pools if present on this machine. */
export function readPstackPoolProviders(poolKey: 'codex-pool' | 'codebuddy-pool'): string[] {
  const sheetPath = join(homedir(), '.claude', 'pstack-models.md')
  if (!existsSync(sheetPath)) return []
  try {
    const text = readFileSync(sheetPath, 'utf8')
    const line = text.split('\n').find(row => row.trim().startsWith(`- ${poolKey}:`))
    if (!line) return []
    return line
      .slice(line.indexOf(':') + 1)
      .split(',')
      .map(item => item.trim().split('/')[0]?.trim() ?? '')
      .filter(Boolean)
  } catch {
    return []
  }
}

function matchAdvertisedModel(advertised: readonly string[] | undefined, targetModel: string, alternateModels?: readonly string[]): string | undefined {
  if (!advertised?.length) return undefined
  const candidates = [targetModel, ...(alternateModels ?? [])]
  for (const target of candidates) {
    const found = advertised.find(id => id === target || id.endsWith(`/${target}`))
    if (found) return found
  }
  return undefined
}

/** Fetch live available Paseo providers and models for Study Settings pickers; gracefully returns [] if Paseo is unavailable. */
export async function listPaseoStudyModels(signal?: AbortSignal): Promise<AvailableStudyModel[]> {
  if (cachedCatalog && Date.now() < cachedCatalog.expiresAt) return cachedCatalog.models
  try {
    const { stdout } = await execPaseo(['provider', 'ls', '--json'], 5000, signal)
    const raw = JSON.parse(stdout) as Array<{ provider?: string; id?: string; available?: boolean; status?: string; enabled?: string | boolean }> | { providers?: Array<{ provider?: string; id?: string; available?: boolean; status?: string; enabled?: string | boolean }> }
    const rows = Array.isArray(raw) ? raw : (raw.providers ?? [])
    const liveProviders = rows
      .filter(row => row.available !== false && row.status !== 'unavailable' && row.enabled !== false && row.enabled !== 'Disabled')
      .map(row => (row.provider ?? row.id ?? '').trim())
      .filter(Boolean)
    if (!liveProviders.length) return []

    const providerModels = new Map<string, string[]>()
    const listed = await Promise.all(liveProviders.map(async providerId => {
      try {
        const res = await execPaseo(['provider', 'models', '--json', providerId], 5000, signal)
        const items = JSON.parse(res.stdout) as Array<{ id?: string; model?: string; name?: string }>
        if (!Array.isArray(items)) return [] as AvailableStudyModel[]
        const validIds: string[] = []
        const out: AvailableStudyModel[] = []
        for (const item of items) {
          if (typeof item.id !== 'string' || !item.id.trim()) continue
          const id = item.id.trim()
          validIds.push(id)
          const display = (item.model ?? item.name ?? id).trim()
          out.push({
            provider: `${PASEO_PROVIDER_PREFIX}${providerId}`,
            providerName: `Paseo · ${providerId}`,
            model: id,
            modelName: display,
            supportsImage: paseoModelSupportsImage(id),
          })
        }
        providerModels.set(providerId, validIds)
        return out
      } catch {
        return [] as AvailableStudyModel[]
      }
    }))

    const liveSet = new Set(liveProviders)
    const models: AvailableStudyModel[] = []

    // 1. Expose built-in failover pools first, counting only live providers that actually advertise the pool model
    for (const pool of BUILTIN_POOLS) {
      const configured = pool.pstackPoolKey ? readPstackPoolProviders(pool.pstackPoolKey) : []
      const ordered = [...new Set([...configured, ...pool.fallbackProviders])]
        .filter(p => liveSet.has(p) && Boolean(matchAdvertisedModel(providerModels.get(p), pool.defaultModel, pool.alternateModels)))
      if (ordered.length > 0) {
        models.push({
          provider: PASEO_POOL_PROVIDER,
          providerName: 'Paseo 容灾池',
          model: pool.id,
          modelName: `${pool.label} · ${ordered.length}站`,
          supportsImage: pool.supportsImage,
        })
      }
    }

    // 2. Expose individual Paseo providers & models
    for (const group of listed) models.push(...group)
    cachedCatalog = { expiresAt: Date.now() + CATALOG_TTL_MS, models, liveProviders, providerModels }
    return models
  } catch {
    return []
  }
}

/** Resolve a `paseo:<provider>` or `paseo-pool` route into an ordered list of concrete Paseo targets. */
export async function resolvePaseoCandidates(route: ResolvedFastModel, signal?: AbortSignal): Promise<PaseoTarget[]> {
  if (route.provider.startsWith(PASEO_PROVIDER_PREFIX)) {
    const provider = route.provider.slice(PASEO_PROVIDER_PREFIX.length).trim()
    if (!provider || !route.model.trim()) throw new Error('Paseo 模型配置不完整')
    return [{ provider, model: route.model.trim() }]
  }
  if (route.provider === PASEO_POOL_PROVIDER) {
    const pool = BUILTIN_POOLS.find(item => item.id === route.model)
    if (!pool) throw new Error(`未知的 Paseo 容灾池：${route.model}`)
    if (!cachedCatalog || Date.now() >= cachedCatalog.expiresAt) {
      await listPaseoStudyModels(signal)
    }
    const liveSet = new Set(cachedCatalog?.liveProviders ?? [])
    const providerModels = cachedCatalog?.providerModels
    const configured = pool.pstackPoolKey ? readPstackPoolProviders(pool.pstackPoolKey) : []
    const ordered = [...new Set([...configured, ...pool.fallbackProviders])]
    const targets: PaseoTarget[] = []
    for (const provider of ordered) {
      if (liveSet.size > 0 && !liveSet.has(provider)) continue
      const advertised = providerModels?.get(provider)
      if (advertised) {
        const matched = matchAdvertisedModel(advertised, pool.defaultModel, pool.alternateModels)
        if (!matched) continue
        targets.push({ provider, model: matched })
      } else {
        targets.push({ provider, model: pool.defaultModel })
      }
    }
    if (!targets.length) throw new Error(`Paseo 容灾池 ${pool.id} 当前无可用 Provider，请检查 Paseo 状态`)
    return targets
  }
  throw new Error(`不是有效的 Paseo 模型路由：${route.provider}/${route.model}`)
}

/** Extract the first complete JSON object or array from an assistant response (handling fenced blocks or prose wrappers). */
export function extractJsonPayload(raw: string): unknown {
  const trimmed = raw.trim()
  if (!trimmed) throw new Error('Paseo 模型返回内容为空')
  try { return JSON.parse(trimmed) } catch { /* fall through */ }

  const fenceMatch = /```(?:json)?\s*([\s\S]*?)```/iu.exec(trimmed)
  if (fenceMatch?.[1]) {
    try { return JSON.parse(fenceMatch[1].trim()) } catch { /* fall through */ }
  }

  const firstBrace = trimmed.indexOf('{')
  const firstBracket = trimmed.indexOf('[')
  const start = firstBrace === -1 ? firstBracket : firstBracket === -1 ? firstBrace : Math.min(firstBrace, firstBracket)
  if (start >= 0) {
    const openChar = trimmed[start]
    const closeChar = openChar === '{' ? '}' : ']'
    let depth = 0
    let inString = false
    let escaped = false
    for (let i = start; i < trimmed.length; i++) {
      const ch = trimmed[i]
      if (inString) {
        if (escaped) escaped = false
        else if (ch === '\\') escaped = true
        else if (ch === '"') inString = false
      } else {
        if (ch === '"') inString = true
        else if (ch === openChar) depth += 1
        else if (ch === closeChar) {
          depth -= 1
          if (depth === 0) {
            return JSON.parse(trimmed.slice(start, i + 1))
          }
        }
      }
    }
  }
  throw new Error('Paseo 模型未返回有效 JSON')
}

function readonlyModeFor(provider: string): string | undefined {
  if (provider === 'raccoon') return undefined
  if (provider.startsWith('codebuddy') || provider === 'claude' || provider === 'anyrouter-claude') return 'plan'
  return 'auto'
}

function thinkingFor(provider: string, preferred: 'low' | 'medium' | 'high'): string | undefined {
  if (provider === 'raccoon') return undefined
  if (provider.startsWith('codebuddycn-')) return 'high'
  return preferred
}

async function resolveRunnerWorkspaceId(runnerDir: string, signal?: AbortSignal): Promise<string | undefined> {
  if (cachedRunnerWorkspace && cachedRunnerWorkspace.dir === runnerDir) return cachedRunnerWorkspace.id
  try {
    const { stdout } = await execPaseo(['workspace', 'ls', '--json'], 5000, signal)
    const parsed = JSON.parse(stdout) as Array<{ id?: string; cwd?: string; path?: string }> | { workspaces?: Array<{ id?: string; cwd?: string; path?: string }> }
    const list = Array.isArray(parsed) ? parsed : (parsed.workspaces ?? [])
    const match = list.find(w => (w.cwd ?? w.path) === runnerDir && typeof w.id === 'string')
    if (match?.id) {
      cachedRunnerWorkspace = { dir: runnerDir, id: match.id }
      return match.id
    }
  } catch { /* fallback: paseo run creates it on first use */ }
  return undefined
}

/** Input for running a structured read-only analysis/OCR task through Paseo with automatic pool failover. */
export interface PaseoStructuredTaskOptions<T> {
  route: ResolvedFastModel
  title: string
  instructions: string
  promptText: string
  images?: Array<{ name: string; bytes: Buffer }> | undefined
  runnerRoot?: string | undefined
  timeoutMs: number
  thinking?: 'low' | 'medium' | 'high' | undefined
  signal: AbortSignal
  onWarn?: ((message: string) => void) | undefined
  parse(value: unknown): T
}

/** Result returned by a completed Paseo structured task, including the actual provider/model that succeeded. */
export interface PaseoStructuredTaskResult<T> {
  value: T
  rawText: string
  actualRoute: ResolvedFastModel
}

/**
 * Execute one read-only structured JSON task through Paseo CLI with automatic failover across pool candidates.
 * Cleans up temporary image files and the ephemeral Paseo agent in `finally`.
 */
export async function runPaseoStructuredTask<T>(options: PaseoStructuredTaskOptions<T>): Promise<PaseoStructuredTaskResult<T>> {
  const candidates = await resolvePaseoCandidates(options.route, options.signal)
  const runnerDir = options.runnerRoot ? join(options.runnerRoot, 'paseo-runner') : join(tmpdir(), 'dsh-study-paseo-runner')
  await mkdir(runnerDir, { recursive: true, mode: 0o700 })

  const jobDir = join(runnerDir, `job-${randomUUID()}`)
  const imagePaths: string[] = []
  if (options.images?.length) {
    await mkdir(jobDir, { recursive: true, mode: 0o700 })
    for (let i = 0; i < options.images.length; i++) {
      const img = options.images[i]!
      const ext = img.name.toLowerCase().endsWith('.png') ? 'png' : img.name.toLowerCase().endsWith('.webp') ? 'webp' : 'jpg'
      const filePath = join(jobDir, `img-${i + 1}.${ext}`)
      await writeFile(filePath, img.bytes, { mode: 0o600 })
      imagePaths.push(filePath)
    }
  }

  const fullPrompt = [
    options.instructions.trim(),
    '',
    'CRITICAL EXECUTION RULES:',
    '- This is analysis and structured extraction ONLY. Do NOT edit, create, or delete any files, and do NOT run shell/bash commands.',
    ...(imagePaths.length ? ['- Inspect the attached images visually directly (do NOT run tesseract or external OCR commands).'] : []),
    '- Reply ONLY with a single valid JSON object matching the exact schema requested above. No markdown prose outside JSON.',
    '',
    'INPUT DATA:',
    options.promptText,
  ].join('\n')

  const deadline = Date.now() + options.timeoutMs
  const workspaceId = await resolveRunnerWorkspaceId(runnerDir, options.signal)
  const errors: string[] = []

  // For multi-station pools, prioritize healthy targets and skip targets in short-term cooldown unless all ready targets fail
  const ordered = candidates.length > 1
    ? (() => {
        const { ready, cooling } = orderPaseoCandidatesByHealth(candidates)
        if (cooling.length > 0 && ready.length > 0) {
          options.onWarn?.(`Skipping ${cooling.length} cooling-down Paseo target(s): ${cooling.map(targetKey).join(', ')}`)
        }
        return [...ready, ...cooling]
      })()
    : candidates

  try {
    for (let idx = 0; idx < ordered.length; idx++) {
      const candidate = ordered[idx]!
      options.signal.throwIfAborted()
      const remainingMs = deadline - Date.now()
      if (idx > 0 && remainingMs < 5_000) break
      const hasMoreFallbacks = idx < ordered.length - 1
      const attemptTimeoutMs = hasMoreFallbacks && remainingMs > 45_000
        ? Math.min(remainingMs, Math.max(45_000, Math.floor(remainingMs * 0.6)))
        : Math.max(10_000, remainingMs)
      const waitSec = Math.max(15, Math.min(540, Math.floor(attemptTimeoutMs / 1000)))
      let agentId = ''
      try {
        const mode = readonlyModeFor(candidate.provider)
        const thinking = thinkingFor(candidate.provider, options.thinking ?? 'medium')
        const args = [
          'run',
          '--provider', candidate.provider,
          '--model', candidate.model,
          ...(mode ? ['--mode', mode] : []),
          ...(thinking ? ['--thinking', thinking] : []),
          '--title', `[study] ${options.title}`.slice(0, 120),
          '--cwd', runnerDir,
          ...(workspaceId ? ['--workspace', workspaceId] : []),
          ...imagePaths.flatMap(p => ['--image', p]),
          '--wait-timeout', `${waitSec}s`,
          '--json',
          fullPrompt,
        ]
        const runOut = await execPaseo(args, attemptTimeoutMs + 10_000, options.signal)
        // Parse agentId from the JSON payload (stdout may contain a leading "Created workspace..." line on first run)
        const runJson = extractJsonPayload(runOut.stdout) as { agentId?: string; id?: string; status?: string; error?: string }
        agentId = String(runJson.agentId ?? runJson.id ?? '')
        if (!workspaceId) {
          // Cache the newly created dedicated runner workspace for subsequent runs
          void resolveRunnerWorkspaceId(runnerDir).catch(() => undefined)
        }
        if (runJson.status && runJson.status !== 'completed' && runJson.status !== 'idle') {
          throw new Error(`Paseo 任务未完成（status=${runJson.status}${runJson.error ? `: ${runJson.error}` : ''}）`)
        }
        if (!agentId) throw new Error('Paseo 未返回 agentId')

        const logOut = await execPaseo(['logs', '--json', agentId], 15_000, options.signal)
        const logDoc = JSON.parse(logOut.stdout) as { items?: Array<{ type?: string; text?: string }> }
        const assistantMessages = (logDoc.items ?? [])
          .filter(item => item.type === 'assistant_message' && typeof item.text === 'string' && item.text.trim().length > 0)
          .map(item => item.text!)
        const finalText = assistantMessages.at(-1) ?? ''
        if (!finalText) throw new Error('Paseo 代理未返回文本结果')

        const extracted = extractJsonPayload(finalText)
        const value = options.parse(extracted)
        recordPaseoTargetSuccess(candidate)
        return {
          value,
          rawText: finalText,
          actualRoute: { provider: `${PASEO_PROVIDER_PREFIX}${candidate.provider}`, model: candidate.model },
        }
      } catch (error) {
        if (options.signal.aborted) throw error
        const rawMessage = error instanceof Error ? error.message : String(error)
        const message = /image input is not supported/iu.test(rawMessage)
          ? `模型 ${candidate.model} 不支持图片输入，请改用支持图片的视觉模型（如 Codex 视觉容灾池 gpt-6.1-sol 或 CodeBuddy 容灾池）`
          : rawMessage
        if (candidates.length > 1) {
          recordPaseoTargetFailure(candidate, message)
        }
        errors.push(`${candidate.provider}/${candidate.model}: ${message}`)
        options.onWarn?.(`Paseo route ${candidate.provider}/${candidate.model} failed (${message}); trying next fallback if available.`)
      } finally {
        if (agentId) {
          await execPaseo(['delete', agentId], 10_000).catch(() => undefined)
        }
      }
    }
    throw new Error(`Paseo 执行失败（已尝试 ${errors.length} 个通道）：${errors.at(-1) ?? '未知错误'}`)
  } finally {
    if (imagePaths.length) {
      await rm(jobDir, { recursive: true, force: true }).catch(() => undefined)
    }
  }
}
