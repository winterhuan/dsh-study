/** Deterministic, zero-hallucination HyperFrames explainer builder for rolling seven-day family reviews. */
import { type ExplainerMeta } from '../../explainer-meta.ts';
import type { WeeklyReview } from '../profile/review.ts';
/** Build a validated HyperFrames-compatible weekly review movie strictly from verified WeeklyReview evidence.
 * Never fabricates study durations, scores, or mastery percentages.
 * @param review - Rolling seven-day review derived from source-bound attempts.
 * @param learnerName - Optional learner nickname from profile.
 * @returns Validated ExplainerMeta ready for inline playback, TTS narration, HTML export, or MP4 rendering.
 */
export declare function buildWeeklyReviewExplainer(review: WeeklyReview, learnerName?: string): ExplainerMeta;
//# sourceMappingURL=weekly-review-explainer.d.ts.map