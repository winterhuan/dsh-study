/** Parent configuration reads expose presence only; values stay in the credential provider. */
import type { Context } from '@deepseek-ai/cordis';
import { TypertRemoteService } from '@deepseek-ai/dsh-typert-protocol';
import { z } from 'zod';
import type { StudentOpenmaicConfig } from './service.ts';
import type { VideoDoctorReport } from '../video/schema.ts';
import type { AvailableStudyModel } from '../fast-model/config.ts';
declare const fieldSchema: z.ZodEnum<{
    account: "account";
    password: "password";
    accessCode: "accessCode";
}>;
/** Credentials editable on Student's plugin page. */
export type OpenmaicCredentialField = z.infer<typeof fieldSchema>;
/** Presence and destination, with no secret preview. */
export type OpenmaicCredentialSettings = Record<OpenmaicCredentialField, {
    ref: string;
    configured: boolean;
    writable: boolean;
}>;
declare module '@deepseek-ai/cordis' {
    interface Context {
        studentOpenmaicSettings: StudentOpenmaicSettings;
    }
}
/** Profile-level settings share the same provider and references as course generation. */
export declare class StudentOpenmaicSettings extends TypertRemoteService {
    static inject: string[];
    private readonly refs;
    private readonly ffmpegPath;
    constructor(ctx: Context, config: StudentOpenmaicConfig & {
        ffmpegPath?: string;
    });
    /** Read configured state without returning saved values or masked fragments.
     * @param signal - Cancels the configuration read when its page closes.
     * @returns Presence and writability for the active Host references.
     */
    describe(signal: AbortSignal): Promise<OpenmaicCredentialSettings>;
    /** Store one explicit edit under its original configured reference.
     * @param field - Credential selected on the plugin page.
     * @param ref - Reference observed when editing; changes require reloading.
     * @param value - Literal input, including any password whitespace.
     */
    set(field: OpenmaicCredentialField, ref: string, value: string): Promise<void>;
    /** Probe host browser, FFmpeg, and optional HyperFrames CLI readiness for local MP4 export.
     * @param signal - Cancels the environment check.
     * @returns Structured dependency status report.
     */
    videoDoctor(signal: AbortSignal): Promise<VideoDoctorReport>;
    /** List configured DSH providers and models so the settings UI offers direct per-category model pickers.
     * @param signal - Cancels model listing when the settings page closes.
     * @returns Flat list of configured provider/model pairs with image-input capability hints.
     */
    listModels(signal: AbortSignal): Promise<AvailableStudyModel[]>;
}
export {};
//# sourceMappingURL=settings.d.ts.map