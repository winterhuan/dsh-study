import type { DioramaPlacement, RewardTheme } from '../rewards/schema.ts';
import type { TtsReply, TtsRequest } from '../tts/config.ts';
import type { Translate } from './locales.ts';
import { type DioramaItemId } from './scene3d/diorama-models.ts';
import type { CompanionCharacter } from './companion/avatar-renderer.ts';
/** Props for the interactive growth diorama embedded in the reward album. */
export interface RewardDioramaProps {
    /** Active reward theme selecting the diorama base and collectible set. */
    theme: RewardTheme;
    /** Collectible ids unlocked by the learner's current step count. */
    unlockedIds: readonly DioramaItemId[];
    /** Whether a next-day remembered receipt lights the soft starlight. */
    hasRemember: boolean;
    /** Merged saved and default placements for unlocked collectibles. */
    placements: Record<string, DioramaPlacement>;
    /** Companion character standing at the center of the island. */
    companionCharacter: CompanionCharacter;
    /** Trigger a short celebration jump after earning a new growth mark. */
    celebrating?: boolean | undefined;
    /** Whether the rewards album is currently visible in the workbench. */
    visible: boolean;
    /** Whether the rewards ledger is writable for placement saves. */
    available: boolean;
    /** Whether a reward command is currently in flight. */
    busy: boolean;
    /** Current settings revision used for optimistic locking and conflict notices. */
    revision: number;
    /** Persist an edited placement map for the active theme. */
    onSavePlacements(placements: Record<string, DioramaPlacement>): Promise<void>;
    /** Optional host TTS callback for reading collectible facts aloud. */
    synthesizeSpeech?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    /** Localized names and fun facts for every collectible id. */
    itemMeta: Record<DioramaItemId, {
        name: string;
        fact: string;
    }>;
    /** Show inline collectible buttons outside edit mode; embedded album views can rely on their own grid. */
    showItemPicker?: boolean | undefined;
    /** Optional parent-child agreement shown as a memorial banner and compact status badge. */
    agreement?: {
        title: string;
        fulfilledAt: number | null;
    } | null | undefined;
    /** Accumulated parent-child agreement progress from 0 to 5. */
    agreementProgress?: number | undefined;
    /** Launch a subject shortcut when a landmark or quick button is activated. */
    onLaunchSubject?: ((subject: 'math' | 'chinese' | 'english') => void) | undefined;
    /** Open the parent-child agreement view from the banner or status badge. */
    onOpenAgreement?: (() => void) | undefined;
    /** Locale translator for all user-visible copy. */
    t: Translate;
}
/**
 * Render the reward diorama in WebGL when available, falling back to an accessible 2D picture book.
 * @param props - Theme, unlocked items, placements, companion character and localized copy.
 * @returns Interactive diorama stage with item facts, reading controls and placement editing.
 */
export declare function RewardDiorama({ theme, unlockedIds, hasRemember, placements, companionCharacter, celebrating, visible, available, busy, revision, onSavePlacements, synthesizeSpeech, itemMeta, showItemPicker, agreement, agreementProgress, onLaunchSubject, onOpenAgreement, t, }: RewardDioramaProps): import("react").JSX.Element;
//# sourceMappingURL=reward-diorama.d.ts.map