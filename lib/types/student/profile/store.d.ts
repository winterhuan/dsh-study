/** Protected profile edits use optimistic revisions; assessments refer to native attempts. */
import type { DatabaseSync } from 'node:sqlite';
import { type PersonalProfile, type ProfileCommand, type LearningAssessment } from './schema.ts';
/** Relational learner profile, observations, course/lesson progress and native-attempt assessments. */
export declare class LearningProfileStore {
    private readonly db;
    constructor(db: DatabaseSync);
    /** Create new tables and migrate old owner/body rows in one idempotent step. */
    private ensure;
    private migrateProfiles;
    private migrateAssessments;
    private readTerm;
    read(owner: string): PersonalProfile;
    /** Whether this term has an explicitly saved learner profile. */
    hasProfile(owner: string): boolean;
    /** Increment the manual revision guard; automatic opens and result syncs never call this. */
    private bumpRevision;
    command(owner: string, raw: ProfileCommand): PersonalProfile;
    /** Opening records a monotonic sequence and starts an unset/cleared course without overriding completion. */
    opened(owner: string, id: string): void;
    /** Syncing result metadata never activates a cleared course, marks completion or changes the revision. */
    synced(owner: string, id: string): void;
    private assessmentFromRow;
    assess(owner: string, sessionId: string, raw: LearningAssessment): void;
    assessment(owner: string, sessionId: string, attemptId: string): LearningAssessment | undefined;
    assessmentsForSession(owner: string, sessionId: string): Map<string, LearningAssessment>;
}
//# sourceMappingURL=store.d.ts.map