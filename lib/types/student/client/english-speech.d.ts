import type { StudentSessionId } from '../types.ts';
import type { TtsRequest, TtsReply } from '../tts/config.ts';
export type SpeakEnglish = (sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>;
type State = {
    playingKey: string | null;
    error?: string;
};
/** One cancellable English voice with browser fallback. */
export declare function createEnglishSpeaker(options: {
    synthesize?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    onStateChange?(state: State): void;
}): {
    speak: (key: string, text: string, opts?: {
        slow?: boolean;
    }) => Promise<void>;
    stop: () => void;
    dispose: () => void;
};
export declare function useEnglishSpeaker(synthesize: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined): {
    playingKey: string | null;
    error?: string;
    speak: (key: string, text: string, opts?: {
        slow?: boolean;
    }) => Promise<void>;
    stop: () => void;
    dispose: () => void;
};
export {};
//# sourceMappingURL=english-speech.d.ts.map