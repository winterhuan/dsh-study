import { type CheckReading } from './reading-review.tsx';
import type { AudioTranscript } from '../knowledge/transcript.ts';
import type { SubmitTutoringAnswer } from './tutoring-answer.tsx';
import type { Translate } from './locales.ts';
/** Listen to reviewed segments and submit actual text or audio to the owning conversation.
 * @param props - Original recording, reviewed timing, native message identity and admission.
 * @returns Sequential listening controls with explicit microphone use and upload fallback.
 */
export declare function ListeningPractice({ src, transcript, requestId, submit, t, storageKey, confirmReceipt, checkReading, resumeIndex, onResume, onRecordingChange, onSubmitted, title, openReview }: {
    title?: string | undefined;
    openReview?: (() => void) | undefined;
    checkReading?: CheckReading;
    storageKey?: string;
    confirmReceipt?(id: string): Promise<boolean>;
    resumeIndex?: number | undefined;
    onResume?(index: number): void;
    onRecordingChange?(active: boolean): void;
    onSubmitted?(): void;
    src: string;
    transcript: AudioTranscript | null;
    requestId: string;
    submit: SubmitTutoringAnswer;
    t: Translate;
}): import("react").JSX.Element;
//# sourceMappingURL=listening-practice.d.ts.map