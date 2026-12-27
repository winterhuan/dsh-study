import type { Context } from '@deepseek-ai/cordis';
import { type Agent } from '@deepseek-ai/dsh-agent';
import type { AttachmentAdmissionPart } from '@deepseek-ai/dsh-attachment';
import { defineTool } from '@deepseek-ai/dsh-tools';
/** Specification for a structured model task executed by a restricted DSH agent. */
export interface StudyStructuredTaskOptions<T> {
    workspace: string;
    sessionId?: string | undefined;
    route: {
        provider: string;
        model: string;
    };
    title: string;
    sectionName?: string | undefined;
    instructions: string;
    prepareContent: () => Promise<AttachmentAdmissionPart[]> | AttachmentAdmissionPart[];
    admitAttachments?: boolean | undefined;
    timeoutMs?: number | undefined;
    idleTimeoutMs?: number | undefined;
    maxTokens?: number | undefined;
    requireImageModality?: (() => Error) | undefined;
    tool?: {
        name: string;
        description: string;
        jsonDescription?: string | undefined;
        maxJsonLength?: number | undefined;
        reply?: ((value: NoInfer<T>) => Record<string, string | number | boolean>) | undefined;
    } | undefined;
    customTool?: ((submit: (raw: unknown) => Promise<Record<string, string | number | boolean>>) => ReturnType<typeof defineTool>) | undefined;
    parse(value: unknown): T;
    recoverTextResult?: ((text: string) => unknown | undefined) | undefined;
    onAccepted?: ((value: NoInfer<T>) => Promise<void>) | undefined;
    onTurnError?: ((error: {
        message: string;
    }) => string | undefined) | undefined;
    missingResultError: (turnError?: string) => Error;
}
/** Run a restricted task and accept only a validated tool submission.
 * @param ctx - Host owning the worker and attachments.
 * @param options - Captured model, input and submission tool.
 * @param signal - Caller cancellation.
 * @returns The accepted submission after the worker finishes.
 */
export declare function runStudyStructuredTask<T>(ctx: Context, options: StudyStructuredTaskOptions<T>, signal: AbortSignal): Promise<T>;
/** Run one user-requested assistance task and validate its sole result.
 * @param ctx - Native model, attachment and task owners.
 * @param agent - Authorized main session supplying the model choice.
 * @param input - Task instructions, actual source attachments and result parser.
 * @param signal - Cancellation of preparation, inference and disposal.
 * @returns Validated output; never fabricates a result from absent model output.
 */
export declare function assist<T>(ctx: Context, agent: Agent, input: {
    title: string;
    instructions: string;
    content: AttachmentAdmissionPart[];
    timeoutMs?: number | undefined;
    idleTimeoutMs?: number | undefined;
    parse(value: unknown): T;
    recoverTextResult?: ((text: string) => unknown | undefined) | undefined;
}, signal: AbortSignal): Promise<T>;
//# sourceMappingURL=assist.d.ts.map