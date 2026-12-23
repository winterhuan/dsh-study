/** Live holder for Study per-category model routing; falls back cleanly to the session's main model. */
import { Service, type Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { type FastModelConfig, type ResolvedFastModel, type StudyModelCategory, type StudyModelsConfig } from './config.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** Optional hot-reloaded per-category model routing owned by the Student Host plugin. */
        studentFastModel?: StudentFastModel;
    }
}
/** Combined Host input accepting either legacy `{ provider, model }` or `{ fastModel, models }`. */
export type StudentModelRoutingInput = FastModelConfig | {
    fastModel?: FastModelConfig | undefined;
    models?: StudyModelsConfig | undefined;
};
/** Holds live volatile model routing settings passed from the root Student plugin. */
export declare class StudentFastModel extends Service {
    readonly config: StudentModelRoutingInput;
    readonly legacyFast: FastModelConfig | undefined;
    readonly models: StudyModelsConfig | undefined;
    constructor(ctx: Context, config: StudentModelRoutingInput);
    /** Read the currently configured fast-model route, or undefined when unset or incomplete. */
    current(): ResolvedFastModel | undefined;
    /** Read the explicit route configured for a specific Study operation category. */
    forCategory(category: StudyModelCategory): ResolvedFastModel | undefined;
}
/** Resolve the route for a specific Study operation category, falling back to the active session's main model.
 * @param ctx - Host context that may hold `studentFastModel`.
 * @param agent - Authorized main learning Agent supplying the fallback route.
 * @param category - Functional operation category (`vision`, `exam`, `knowledge`, or `fast`).
 * @returns Complete `{ provider, model }` route, or undefined when neither category nor session has a model.
 */
export declare function resolveStudyModel(ctx: Context, agent: Agent, category: StudyModelCategory): ResolvedFastModel | undefined;
/** Pick the configured fast model when available, otherwise fall back to the active session's main model.
 * @param ctx - Host context that may hold `studentFastModel`.
 * @param agent - Authorized main learning Agent supplying the fallback route.
 * @returns A complete `{ provider, model }` route, or undefined when neither is configured.
 */
export declare function resolveFastOrMainModel(ctx: Context, agent: Agent): ResolvedFastModel | undefined;
//# sourceMappingURL=service.d.ts.map