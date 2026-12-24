/** Unified companion speech playback: Host TTS + Web Audio RMS lip-sync with automatic browser SpeechSynthesis fallback. */
import type { TtsReply, TtsRequest } from '../../tts/config.ts';
/** Active speech engine reported to the companion UI for transparency. */
export type SpeechEngineKind = 'host' | 'browser';
/** Strip markdown, code blocks and URLs so the companion speaks natural guidance sentences.
 * @param raw - Raw reply or prompt text.
 * @returns Concise spoken text bounded for comfortable listening.
 */
export declare function cleanForCompanionSpeech(raw: string): string;
/** Detect Chinese vs English dominant script for automatic voice selection. */
export declare function detectCompanionLanguage(text: string): 'zh' | 'en';
/** Callbacks and optional host TTS synthesizer for {@link createCompanionSpeechPlayer}. */
export interface CompanionSpeechOptions {
    synthesize?: (request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>;
    onMouth(open: number): void;
    onPlaying(playing: boolean): void;
    onEngine?(engine: SpeechEngineKind): void;
    onError?(message: string): void;
}
/** Cancellable speech playback controller returned by {@link createCompanionSpeechPlayer}. */
export interface CompanionSpeechPlayer {
    play(text: string, rate: number): Promise<void>;
    stop(): void;
    dispose(): void;
}
/** Create a cancellable speech player with real-time RMS lip-sync for Host audio and boundary beats for browser TTS.
 * @param options - Host TTS callback and reactive UI listeners.
 * @returns Controller exposing play, stop and dispose.
 */
export declare function createCompanionSpeechPlayer(options: CompanionSpeechOptions): CompanionSpeechPlayer;
//# sourceMappingURL=speech-player.d.ts.map