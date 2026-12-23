import type { Volatile } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
/** Functional operation categories that can each bind an explicit DSH provider/model route. */
export declare const STUDY_MODEL_CATEGORIES: readonly ["vision", "exam", "knowledge", "fast"];
/** One operation category in Study's per-operation model routing table. */
export type StudyModelCategory = (typeof STUDY_MODEL_CATEGORIES)[number];
/** Single hot-reloaded provider/model pair; blank falls back to the active session main model. */
export declare const modelRouteSlotConfig: z<Schemastery.ObjectS<NoInfer<{
    provider: z<string, string, "volatile-defined">;
    model: z<string, string, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    provider: z<string, string, "volatile-defined">;
    model: z<string, string, "volatile-defined">;
}>>, "plain">;
/** Per-category model overrides for Study background and assistance tasks. */
export declare const studyModelsConfig: z<Schemastery.ObjectS<NoInfer<{
    vision: z<Schemastery.ObjectS<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, "defined">;
    exam: z<Schemastery.ObjectS<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, "defined">;
    knowledge: z<Schemastery.ObjectS<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, "defined">;
    fast: z<Schemastery.ObjectS<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, "defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    vision: z<Schemastery.ObjectS<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, "defined">;
    exam: z<Schemastery.ObjectS<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, "defined">;
    knowledge: z<Schemastery.ObjectS<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, "defined">;
    fast: z<Schemastery.ObjectS<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, "defined">;
}>>, "plain">;
/** Legacy optional hot-reloaded fast model preferences (kept for backwards compatibility with models.fast). */
export declare const fastModelConfig: z<Schemastery.ObjectS<NoInfer<{
    provider: z<string, string, "volatile-defined">;
    model: z<string, string, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    provider: z<string, string, "volatile-defined">;
    model: z<string, string, "volatile-defined">;
}>>, "plain">;
type MaybeVolatile<T> = T | Volatile<T>;
/** Host configuration for one optional provider/model override (accepts live Volatile wrappers). */
export interface FastModelConfig {
    provider?: MaybeVolatile<string> | undefined;
    model?: MaybeVolatile<string> | undefined;
}
/** Per-category model routing config owned by the root Student Host plugin. */
export interface StudyModelsConfig {
    vision?: FastModelConfig | undefined;
    exam?: FastModelConfig | undefined;
    knowledge?: FastModelConfig | undefined;
    fast?: FastModelConfig | undefined;
}
/** Resolved provider/model pair; both fields must be non-empty to activate explicit routing. */
export interface ResolvedFastModel {
    provider: string;
    model: string;
}
/** One configured DSH model entry returned to the Study settings picker. */
export interface AvailableStudyModel {
    provider: string;
    providerName: string;
    model: string;
    modelName: string;
    supportsImage: boolean;
}
/** Resolve an active route from live Volatile or plain config; returns undefined when unset or incomplete.
 * @param raw - Live plugin config or plain test override.
 * @returns Complete `{ provider, model }` route or undefined to fall back to the session's main model.
 */
export declare function resolveFastModelConfig(raw?: FastModelConfig): ResolvedFastModel | undefined;
/** Resolve the configured route for a specific operation category, falling back to legacy `fastModel` for `fast`.
 * @param models - Per-category Study models config.
 * @param category - Target operation category.
 * @param legacyFast - Legacy `fastModel` config for backwards compatibility.
 * @returns Complete `{ provider, model }` route or undefined to fall back to the active session model.
 */
export declare function resolveCategoryModelConfig(models: StudyModelsConfig | undefined, category: StudyModelCategory, legacyFast?: FastModelConfig): ResolvedFastModel | undefined;
export {};
//# sourceMappingURL=config.d.ts.map