import type { Translate } from '../locales.ts';
import type { AvatarRenderer } from './avatar-renderer.ts';
import { type CompanionLiveContext } from './companion-bus.ts';
import { type CompanionActionKind } from './companion-guide.ts';
/** Props accepted by {@link CompanionStage}. */
export interface CompanionStageProps extends CompanionLiveContext {
    onInlineAction?: (kind: CompanionActionKind | undefined) => void;
    floating?: boolean;
    renderer?: AvatarRenderer | undefined;
    t: Translate;
}
/** Persistent, collapsible companion stage driving 3D/2D avatars, lip-sync, drag positioning and next-step actions.
 * @param props - Session signals, workbench context, optional host TTS callback and localized copy.
 * @returns Companion stage or compact collapsed bar.
 */
export declare function CompanionStage({ sessionId, visible, working, floating, rewardTheme, pendingRewards, showOnboarding, inProgressExamTitle, resumeListeningSentence, resumeRecitationSentence, recommendedTopicTitle, readyCourseTitle, synthesize, renderer, onAction, busy, targetKey, resumeTitle, onInlineAction, t, }: CompanionStageProps): import("react").JSX.Element | null;
//# sourceMappingURL=CompanionStage.d.ts.map