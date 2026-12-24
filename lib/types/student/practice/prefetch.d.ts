import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Mistake } from '../mistakes/schema.ts';
import { type PrefetchedVariant } from './schema.ts';
interface PrefetchInput {
    workspace: string;
    mistake: Pick<Mistake, 'id' | 'number' | 'stem' | 'reference' | 'errorTags' | 'note'>;
    revision: number;
    subject: 'chinese' | 'math' | 'english' | 'other';
    learnerGrade?: string;
    timeoutMs: number;
}
/** Bounded per-host prefetch cache; variants are never persisted until a learner submits a real attempt. */
export declare class PracticeVariantPrefetcher {
    private readonly cache;
    private readonly inflight;
    /** Retrieve a cached variant or generate one in an isolated session (fast model preferred). */
    getOrGenerate(ctx: Context, agent: Agent, input: PrefetchInput, signal: AbortSignal): Promise<{
        variant: PrefetchedVariant | null;
        cached: boolean;
    }>;
    /** Return a cached variant only while its TTL and source/generated identity are valid. */
    cached(workspace: string, mistakeId: string, revision: number, variantId: string): PrefetchedVariant | undefined;
    private lookup;
    private start;
    private generate;
    /** Clear cached variants and cancel all in-flight generation. */
    clear(): void;
    /** Abort all in-flight generation and wait for its cleanup to settle. */
    dispose(): Promise<void>;
}
export {};
//# sourceMappingURL=prefetch.d.ts.map