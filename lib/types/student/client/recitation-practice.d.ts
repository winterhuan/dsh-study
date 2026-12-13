import { type RecitationSegment } from '../tutoring/recitation.ts';
import type { TtsReply, TtsRequest } from '../tts/config.ts';
import type { Translate } from './locales.ts';
import { type CheckReading } from './reading-review.tsx';
import type { SubmitTutoringAnswer } from './tutoring-answer.tsx';
/**
 * Practice confirmed Chinese passages or poems without requiring uploaded audio.
 * Supports three deterministic mask levels, optional host TTS read-aloud, local speech self-review and dictation diffing.
 */
export declare function RecitationPractice({ title, segments, requestId, contentSha256, learnerGrade, submit, checkReading, synthesize, onRecordingChange, onSubmitted, t, }: {
    title?: string | undefined;
    segments: readonly RecitationSegment[];
    requestId: string;
    contentSha256: string;
    learnerGrade?: string | undefined;
    submit: SubmitTutoringAnswer;
    checkReading?: CheckReading | undefined;
    synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    onRecordingChange?(active: boolean): void;
    onSubmitted?(): void;
    t: Translate;
}): import("react").JSX.Element | null;
//# sourceMappingURL=recitation-practice.d.ts.map