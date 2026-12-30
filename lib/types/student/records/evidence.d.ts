/** Resolve the current question links independently of archived paper and notebook citations. */
import type { DatabaseSync } from 'node:sqlite';
import type { StudentSessionId } from '../types.ts';
import type { LearningEvidence } from '../profile/schema.ts';
/** Navigation contexts preserve the existing selection and reward IDs, never the grade or attribution. */
export declare function recordEvidence(db: DatabaseSync, owner: string, session: StudentSessionId, contexts: LearningEvidence[]): LearningEvidence[];
//# sourceMappingURL=evidence.d.ts.map