/** Deterministic review states derived only from actual authorized math notebook answers. */
import type { LearningEvidence, LearningStatus } from '../profile/schema.ts';
import type { MathNotebookEntry, MathNotebookSource } from './schema.ts';
/** Compute descriptive review status for each math notebook entry from all authorized answers. */
export declare function mathNotebookReviewStates(entries: MathNotebookEntry[], evidence: LearningEvidence[], now: number): Record<string, LearningStatus>;
/** Pick up to eight entries from one current math lesson, ordered by greatest review need. */
export declare function selectMathDailyReviewBatch(entries: MathNotebookEntry[], states: Record<string, LearningStatus>, isCurrentSource: (source: MathNotebookSource) => boolean | string, max?: number): {
    bookId: string;
    lessonId: string;
    indexSha256: string;
    entryIds: string[];
} | undefined;
//# sourceMappingURL=review-state.d.ts.map