/** Live holder for optional Study fast-model routing; falls back cleanly to the session's main model. */
import { Service, type Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { resolveFastModelConfig, type FastModelConfig, type ResolvedFastModel } from './config.ts'

declare module '@deepseek-ai/cordis' {
  interface Context {
    /** Optional hot-reloaded fast-model configuration owned by the Student Host plugin. */
    studentFastModel?: StudentFastModel
  }
}

/** Holds live volatile fast-model settings passed from the root Student plugin. */
export class StudentFastModel extends Service {
  constructor(ctx: Context, readonly config: FastModelConfig) {
    super(ctx, 'studentFastModel')
  }

  /** Read the currently configured fast-model route, or undefined when unset or incomplete. */
  current(): ResolvedFastModel | undefined {
    return resolveFastModelConfig(this.config)
  }
}

/** Pick the configured fast model when available, otherwise fall back to the active session's main model.
 * @param ctx - Host context that may hold `studentFastModel`.
 * @param agent - Authorized main learning Agent supplying the fallback route.
 * @returns A complete `{ provider, model }` route, or undefined when neither is configured.
 */
export function resolveFastOrMainModel(ctx: Context, agent: Agent): ResolvedFastModel | undefined {
  const fast = ctx.get('studentFastModel')?.current()
  if (fast) return fast
  const route = agent.model.current() ?? { provider: agent.options.provider ?? '', model: agent.options.model ?? '' }
  if (!route.provider || !route.model) return undefined
  return { provider: route.provider, model: route.model }
}
