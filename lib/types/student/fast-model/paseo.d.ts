import type { AvailableStudyModel, ResolvedFastModel } from './config.ts';
/** Reserved provider ID selecting one of Study's built-in Paseo multi-provider failover pools. */
export declare const PASEO_POOL_PROVIDER = "paseo-pool";
/** Prefix identifying a direct Paseo provider route (`paseo:<provider>`). */
export declare const PASEO_PROVIDER_PREFIX = "paseo:";
/** One concrete Paseo execution target `{ provider, model }`. */
export interface PaseoTarget {
    provider: string;
    model: string;
}
/** Clear cached Paseo catalog and runner workspace ID (for isolated unit tests). */
export declare function resetPaseoBridgeCachesForTest(): void;
/** True when a Study route should be executed through the local Paseo daemon instead of DSH's native LLM adapters. */
export declare function isPaseoRoute(route?: {
    provider?: string;
    model?: string;
} | null): boolean;
/** Heuristic capability check matching verified Paseo models (e.g. gpt-6.3-astra and gpt-6.2-sol do not read images while gpt-6.1-sol / gpt-6.1-terra / gemini / deepseek-v4.1-flash do). */
export declare function paseoModelSupportsImage(modelId: string): boolean;
/** Resolve the Paseo CLI executable path, checking `PASEO_BIN` and `~/.local/bin/paseo` for launchd environments. */
export declare function resolvePaseoBin(): string;
/** Parse optional provider ordering from `~/.claude/pstack-models.md` failover pools if present on this machine. */
export declare function readPstackPoolProviders(poolKey: 'codex-pool' | 'codebuddy-pool'): string[];
/** Fetch live available Paseo providers and models for Study Settings pickers; gracefully returns [] if Paseo is unavailable. */
export declare function listPaseoStudyModels(signal?: AbortSignal): Promise<AvailableStudyModel[]>;
/** Resolve a `paseo:<provider>` or `paseo-pool` route into an ordered list of concrete Paseo targets. */
export declare function resolvePaseoCandidates(route: ResolvedFastModel, signal?: AbortSignal): Promise<PaseoTarget[]>;
/** Extract the first complete JSON object or array from an assistant response (handling fenced blocks or prose wrappers). */
export declare function extractJsonPayload(raw: string): unknown;
/** Input for running a structured read-only analysis/OCR task through Paseo with automatic pool failover. */
export interface PaseoStructuredTaskOptions<T> {
    route: ResolvedFastModel;
    title: string;
    instructions: string;
    promptText: string;
    images?: Array<{
        name: string;
        bytes: Buffer;
    }> | undefined;
    runnerRoot?: string | undefined;
    timeoutMs: number;
    thinking?: 'low' | 'medium' | 'high' | undefined;
    signal: AbortSignal;
    onWarn?: ((message: string) => void) | undefined;
    parse(value: unknown): T;
}
/** Result returned by a completed Paseo structured task, including the actual provider/model that succeeded. */
export interface PaseoStructuredTaskResult<T> {
    value: T;
    rawText: string;
    actualRoute: ResolvedFastModel;
}
/**
 * Execute one read-only structured JSON task through Paseo CLI with automatic failover across pool candidates.
 * Cleans up temporary image files and the ephemeral Paseo agent in `finally`.
 */
export declare function runPaseoStructuredTask<T>(options: PaseoStructuredTaskOptions<T>): Promise<PaseoStructuredTaskResult<T>>;
//# sourceMappingURL=paseo.d.ts.map