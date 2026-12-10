import type { LearningEvidence, LearningTopic } from '../profile/schema.ts';
import type { WeeklyReview as Review } from '../profile/review.ts';
import type { Translate } from './locales.ts';
/** Render bounded historical changes; missing evidence never becomes an achievement. */
export declare function WeeklyReview({ review, partial, available, open, practice, t }: {
    review: Review;
    partial: boolean;
    available: boolean;
    open(row: LearningEvidence): void;
    practice(topic: LearningTopic): void;
    t: Translate;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=weekly-review.d.ts.map