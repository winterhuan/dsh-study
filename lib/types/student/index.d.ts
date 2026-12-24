export { StudentProfile } from './profile/service.ts';
import { type TtsConfig } from './tts/config.ts';
import { type FastModelConfig, type StudyModelsConfig } from './fast-model/config.ts';
import type { Context } from '@deepseek-ai/cordis';
import type { StudentTransportConfig } from './types.ts';
import type { StudentOpenmaicConfig } from './openmaic/service.ts';
import z from '@deepseek-ai/schemastery';
import { type TextbookConfig } from './textbooks/service.ts';
export * from './remote-service.ts';
export type * from './types.ts';
/** Independent student plugin identity. */
export declare const name = "student";
/** Host services mount independently from the optional browser client. */
export declare const inject: string[];
/** Validated Host refresh interval and serialized response cap. */
export interface StudentHostConfig extends StudentTransportConfig {
    openmaic: StudentOpenmaicConfig;
    textbooks: TextbookConfig;
    tts?: TtsConfig;
    fastModel?: FastModelConfig;
    models?: StudyModelsConfig;
}
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    refreshIntervalMs: z<number, number, "defined">;
    speech: z<Schemastery.ObjectS<NoInfer<{
        mode: z<"local" | "external", "local" | "external", "defined">;
        providerId: z<string, string, "defined">;
        language: z<string, string, "defined">;
        ffmpegPath: z<string, string, "defined">;
        baseUrl: z<string, string, "defined">;
        apiKeyRef: z<string, string, "defined">;
        model: z<string, string, "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        mode: z<"local" | "external", "local" | "external", "defined">;
        providerId: z<string, string, "defined">;
        language: z<string, string, "defined">;
        ffmpegPath: z<string, string, "defined">;
        baseUrl: z<string, string, "defined">;
        apiKeyRef: z<string, string, "defined">;
        model: z<string, string, "defined">;
    }>>, "defined">;
    tts: z<Schemastery.ObjectS<NoInfer<{
        mode: z<"auto" | "local" | "external" | "browser", "auto" | "local" | "external" | "browser", "volatile-defined">;
        voice: z<string, string, "volatile-defined">;
        baseUrl: z<string, string, "volatile-defined">;
        apiKeyRef: z<string, string, "volatile-defined">;
        apiKey: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
        rate: z<number, number, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        mode: z<"auto" | "local" | "external" | "browser", "auto" | "local" | "external" | "browser", "volatile-defined">;
        voice: z<string, string, "volatile-defined">;
        baseUrl: z<string, string, "volatile-defined">;
        apiKeyRef: z<string, string, "volatile-defined">;
        apiKey: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
        rate: z<number, number, "volatile-defined">;
    }>>, "defined">;
    fastModel: z<Schemastery.ObjectS<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, "defined">;
    models: z<Schemastery.ObjectS<NoInfer<{
        vision: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        exam: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        knowledge: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        fast: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        vision: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        exam: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        knowledge: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        fast: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
    }>>, "defined">;
    assistanceTimeoutMs: z<number, number, "defined">;
    maxWireBytes: z<number, number, "defined">;
    openmaic: z<StudentOpenmaicConfig, StudentOpenmaicConfig, "defined">;
    textbooks: z<Schemastery.ObjectS<NoInfer<{
        host: z<string, string, "defined">;
        port: z<number, number, "defined">;
        certFile: z<string, string, "defined">;
        keyFile: z<string, string, "defined">;
        parseTimeoutMs: z<number, number, "defined">;
        pollIntervalMs: z<number, number, "defined">;
        reviewBudgetUsd: z<number, number, "defined">;
        autoProcess: z<boolean, boolean, "defined">;
        jevBaseUrl: z<string, string, "volatile-defined">;
        jevApiKey: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        host: z<string, string, "defined">;
        port: z<number, number, "defined">;
        certFile: z<string, string, "defined">;
        keyFile: z<string, string, "defined">;
        parseTimeoutMs: z<number, number, "defined">;
        pollIntervalMs: z<number, number, "defined">;
        reviewBudgetUsd: z<number, number, "defined">;
        autoProcess: z<boolean, boolean, "defined">;
        jevBaseUrl: z<string, string, "volatile-defined">;
        jevApiKey: z<string, string, "volatile-defined">;
    }>>, "defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    refreshIntervalMs: z<number, number, "defined">;
    speech: z<Schemastery.ObjectS<NoInfer<{
        mode: z<"local" | "external", "local" | "external", "defined">;
        providerId: z<string, string, "defined">;
        language: z<string, string, "defined">;
        ffmpegPath: z<string, string, "defined">;
        baseUrl: z<string, string, "defined">;
        apiKeyRef: z<string, string, "defined">;
        model: z<string, string, "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        mode: z<"local" | "external", "local" | "external", "defined">;
        providerId: z<string, string, "defined">;
        language: z<string, string, "defined">;
        ffmpegPath: z<string, string, "defined">;
        baseUrl: z<string, string, "defined">;
        apiKeyRef: z<string, string, "defined">;
        model: z<string, string, "defined">;
    }>>, "defined">;
    tts: z<Schemastery.ObjectS<NoInfer<{
        mode: z<"auto" | "local" | "external" | "browser", "auto" | "local" | "external" | "browser", "volatile-defined">;
        voice: z<string, string, "volatile-defined">;
        baseUrl: z<string, string, "volatile-defined">;
        apiKeyRef: z<string, string, "volatile-defined">;
        apiKey: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
        rate: z<number, number, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        mode: z<"auto" | "local" | "external" | "browser", "auto" | "local" | "external" | "browser", "volatile-defined">;
        voice: z<string, string, "volatile-defined">;
        baseUrl: z<string, string, "volatile-defined">;
        apiKeyRef: z<string, string, "volatile-defined">;
        apiKey: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
        rate: z<number, number, "volatile-defined">;
    }>>, "defined">;
    fastModel: z<Schemastery.ObjectS<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        provider: z<string, string, "volatile-defined">;
        model: z<string, string, "volatile-defined">;
    }>>, "defined">;
    models: z<Schemastery.ObjectS<NoInfer<{
        vision: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        exam: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        knowledge: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        fast: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        vision: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        exam: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        knowledge: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
        fast: z<Schemastery.ObjectS<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, Schemastery.ObjectT<NoInfer<{
            provider: z<string, string, "volatile-defined">;
            model: z<string, string, "volatile-defined">;
        }>>, "defined">;
    }>>, "defined">;
    assistanceTimeoutMs: z<number, number, "defined">;
    maxWireBytes: z<number, number, "defined">;
    openmaic: z<StudentOpenmaicConfig, StudentOpenmaicConfig, "defined">;
    textbooks: z<Schemastery.ObjectS<NoInfer<{
        host: z<string, string, "defined">;
        port: z<number, number, "defined">;
        certFile: z<string, string, "defined">;
        keyFile: z<string, string, "defined">;
        parseTimeoutMs: z<number, number, "defined">;
        pollIntervalMs: z<number, number, "defined">;
        reviewBudgetUsd: z<number, number, "defined">;
        autoProcess: z<boolean, boolean, "defined">;
        jevBaseUrl: z<string, string, "volatile-defined">;
        jevApiKey: z<string, string, "volatile-defined">;
    }>>, Schemastery.ObjectT<NoInfer<{
        host: z<string, string, "defined">;
        port: z<number, number, "defined">;
        certFile: z<string, string, "defined">;
        keyFile: z<string, string, "defined">;
        parseTimeoutMs: z<number, number, "defined">;
        pollIntervalMs: z<number, number, "defined">;
        reviewBudgetUsd: z<number, number, "defined">;
        autoProcess: z<boolean, boolean, "defined">;
        jevBaseUrl: z<string, string, "volatile-defined">;
        jevApiKey: z<string, string, "volatile-defined">;
    }>>, "defined">;
}>>, "plain">;
/** Register Student reads, textbook management and course access for the Host lifetime. */
export declare function apply(context: Context, config: StudentHostConfig): Promise<void>;
//# sourceMappingURL=index.d.ts.map