/** Pure guidance state derivation for the learning companion; never fabricates scores or mastery. */
import type { CompanionCharacter, CompanionMood } from './avatar-renderer.ts';
import type { Translate } from '../locales.ts';
import type { ListeningResume } from '../listening-resume.ts';
import type { RecitationResume } from '../recitation-resume.ts';
import type { CompanionBusState } from './companion-bus.ts';
/** Prefer the active session over another position from the same workspace. */
export declare function nextResume(sessionId: string, audio?: ListeningResume, text?: RecitationResume): {
    kind: "listening";
    value: ListeningResume;
} | {
    kind: "recitation";
    value: RecitationResume;
} | undefined;
/** One-click workbench action suggested by the learning companion. */
export type CompanionActionKind = 'onboarding' | 'exam' | 'listening' | 'recitation' | 'practice' | 'course' | 'rewards' | 'library';
/** Signals consumed by {@link deriveCompanionGuide} to pick the next companion state. */
export interface CompanionGuideInput {
    exercise?: CompanionBusState['exercise'];
    character?: CompanionCharacter;
    playingMaterial?: boolean;
    working: boolean;
    listening: boolean;
    speaking: boolean;
    signalMood?: Extract<CompanionMood, 'encouraging' | 'celebrating'> | undefined;
    pendingRewards: number;
    showOnboarding: boolean;
    inProgressExamTitle?: string | undefined;
    resumeListeningSentence?: number | undefined;
    resumeRecitationSentence?: number | undefined;
    recommendedTopicTitle?: string | undefined;
    readyCourseTitle?: string | undefined;
}
/** Presentational companion mood, prompt copy, spoken text and optional primary action. */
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