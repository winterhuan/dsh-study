/** Deterministic, zero-hallucination HyperFrames explainer builder for rolling seven-day family reviews. */
import { type ExplainerMeta } from '../../explainer-meta.ts';
import { type RewardTheme, type RewardView } from '../rewards/schema.ts';
import type { WeeklyReview } from '../profile/review.ts';
/** Real growth-diorama facts supplied by the rewards ledger for the weekly recap movie. */
export interface WeeklyDioramaHighlight {
    /** Currently selected reward theme. */
    theme: RewardTheme;
    /** Total growth marks accumulated in the rewards ledger. */
    count: number;
    /** Localized names of collectibles actually unlocked by the current mark count. */
    unlockedNames: readonly string[];
    /** Growth marks earned inside the rolling review window. */
    recentMarksInWindow: number;
    /** Optional validated PNG data URL captured from the live 3D diorama stage. */
    snapshotDataUrl?: string | undefined;
    /** Optional parent-child agreement title recorded by the learner. */
    agreementTitle?: string | undefined;
    /** Agreement progress from 0 to 5 when an agreement exists. */
    agreementProgress?: number | undefined;
    /** Whether the recorded agreement has been marked fulfilled. */
    agreementFulfilled?: boolean | undefined;
}
/** Shared reward copy key pairs `[nameKey, factKey]` for every diorama collectible id. */
export declare const REWARD_ITEM_COPY_KEYS: {
    readonly shell: readonly ["rwShell", "rwShellFact"];
    readonly otter: readonly ["rwOtter", "rwOtterFact"];
    readonly turtle: readonly ["rwTurtle", "rwTurtleFact"];
    readonly whale: readonly ["rwWhale", "rwWhaleFact"];
    readonly sprout: readonly ["rwSprout", "rwSproutFact"];
    readonly fox: readonly ["rwFox", "rwFoxFact"];
    readonly pond: readonly ["rwPond", "rwPondFact"];
    readonly newSprout: readonly ["rwNewSprout", "rwNewSproutFact"];
    readonly planet: readonly ["rwPlanet", "rwPlanetFact"];
    readonly rocket: readonly ["rwRocket", "rwRocketFact"];
    readonly saturn: readonly ["rwSaturn", "rwSaturnFact"];
    readonly probe: readonly ["rwProbe", "rwProbeFact"];
};
/**
 * Derive zero-fabrication diorama highlights strictly from the real rewards ledger and a locally saved snapshot.
 * @param rewards - Reward ledger view supplied by the learning profile.
 * @param range - Optional rolling review window used to count recently earned marks.
 * @returns Highlight facts, or null when the learner has not chosen a reward theme yet.
 */
export declare function buildWeeklyDioramaHighlight(rewards: RewardView, range?: {
    from?: number;
    to?: number;
}): WeeklyDioramaHighlight | null;
/** Build a validated HyperFrames-compatible weekly review movie strictly from verified WeeklyReview evidence.
 * Never fabricates study durations, scores, or mastery percentages.
 * @param review - Rolling seven-day review derived from source-bound attempts.
 * @param learnerName - Optional learner nickname from profile.
 * @param diorama - Optional real growth-diorama highlight inserted between overview and improvements.
 * @returns Validated ExplainerMeta ready for inline playback, TTS narration, HTML export, or MP4 rendering.
 */
export declare function buildWeeklyReviewExplainer(review: WeeklyReview, learnerName?: string, diorama?: WeeklyDioramaHighlight | null): ExplainerMeta;
//# sourceMappingURL=weekly-review-explainer.d.ts.map