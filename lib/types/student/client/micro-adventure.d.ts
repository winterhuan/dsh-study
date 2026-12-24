/** Five-minute micro adventure banner with a lazy 3D vehicle stage and an accessible 2D fallback. */
import { type RefObject } from 'react';
import type { RewardTheme } from '../rewards/schema.ts';
import type { Translate } from './locales.ts';
import { type SceneStageHandle } from './scene3d/stage.ts';
/** Acquire and release a shared WebGL slot lease, disposing the mounted stage cleanly on eviction or unmount. */
export declare function useWebGLSlotLease(channel: 'companion' | 'aid', id: string, active: boolean, stageRef: RefObject<SceneStageHandle | undefined>, onEvict: () => void): void;
/** Props for the five-minute micro adventure banner embedded at the top of local practice. */
export interface MicroAdventureProps {
    /** Reward theme selecting the ocean submarine, forest bridge or space rocket story. */
    theme: RewardTheme;
    /** Number of local practice questions in this round, from 1 to 10. */
    totalSteps: number;
    /** Number of questions already answered or revealed in this round. */
    completedSteps: number;
    /** True when the whole practice round has finished. */
    finished: boolean;
    /** Current practice presentation mode. */
    mode: 'standard' | 'adventure';
    /** Notify the host when the learner switches between standard practice and micro adventure. */
    onModeChange(mode: 'standard' | 'adventure'): void;
    /** Open the growth diorama album from the gentle wrap-up bar. */
    onOpenRewards?: (() => void) | undefined;
    /** End the round and rest from the gentle wrap-up bar. */
    onRest?: (() => void) | undefined;
    /** Locale translator for all visible copy. */
    t: Translate;
}
/**
 * Render the mode switch and, in adventure mode, the gentle vehicle assembly stage.
 * The stage uses a lazily owned WebGL `aid` slot with a fixed-height container and falls back to SVG.
 * @param props - Theme, progress counts, mode preference callbacks, wrap-up actions and translator.
 * @returns The micro adventure banner, or null while a formal exam keeps the companion quiet.
 */
export declare function MicroAdventureBanner({ theme, totalSteps, completedSteps, finished, mode, onModeChange, onOpenRewards, onRest, t }: MicroAdventureProps): import("react").JSX.Element | null;
//# sourceMappingURL=micro-adventure.d.ts.map