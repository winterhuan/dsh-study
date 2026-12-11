import type { Volatile } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
import { z as zod } from 'zod';
/** TTS synthesis preferences; editable fields are volatile so Study settings saves take effect live. */
export declare const ttsConfig: z<Schemastery.ObjectS<NoInfer<{
    mode: z<"external" | "auto" | "browser" | "local", "external" | "auto" | "browser" | "local", "volatile-defined">;
    voice: z<string, string, "volatile-defined">;
    baseUrl: z<string, string, "volatile-defined">;
    apiKeyRef: z<string, string, "volatile-defined">;
    apiKey: z<string, string, "volatile-defined">;
    model: z<string, string, "volatile-defined">;
    rate: z<number, number, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    mode: z<"external" | "auto" | "browser" | "local", "external" | "auto" | "browser" | "local", "volatile-defined">;
    voice: z<string, string, "volatile-defined">;
    baseUrl: z<string, string, "volatile-defined">;
    apiKeyRef: z<string, string, "volatile-defined">;
    apiKey: z<string, string, "volatile-defined">;
    model: z<string, string, "volatile-defined">;
    rate: z<number, number, "volatile-defined">;
}>>, "plain">;
type MaybeVolatile<T> = T | Volatile<T>;
/** Host configuration for learning-companion text-to-speech synthesis (accepts live Volatile wrappers). */
export interface TtsConfig {
    mode?: MaybeVolatile<'auto' | 'browser' | 'local' | 'external'> | undefined;
    voice?: MaybeVolatile<string> | undefined;
    baseUrl?: MaybeVolatile<string> | undefined;
    apiKeyRef?: MaybeVolatile<string> | undefined;
    apiKey?: MaybeVolatile<string> | undefined;
    model?: MaybeVolatile<string> | undefined;
    rate?: MaybeVolatile<number> | undefined;
}
/** Plain snapshot resolved from live Volatile or static TtsConfig fields. */
export interface ResolvedTtsConfig {
    mode: 'auto' | 'browser' | 'local' | 'external';
    voice: string;
    baseUrl: string;
    apiKeyRef: string;
    apiKey: string;
    model: string;
    rate: number;
}
/** Read current values from either Cordis Volatile handles or plain test config objects.
 * @param raw - Live plugin config or plain override object.
 * @returns Normalized plain TTS settings snapshot.
 */
export declare function resolveTtsConfig(raw?: TtsConfig): ResolvedTtsConfig;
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
export {};
//# sourceMappingURL=config.d.ts.map