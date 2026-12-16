/** Live holder for optional Study fast-model routing; falls back cleanly to the session's main model. */
import { Service, type Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { type FastModelConfig, type ResolvedFastModel } from './config.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** Optional hot-reloaded fast-model configuration owned by the Student Host plugin. */
        studentFastModel?: StudentFastModel;
    }
}
/** Holds live volatile fast-model settings passed from the root Student plugin. */
export declare class StudentFastModel extends Service {
    readonly config: FastModelConfig;
    constructor(ctx: Context, config: FastModelConfig);
    /** Read the currently configured fast-model route, or undefined when unset or incomplete. */
    current(): ResolvedFastModel | undefined;
}
/** Pick the configured fast model when available, otherwise fall back to the active session's main model.
 * @param ctx - Host context that may hold `studentFastModel`.
 * @param agent - Authorized main learning Agent supplying the fallback route.
 * @returns A complete `{ provider, model }` route, or undefined when neither is configured.
 */
export declare function resolveFastOrMainModel(ctx: Context, agent: Agent): ResolvedFastModel | undefined;
//# sourceMappingURL=service.d.ts.map