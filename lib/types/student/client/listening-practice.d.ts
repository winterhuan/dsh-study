import type { CheckReading } from './reading-review.tsx';
import type { TtsRequest, TtsReply } from '../tts/config.ts';
import type { AudioTranscript } from '../knowledge/transcript.ts';
import type { SubmitTutoringAnswer } from './tutoring-answer.tsx';
import type { Translate } from './locales.ts';
/** Listen to reviewed segments and submit actual text or audio to the owning conversation.
 * @param props - Original recording, reviewed timing, native message identity and admission.
 * @returns Sequential listening controls with explicit microphone use and upload fallback.
 */
export declare function ListeningPractice({ sessionId, synthesize, src, transcript, requestId, submit, t, storageKey, confirmReceipt, checkReading, resumeIndex, resumeCompleted, onResume, onRecordingChange, onSubmitted, title, openReview, addVocabularyWord }: {
    synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    sessionId?: string;
    title?: string | undefined;
    openReview?: (() => void) | undefined;
    addVocabularyWord?: ((term: string, sentence: string) => Promise<void>) | undefined;
    checkReading?: CheckReading;
    storageKey?: string;
    confirmReceipt?(id: string): Promise<boolean>;
    resumeIndex?: number | undefined;
    resumeCompleted?: string[] | undefined;
    onResume?(index: number, meta: {
        total: number;
        completedCount: number;
        completed: string[];
    }): void;
    onRecordingChange?(active: boolean): void;
    onSubmitted?(): void;
    src: string;
    transcript: AudioTranscript | null;
    requestId: string;
    submit: SubmitTutoringAnswer;
    t: Translate;
}): import("react").JSX.Element;
//# sourceMappingURL=listening-practice.d.ts.map