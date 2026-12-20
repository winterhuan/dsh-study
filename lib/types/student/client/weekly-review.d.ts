import type { LearningEvidence, LearningTopic } from '../profile/schema.ts';
import type { WeeklyReview as Review } from '../profile/review.ts';
import type { TtsReply, TtsRequest } from '../tts/config.ts';
import type { RenderExplainerMp4Reply, RenderExplainerMp4Request } from '../video/schema.ts';
import type { RewardView } from '../rewards/schema.ts';
import type { Translate } from './locales.ts';
import { type WeeklyDioramaHighlight } from './weekly-review-explainer.ts';
/** Render bounded historical changes; missing evidence never becomes an achievement. */
export declare function WeeklyReview({ review, learnerName, partial, available, open, practice, synthesizeSpeech, exportMp4, rewards, diorama, t, }: {
    review: Review;
    learnerName?: string | undefined;
    partial: boolean;
    available: boolean;
    open(row: LearningEvidence): void;
    practice(topic: LearningTopic): void;
    synthesizeSpeech?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    exportMp4?: ((request: RenderExplainerMp4Request, signal: AbortSignal) => Promise<RenderExplainerMp4Reply>) | undefined;
    rewards?: RewardView | undefined;
    diorama?: WeeklyDioramaHighlight | null | undefined;
    t: Translate;
}): import("react").JSX.Element;
//# sourceMappingURL=weekly-review.d.ts.map