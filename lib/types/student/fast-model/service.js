/** Live holder for optional Study fast-model routing; falls back cleanly to the session's main model. */
import { Service } from '@deepseek-ai/cordis';
import { resolveFastModelConfig } from "./config.js";
/** Holds live volatile fast-model settings passed from the root Student plugin. */
export class StudentFastModel extends Service {
    config;
    constructor(ctx, config) {
        super(ctx, 'studentFastModel');
        this.config = config;
    }
    /** Read the currently configured fast-model route, or undefined when unset or incomplete. */
    current() {
        return resolveFastModelConfig(this.config);
    }
}
/** Pick the configured fast model when available, otherwise fall back to the active session's main model.
 * @param ctx - Host context that may hold `studentFastModel`.
 * @param agent - Authorized main learning Agent supplying the fallback route.
 * @returns A complete `{ provider, model }` route, or undefined when neither is configured.
 */
export function resolveFastOrMainModel(ctx, agent) {
    const fast = ctx.get('studentFastModel')?.current();
    if (fast)
        return fast;
    const route = agent.model.current() ?? { provider: agent.options.provider ?? '', model: agent.options.model ?? '' };
    if (!route.provider || !route.model)
        return undefined;
    return { provider: route.provider, model: route.model };
}
//# sourceMappingURL=service.js.map