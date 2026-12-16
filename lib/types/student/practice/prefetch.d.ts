import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { Mistake } from '../mistakes/schema.ts';
import { type PrefetchedVariant } from './schema.ts';
type MistakePracticeSource = Pick<Mistake, 'id' | 'number' | 'stem' | 'reference' | 'errorTags' | 'note'>;
interface PrefetchInput {
    workspace: string;
    mistake: MistakePracticeSource;
    revision: number;
    subject: 'chinese' | 'math' | 'english' | 'other';
    learnerGrade?: string;
    timeoutMs: number;
}
/** Bounded per-host prefetch cache; variants are never persisted until a learner submits a real attempt. */
export declare class PracticeVariantPrefetcher {
    private readonly cache;
    private readonly inflight;
    /** Retrieve a cached variant or generate one in an isolated session (fast model preferred).
     * @param signal - Cancels this caller's wait; shared generation continues while another caller is waiting.
     */
    getOrGenerate(ctx: Context, agent: Agent, input: PrefetchInput, signal: AbortSignal): Promise<{
        variant: PrefetchedVariant | null;
        cached: boolean;
    }>;
    /** Return a cached variant only while its TTL and source/generated identity are valid.
     * @param workspace - Workspace that owns the mistake.
     * @param mistakeId - Current mistake identity.
     * @param revision - Current mistake revision.
     * @param variantId - Expected generated variant identity.
     * @returns The exact cached variant, or undefined when missing, expired, or mismatched.
     */
    cached(workspace: string, mistakeId: string, revision: number, variantId: string): PrefetchedVariant | undefined;
    private start;
    private generate;
    private waitFor;
    private remember;
    private prune;
    /** Clear cached variants and cancel all in-flight generation. */
    clear(): void;
    /** Abort all in-flight generation and wait for its cleanup to settle. */
    dispose(): Promise<void>;
}
export {};
//# sourceMappingURL=prefetch.d.ts.map