import { type RecitationMaskMode, type RecitationSegment } from '../tutoring/recitation.ts';
import type { TtsReply, TtsRequest } from '../tts/config.ts';
import type { Translate } from './locales.ts';
import { type CheckReading } from './reading-review.tsx';
import type { SubmitTutoringAnswer } from './tutoring-answer.tsx';
/**
 * Practice confirmed Chinese or English passages without requiring uploaded audio.
 * Supports four deterministic mask levels, optional host TTS read-aloud, local speech self-review and dictation diffing.
 */
export declare function RecitationPractice({ sessionId, title, subject, segments, requestId, contentSha256, learnerGrade, resumeIndex, resumeCompleted, resumeMaskMode, onResume, submit, checkReading, synthesize, onRecordingChange, onSubmitted, t, }: {
    sessionId?: string;
    title?: string | undefined;
    subject?: 'chinese' | 'english' | undefined;
    segments: readonly RecitationSegment[];
    requestId: string;
    contentSha256: string;
    learnerGrade?: string | undefined;
    resumeIndex?: number | undefined;
    resumeCompleted?: string[] | undefined;
    resumeMaskMode?: RecitationMaskMode | undefined;
    onResume?(state: {
        index: number;
        maskMode: RecitationMaskMode;
        total: number;
        completed: string[];
        completedCount: number;
    }): void;
    submit: SubmitTutoringAnswer;
    checkReading?: CheckReading | undefined;
    synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    onRecordingChange?(active: boolean): void;
    onSubmitted?(): void;
    t: Translate;
}): import("react").JSX.Element | null;
//# sourceMappingURL=recitation-practice.d.ts.map