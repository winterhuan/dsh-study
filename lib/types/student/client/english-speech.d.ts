import type { StudentSessionId } from '../types.ts';
import type { TtsRequest, TtsReply } from '../tts/config.ts';
/** Cancellable TTS callback scoped to a student session. */
export type SpeakEnglish = (sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>;
/** Bilingual TTS callback alias shared by Chinese and English readers. */
export type SpeakText = SpeakEnglish;
type State = {
    playingKey: string | null;
    error?: string;
};
/** One cancellable Chinese/English voice with browser fallback and cross-control interruption. */
export declare function createEnglishSpeaker(options: {
    synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    onStateChange?(state: State): void;
}): {
    speak: (key: string, text: string, opts?: {
        slow?: boolean;
        language?: "zh" | "en" | "auto";
        waitForEnd?: boolean;
    }) => Promise<void>;
    stop: () => void;
    dispose: () => void;
};
/** Alias for creating a shared Chinese/English read-aloud speaker. */
export declare const createTextSpeaker: typeof createEnglishSpeaker;
/** React hook binding a cancellable Chinese/English speaker to component lifetime. */
export declare function useEnglishSpeaker(synthesize: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined): {
    playingKey: string | null;
    error?: string;
    speak: (key: string, text: string, opts?: {
        slow?: boolean;
        language?: "zh" | "en" | "auto";
        waitForEnd?: boolean;
    }) => Promise<void>;
    stop: () => void;
    dispose: () => void;
};
/** Alias for using the shared Chinese/English read-aloud hook. */
export declare const useTextSpeaker: typeof useEnglishSpeaker;
export {};
//# sourceMappingURL=english-speech.d.ts.map