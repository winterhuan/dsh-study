/** Protected profile edits use optimistic revisions; assessments refer to native attempts. */
import type { DatabaseSync } from 'node:sqlite';
import { type PersonalProfile, type ProfileCommand, type LearningAssessment } from './schema.ts';
export declare class LearningProfileStore {
    private readonly db;
    constructor(db: DatabaseSync);
    read(owner: string): PersonalProfile;
    private write;
    command(owner: string, command: ProfileCommand): PersonalProfile;
    private touchCourse;
    opened(owner: string, id: string): void;
    synced(owner: string, id: string): void;
    assess(owner: string, sessionId: string, assessment: LearningAssessment): void;
    assessment(owner: string, sessionId: string, attemptId: string): LearningAssessment | undefined;
    assessmentsForSession(owner: string, sessionId: string): Map<string, LearningAssessment>;
}
//# sourceMappingURL=store.d.ts.map