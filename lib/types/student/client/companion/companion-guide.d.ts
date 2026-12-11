/** Pure guidance state derivation for the learning companion; never fabricates scores or mastery. */
import type { CompanionMood } from './avatar-renderer.ts';
import type { Translate } from '../locales.ts';
export type CompanionActionKind = 'onboarding' | 'rewards' | 'listening' | 'practice' | 'course' | 'library';
export interface CompanionGuideInput {
    working: boolean;
    listening: boolean;
    speaking: boolean;
    signalMood?: Extract<CompanionMood, 'encouraging' | 'celebrating'> | undefined;
    latestReplyText?: string | undefined;
    pendingRewards: number;
    showOnboarding: boolean;
    resumeListeningSentence?: number | undefined;
    recommendedTopicTitle?: string | undefined;
    readyCourseTitle?: string | undefined;
}
export interface CompanionGuide {
    mood: CompanionMood;
    message: string;
    spokenText: string;
    action?: {
        kind: CompanionActionKind;
        label: string;
    };
}
/** Derive the companion's current mood, short prompt bubble and optional one-click next action.
 * @param input - Current workbench, profile, reward and conversation signals.
 * @param t - Localized copy helper.
 * @returns Presentational guidance state without side effects.
 */
export declare function deriveCompanionGuide(input: CompanionGuideInput, t: Translate): CompanionGuide;
//# sourceMappingURL=companion-guide.d.ts.map