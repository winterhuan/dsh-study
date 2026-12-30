/** Shared SQLite operations for workbook, paper, independent and review questions. */
import type { DatabaseSync } from 'node:sqlite';
/** Decode the learner and term at the storage boundary. Earlier standalone stores had opaque owner IDs. */
export declare function ownerParts(owner: string): {
    learnerId: string;
    termId: string;
};
/** Initialize shared tables on the workspace transaction. */
export declare function ensureLearningCore(db: DatabaseSync): void;
export interface PointTarget {
    knowledgePointId: string;
    lessonId?: string | undefined;
    conceptId?: string | undefined;
}
/** Clear proposals when their source text changes or an explicit decision supersedes them. */
export declare function clearQuestionSuggestions(db: DatabaseSync, questionId: string): void;
/** Replace a single question's complete decision. A null review time means it has not been reviewed. */
export declare function replaceQuestionPoints(db: DatabaseSync, questionId: string, targets: readonly PointTarget[], reviewedAt: number | null): void;
//# sourceMappingURL=learning.d.ts.map