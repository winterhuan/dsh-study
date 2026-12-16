import type { Volatile } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'

/** Optional hot-reloaded fast model preferences for low-latency lightweight learning tasks. */
export const fastModelConfig = z.object({
  provider: z.string().default('').description('快速互动模型 Provider（留空沿用当前主会话模型）').volatile(),
  model: z.string().default('').description('快速互动模型名称（留空沿用当前主会话模型）').volatile(),
})

type MaybeVolatile<T> = T | Volatile<T>

/** Host configuration for optional fast-model routing (accepts live Volatile wrappers). */
export interface FastModelConfig {
  provider?: MaybeVolatile<string> | undefined
  model?: MaybeVolatile<string> | undefined
}

/** Resolved provider/model pair; both fields must be non-empty to activate fast routing. */
export interface ResolvedFastModel {
  provider: string
  model: string
}

function readStringField(value: MaybeVolatile<string> | undefined): string {
  if (typeof value === 'string') return value.trim()
  if (value && typeof value === 'object' && 'get' in value && typeof value.get === 'function') {
    const current = value.get()
    return typeof current === 'string' ? current.trim() : ''
  }
  return ''
}

/** Resolve an active fast-model route from live Volatile or plain config; returns undefined when unset or incomplete.
 * @param raw - Live plugin config or plain test override.
 * @returns Complete `{ provider, model }` route or undefined to fall back to the session's main model.
 */
export function resolveFastModelConfig(raw?: FastModelConfig): ResolvedFastModel | undefined {
  const provider = readStringField(raw?.provider)
  const model = readStringField(raw?.model)
  if (!provider || !model) return undefined
  return { provider, model }
}
