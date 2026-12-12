/** Pluggable renderer contract for the learning companion avatar (SVG today, Rive/Live2D/VRM ready). */
import type { ReactNode } from 'react';
/** Selectable companion personas: cartoon tutor plus the three adventure characters. */
export type CompanionCharacter = 'teacher' | 'otter' | 'fox' | 'astronaut';
/** Real-time companion emotional and activity states derived from learning events. */
export type CompanionMood = 'idle' | 'listening' | 'thinking' | 'speaking' | 'encouraging' | 'celebrating';
/** Props shared by any companion avatar renderer implementation. */
export interface AvatarProps {
    character: CompanionCharacter;
    mood: CompanionMood;
    /** Normalized mouth openness in [0, 1], driven by live audio RMS or speech synthesis boundaries. */
    mouthOpen: number;
    /** Optional ref supplying high-frequency mouth openness directly to WebGL renderers without React re-renders. */
    mouthOpenRef?: {
        readonly current: number;
    };
    /** Notifies the stage when a 3D renderer mounts cleanly so it can skip React mouth re-renders. */
    onReady?: () => void;
    /** Notifies the stage when a 3D renderer falls back to 2D SVG so React mouth updates resume. */
    onFallback?: () => void;
    speaking: boolean;
    label: string;
}
/** Renderer function signature allowing future Rive/Live2D/VRM drop-in implementations. */
export type AvatarRenderer = (props: AvatarProps) => ReactNode;
//# sourceMappingURL=avatar-renderer.d.ts.map