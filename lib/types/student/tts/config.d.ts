import z from '@deepseek-ai/schemastery';
import { z as zod } from 'zod';
/** TTS synthesis preferences; local/browser stays the default and external uploads require explicit mode. */
export declare const ttsConfig: z<Schemastery.ObjectS<NoInfer<{
    mode: z<"external" | "auto" | "browser" | "local", "external" | "auto" | "browser" | "local", "defined">;
    voice: z<string, string, "defined">;
    baseUrl: z<string, string, "defined">;
    apiKeyRef: z<string, string, "defined">;
    apiKey: z<string, string, "defined">;
    model: z<string, string, "defined">;
    rate: z<number, number, "defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    mode: z<"external" | "auto" | "browser" | "local", "external" | "auto" | "browser" | "local", "defined">;
    voice: z<string, string, "defined">;
    baseUrl: z<string, string, "defined">;
    apiKeyRef: z<string, string, "defined">;
    apiKey: z<string, string, "defined">;
    model: z<string, string, "defined">;
    rate: z<number, number, "defined">;
}>>, "plain">;
/** Host configuration for learning-companion text-to-speech synthesis. */
export interface TtsConfig {
    mode: 'auto' | 'browser' | 'local' | 'external';
    voice: string;
    baseUrl: string;
    apiKeyRef: string;
    apiKey: string;
    model: string;
    rate: number;
}
/** Validated wire request for synthesizing one short companion prompt. */
export declare const ttsRequestSchema: zod.ZodObject<{
    text: zod.ZodString;
    language: zod.ZodOptional<zod.ZodEnum<{
        auto: "auto";
        zh: "zh";
        en: "en";
    }>>;
    rate: zod.ZodOptional<zod.ZodNumber>;
    voice: zod.ZodOptional<zod.ZodString>;
}, zod.core.$strict>;
/** Request payload sent by the learning companion to obtain speech audio. */
export type TtsRequest = zod.infer<typeof ttsRequestSchema>;
/** Host TTS response: either synthesized audio bytes or explicit browser-TTS delegation. */
export type TtsReply = {
    mode: 'browser';
} | {
    mode: 'audio';
    mediaType: string;
    data: string;
    cached: boolean;
};
//# sourceMappingURL=config.d.ts.map