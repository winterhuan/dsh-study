import type { Context } from '@deepseek-ai/cordis';
import { type Agent } from '@deepseek-ai/dsh-agent';
import type { AttachmentAdmissionPart } from '@deepseek-ai/dsh-attachment';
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
    timeoutMs: number;
    route?: {
        provider: string;
        model: string;
    } | undefined;
    parse(value: unknown): T;
}, signal: AbortSignal): Promise<T>;
//# sourceMappingURL=assist.d.ts.map