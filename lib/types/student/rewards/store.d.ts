/** The protected SQLite ledger commits each question once, including retries from another connection. */
import type { DatabaseSync } from 'node:sqlite';
import type { LearningEvidence } from '../profile/schema.ts';
import type { StudentSessionId } from '../types.ts';
import { type RewardCommand, type RewardReceipt, type RewardView } from './schema.ts';
/** SQLite-backed reward preferences, evidence receipts, and diorama placements. */
export declare class LearningRewardStore {
    private readonly db;
    constructor(db: DatabaseSync);
    /** Create relational tables and migrate legacy owner/body rows in one idempotent step. */
    private ensure;
    private migrateSettings;
    private migrateReceipts;
    private readSettings;
    private writeSettings;
    /** Only currently unlocked placements are shown; locked legacy placements stay stored but hidden. */
    private visibleSettings;
    private ledger;
    private hash;
    private eligible;
    view(owner: string, evidence: LearningEvidence[], allows: (id: StudentSessionId) => boolean, now: number, offset?: number): RewardView;
    /** Re-read settings and deduplication keys under one write lock; failure leaves all tables unchanged. */
    command(owner: string, raw: RewardCommand, evidence: LearningEvidence[], allows: (id: StudentSessionId) => boolean, now: number): {
        receipt: RewardReceipt | null;
        added: boolean;
    };
}
//# sourceMappingURL=store.d.ts.map