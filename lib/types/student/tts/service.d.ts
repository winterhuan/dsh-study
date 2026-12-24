import { Service, type Context } from '@deepseek-ai/cordis';
import { type TtsConfig, type TtsReply, type TtsRequest } from './config.ts';
declare module '@deepseek-ai/cordis' {
    interface Context {
        /** Live volatile TTS configuration holder owned by the Student Host plugin. */
        studentTts?: StudentTts;
    }
}
/** Holds the live volatile TTS config passed from the root Student plugin without re-validating Volatile wrappers. */
export declare class StudentTts extends Service {
    readonly config: TtsConfig;
    constructor(ctx: Context, config: TtsConfig);
}
/** Strip markdown, code blocks and URLs so spoken guidance stays concise and natural. */
export declare function normalizeSpeechText(raw: string): string;
/** Infer primary spoken language from character script when language is auto. */
export declare function detectSpeechLanguage(text: string): 'zh' | 'en';
/** Clear the in-memory TTS cache (used by tests and disposal). */
export declare function clearTtsCache(): void;
/** Synthesize companion guidance audio according to configured local/browser/external policy. */
export declare function synthesizeCompanionSpeech(options: {
    config?: TtsConfig;
    request: TtsRequest;
    signal: AbortSignal;
    ffmpegPath?: string;
    resolveApiKey?: (ref: string) => Promise<string>;
    platform?: NodeJS.Platform;
    fetcher?: typeof fetch;
}): Promise<TtsReply>;
//# sourceMappingURL=service.d.ts.map