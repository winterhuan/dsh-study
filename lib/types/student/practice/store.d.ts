/** Persistent SQLite store for zero-wait local practice attempts feeding directly into LearningEvidence. */
import type { MistakeStore } from '../mistakes/store.ts';
import type { DatabaseSync } from 'node:sqlite';
import type { LearningEvidence, RecentLearningActivity } from '../profile/schema.ts';
import { type PersistedPracticeAttempt, type PracticeRecordInput, type VerifiedPracticeRecordInput } from './schema.ts';
/** Practice is one of the sources of the shared answer history. */
export declare class PracticeStore {
    private readonly db;
    private readonly mistakes;
    private readonly rows;
    constructor(db: DatabaseSync, mistakes: MistakeStore);
    /** Record one actual learner practice submission idempotently after deterministic verification.
     * @param owner - Serialized `{ learnerId, termId }` owner key.
     * @param sessionId - Authorized main learning session ID.
     * @param raw - Source-resolved input produced by the Host.
     * @param now - Current epoch milliseconds.
     * @returns Persisted attempt row and whether it matched an existing idempotent request.
     */
    record(owner: string, sessionId: string, raw: VerifiedPracticeRecordInput, now?: number): {
        attempt: PersistedPracticeAttempt;
        duplicated: boolean;
    };
    /** Return an exact retry before its source is re-read, which may have expired or changed. */
    retry(owner: string, sessionId: string, raw: PracticeRecordInput): {
        attempt: PersistedPracticeAttempt;
        duplicated: true;
    } | undefined;
    private requestHash;
    /** List all persisted attempts for one owner, newest first. */
    list(owner: string, limit?: number): PersistedPracticeAttempt[];
    /** Project persisted local practice attempts into unified LearningEvidence rows. */
    evidence(owner: string): LearningEvidence[];
    /** Project recent local practice sessions for cross-session workbench continuity. */
    recentActivities(owner: string): RecentLearningActivity[];
}
//# sourceMappingURL=store.d.ts.map