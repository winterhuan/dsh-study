import type { TtsReply, TtsRequest } from '../../tts/config.ts';
import type { RewardTheme } from '../../rewards/schema.ts';
import type { Translate } from '../locales.ts';
import type { AvatarRenderer } from './avatar-renderer.ts';
import { type CompanionActionKind } from './companion-guide.ts';
export interface CompanionStageProps {
    sessionId: string;
    visible: boolean;
    working: boolean;
    floating?: boolean | undefined;
    rewardTheme?: RewardTheme | null | undefined;
    pendingRewards: number;
    showOnboarding: boolean;
    inProgressExamTitle?: string | undefined;
    resumeListeningSentence?: number | undefined;
    resumeRecitationSentence?: number | undefined;
    recommendedTopicTitle?: string | undefined;
    readyCourseTitle?: string | undefined;
    synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    renderer?: AvatarRenderer | undefined;
    onAction(kind: CompanionActionKind): void;
    t: Translate;
}
/** Persistent, collapsible companion stage driving 3D/2D avatars, lip-sync, drag positioning and next-step actions.
 * @param props - Session signals, workbench context, optional host TTS callback and localized copy.
 * @returns Companion stage or compact collapsed bar.
 */
export declare function CompanionStage({ sessionId, visible, working, floating, rewardTheme, pendingRewards, showOnboarding, inProgressExamTitle, resumeListeningSentence, resumeRecitationSentence, recommendedTopicTitle, readyCourseTitle, synthesize, renderer, onAction, t, }: CompanionStageProps): import("react").JSX.Element;
//# sourceMappingURL=CompanionStage.d.ts.map