import type { ToolExecution } from '@deepseek-ai/dsh-tools';
/**
 * Wait for the selected course while retaining accepted jobs across cancellation.
 * @param raw - model-supplied course identity, requirements and generation options.
 * @param exec - authorized Study session and cancellation signal.
 * @returns the original classroom identity and playable URL.
 */
export declare function generateClassroom(raw: unknown, exec: ToolExecution): Promise<string>;
//# sourceMappingURL=client.d.ts.map