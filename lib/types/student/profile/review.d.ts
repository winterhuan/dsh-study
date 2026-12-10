/** Bounded practice context and weekly changes derived only from source-bound answers. */
import type { LearningEvidence, LearningTopic } from './schema.ts';
/** Return bounded historical data; the tutor must verify a difficulty with a fresh answer.
 * @param rows - Authorized evidence for the exact selected topic.
 * @param partial - Whether some source sessions could not be read.
 * @param now - Current host time.
 * @returns Instructions and at most three explicitly identified historical answers.
 */
export declare function practiceContext(rows: LearningEvidence[], partial: boolean, now: number): string;
/** A comparison retains the actual source answers rather than a generated assessment. */
export interface WeeklyChange {
    topic: LearningTopic;
    before: LearningEvidence;
    after: LearningEvidence;
}
/** Read-only rolling seven-day summary; counts never represent time spent or mastery. */
export interface WeeklyReview {
    from: number;
    to: number;
    count: number;
    improvements: WeeklyChange[];
    difficulties: WeeklyChange[];
    suggestion: {
        topic: LearningTopic;
        evidence: LearningEvidence;
    } | null;
}
/** Compare distinct questions within exact source revisions and concepts.
 * @param topics - Topics derived from the same authorized evidence.
 * @param evidence - All authorized records, before pagination.
 * @param now - End of the rolling seven-day window.
 * @returns Bounded changes and one actionable family practice suggestion.
 */
export declare function weeklyReview(topics: LearningTopic[], evidence: LearningEvidence[], now: number): WeeklyReview;
//# sourceMappingURL=review.d.ts.map