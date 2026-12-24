/** Shared voice recording, upload, mask-mode and post-submit diff controls for listening and recitation practice. */
import type { ReactNode, RefObject } from 'react';
import type { TutoringAnswer } from '../tutoring/answer.ts';
import type { RecitationMaskMode } from '../tutoring/recitation.ts';
import type { Translate } from './locales.ts';
import { type CheckReading } from './reading-review.tsx';
type Recording = NonNullable<TutoringAnswer['recording']>;
/** Unsaved work confirmation banner displayed before switching sentences or playback modes. */
export declare function UnsavedSwitchNotice({ onConfirm, onStay, t }: {
    onConfirm(): void;
    onStay(): void;
    t: Translate;
}): import("react").JSX.Element;
/** Four-level recitation mask selector with optional trailing controls inside the same group. */
export declare function MaskModeGroup({ maskMode, onChange, children, t }: {
    maskMode: RecitationMaskMode;
    onChange(mode: RecitationMaskMode): void;
    children?: ReactNode;
    t: Translate;
}): import("react").JSX.Element;
/** Shared microphone record, audio file upload, replay/discard and local ReadingReview group. */
export declare function VoiceCapturePanel({ heading, recordingNow, recordingSeconds, asking, setAsking, alive, recordDisabled, locked, onToggleRecord, onBeforeUpload, onUploaded, onError, recording, previous, recordingVersion, audioRef, onDiscard, extraReplayControls, checkReading, canAutoCheck, reviewInput, autoCheck, onAutoCheckChange, onCheckingChange, onConfirmReview, reviewDisabled, t }: {
    heading: string;
    recordingNow: boolean;
    recordingSeconds: number;
    asking: boolean;
    setAsking(value: boolean): void;
    alive: RefObject<boolean>;
    recordDisabled: boolean;
    locked: boolean;
    onToggleRecord(): void;
    onBeforeUpload(): void;
    onUploaded(value: Recording): void;
    onError(message: string): void;
    recording: Recording | undefined;
    previous: Recording | undefined;
    recordingVersion: number;
    audioRef?: RefObject<HTMLAudioElement | null>;
    onDiscard(): void;
    extraReplayControls?: ReactNode;
    checkReading?: CheckReading | undefined;
    canAutoCheck: boolean;
    reviewInput?: TutoringAnswer | undefined;
    autoCheck: boolean;
    onAutoCheckChange(value: boolean): void;
    onCheckingChange(value: boolean): void;
    onConfirmReview(value: TutoringAnswer['readingReview']): void;
    reviewDisabled: boolean;
    t: Translate;
}): import("react").JSX.Element;
/** Post-submit reference-vs-answer diff comparison block shared by listening and recitation practice. */
export declare function PracticeCompareSection({ title, disclaimer, reference, answer, hasRecording, ignorePunctuation, onIgnorePunctuationChange, diffClassName, requireAnswerForDiff, t }: {
    title: string;
    disclaimer: string;
    reference: string;
    answer: string;
    hasRecording: boolean;
    ignorePunctuation: boolean;
    onIgnorePunctuationChange(value: boolean): void;
    diffClassName?: string;
    requireAnswerForDiff?: boolean;
    t: Translate;
}): import("react").JSX.Element;
export {};
//# sourceMappingURL=voice-capture-panel.d.ts.map