import z from '@deepseek-ai/schemastery';
/** Local speech is the default; external uploads require an explicit mode. */
export declare const speechConfig: z<Schemastery.ObjectS<NoInfer<{
    mode: z<"external" | "local", "external" | "local", "defined">;
    providerId: z<string, string, "defined">;
    language: z<string, string, "defined">;
    ffmpegPath: z<string, string, "defined">;
    baseUrl: z<string, string, "defined">;
    apiKeyRef: z<string, string, "defined">;
    model: z<string, string, "defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    mode: z<"external" | "local", "external" | "local", "defined">;
    providerId: z<string, string, "defined">;
    language: z<string, string, "defined">;
    ffmpegPath: z<string, string, "defined">;
    baseUrl: z<string, string, "defined">;
    apiKeyRef: z<string, string, "defined">;
    model: z<string, string, "defined">;
}>>, "plain">;
/** Destination and decoding preferences for draft transcription. */
export interface SpeechConfig {
    mode: 'local' | 'external';
    providerId: string;
    language: string;
    ffmpegPath: string;
    baseUrl: string;
    apiKeyRef: string;
    model: string;
}
/** Use an explicit language first, then the textbook subject, then provider detection. */
export declare function speechLanguage(config: SpeechConfig, subject: string | undefined): string;
//# sourceMappingURL=speech-config.d.ts.map