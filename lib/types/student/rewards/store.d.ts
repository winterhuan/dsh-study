/** The protected SQLite ledger commits each question once, including retries from another connection. */
import type { DatabaseSync } from 'node:sqlite';
import type { LearningEvidence } from '../profile/schema.ts';
import type { StudentSessionId } from '../types.ts';
import { type RewardCommand, type RewardReceipt, type RewardView } from './schema.ts';
/** SQLite-backed reward preferences, evidence receipts, and diorama placements. */
export declare class LearningRewardStore {
    private readonly db;
    constructor(db: DatabaseSync);
    private settings;
    private ledger;
    private hash;
    private eligible;
    view(owner: string, evidence: LearningEvidence[], allows: (id: StudentSessionId) => boolean, now: number, offset?: number): RewardView;
    /** Re-read settings and deduplication keys under one write lock; failure leaves both tables unchanged. */
    command(owner: string, command: RewardCommand, evidence: LearningEvidence[], allows: (id: StudentSessionId) => boolean, now: number): {
        receipt: RewardReceipt | null;
        added: boolean;
    };
}
//# sourceMappingURL=store.d.ts.map