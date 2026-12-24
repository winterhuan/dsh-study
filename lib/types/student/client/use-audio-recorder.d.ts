import type { TutoringAnswer } from '../tutoring/answer.ts';
/** Format elapsed seconds as `MM:SS` for recording timers. */
export declare function formatRecordingClock(seconds: number): string;
/** Manage MediaRecorder capture, byte/duration caps, elapsed clock, and teardown on unmount. */
export declare function useAudioRecorder(options: {
    resetKey?: string | undefined;
    isBlocked?: (() => boolean) | undefined;
    onBeforeStart?: (() => void) | undefined;
    onStarted?: (() => void) | undefined;
    onCaptured: (recording: NonNullable<TutoringAnswer['recording']>) => void;
    onError: (kind: 'mic' | 'file') => void;
    onRecordingChange?: ((active: boolean) => void) | undefined;
    lockWhileDecoding?: boolean | undefined;
}): {
    recordingNow: boolean;
    recordingSeconds: number;
    asking: boolean;
    setAsking: import("react").Dispatch<import("react").SetStateAction<boolean>>;
    alive: import("react").RefObject<boolean>;
    isActive: () => boolean;
    toggleRecord: () => Promise<void>;
};
//# sourceMappingURL=use-audio-recorder.d.ts.map