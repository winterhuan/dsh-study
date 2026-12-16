import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Mistake } from '../mistakes/schema.ts';
import { type PrefetchedVariant } from './schema.ts';
/** Bounded per-host prefetch cache; variants are never persisted until a learner submits a real attempt. */
export declare class PracticeVariantPrefetcher {
    private readonly cache;
    private readonly inflight;
    /** Retrieve a cached variant or generate one in an isolated session (fast model preferred). */
    getOrGenerate(ctx: Context, agent: Agent, input: {
        workspace: string;
        mistake: Mistake;
        revision: number;
        subject: 'chinese' | 'math' | 'english' | 'other';
        learnerGrade?: string;
        timeoutMs: number;
    }, signal: AbortSignal): Promise<{
        variant: PrefetchedVariant | null;
        cached: boolean;
    }>;
    private remember;
    private prune;
    clear(): void;
}
//# sourceMappingURL=prefetch.d.ts.map