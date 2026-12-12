import type { Context } from '@deepseek-ai/cordis';
import type { LessonAudio } from './audio-schema.ts';
import type { SpeechConfig } from './speech-config.ts';
/** Decode only the admitted audio formats; cancellation joins the child before removing its private files. */
export declare function decodeSpeechAudio(ctx: Context, bytes: Buffer, audio: {
    mediaType: LessonAudio['mediaType'] | 'audio/webm' | 'audio/ogg';
    duration?: number;
}, executable: string, signal: AbortSignal, limitSeconds?: number): Promise<Buffer>;
/** Locate audible ranges using 20 ms RMS frames and 400 ms pauses; continuous ranges are capped at 30 seconds. */
export declare function speechRanges(pcm: Buffer): {
    start: number;
    end: number;
}[];
/** Encode a complete 16 kHz mono PCM WAV for the existing DSH provider. */
export declare function speechWave(pcm: Buffer): Buffer;
/** Pin an explicitly local provider before decoding. Model preparation remains owned by DSH's voice settings. */
export declare function localSpeech(ctx: Context, config: SpeechConfig): {
    arguments: {
        mode: string;
        providerId: import("@deepseek-ai/dsh-experimental-speech-to-text").SpeechProviderId;
        language: string;
        timing: string;
        maxSegmentSeconds: number;
    };
    run(bytes: Buffer, audio: Pick<LessonAudio, "mediaType" | "duration">, signal: AbortSignal, decodedPcm?: Buffer): Promise<{
        segments: {
            start: number;
            end: number;
            text: string;
        }[];
    }>;
};
//# sourceMappingURL=local-speech.d.ts.map