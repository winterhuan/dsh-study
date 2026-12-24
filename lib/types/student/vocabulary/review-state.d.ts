/** States describe actual vocabulary answers, never opened materials. */
import type { LearningEvidence, LearningStatus } from '../profile/schema.ts';
import type { VocabularyEntry, VocabularySource } from './schema.ts';
/** Compute descriptive review status for each English vocabulary entry from authorized answers. */
export declare function vocabularyReviewStates(entries: VocabularyEntry[], evidence: LearningEvidence[], now: number): Record<string, LearningStatus>;
/** Pick up to eight words from one current lesson, led by greatest need. */
export declare function selectDailyReviewBatch(entries: VocabularyEntry[], states: Record<string, LearningStatus>, isCurrentSource: (source: VocabularySource) => boolean | string, max?: number): {
    bookId: string;
    lessonId: string;
    indexSha256: string;
    entryIds: string[];
} | undefined;
//# sourceMappingURL=review-state.d.ts.map