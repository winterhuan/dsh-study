import type { Volatile } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
/** Optional hot-reloaded fast model preferences for low-latency lightweight learning tasks. */
export declare const fastModelConfig: z<Schemastery.ObjectS<NoInfer<{
    provider: z<string, string, "volatile-defined">;
    model: z<string, string, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    provider: z<string, string, "volatile-defined">;
    model: z<string, string, "volatile-defined">;
}>>, "plain">;
type MaybeVolatile<T> = T | Volatile<T>;
/** Host configuration for optional fast-model routing (accepts live Volatile wrappers). */
export interface FastModelConfig {
    provider?: MaybeVolatile<string> | undefined;
    model?: MaybeVolatile<string> | undefined;
}
/** Resolved provider/model pair; both fields must be non-empty to activate fast routing. */
export interface ResolvedFastModel {
    provider: string;
    model: string;
}
/** Resolve an active fast-model route from live Volatile or plain config; returns undefined when unset or incomplete.
 * @param raw - Live plugin config or plain test override.
 * @returns Complete `{ provider, model }` route or undefined to fall back to the session's main model.
 */
export declare function resolveFastModelConfig(raw?: FastModelConfig): ResolvedFastModel | undefined;
export {};
//# sourceMappingURL=config.d.ts.map