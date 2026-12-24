/** Deterministic review states derived only from actual authorized Chinese wordbook answers. */
import type { LearningEvidence, LearningStatus } from '../profile/schema.ts';
import type { ChineseWordEntry, ChineseWordSource } from './schema.ts';
/** Compute descriptive review status for each Chinese wordbook entry from all authorized answers. */
export declare function chineseWordReviewStates(entries: ChineseWordEntry[], evidence: LearningEvidence[], now: number): Record<string, LearningStatus>;
/** Pick up to eight entries from one current Chinese lesson, ordered by greatest review need. */
export declare function selectChineseDailyReviewBatch(entries: ChineseWordEntry[], states: Record<string, LearningStatus>, isCurrentSource: (source: ChineseWordSource) => boolean | string, max?: number): {
    bookId: string;
    lessonId: string;
    indexSha256: string;
    entryIds: string[];
} | undefined;
//# sourceMappingURL=review-state.d.ts.map