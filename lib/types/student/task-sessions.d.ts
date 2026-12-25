import type { Context } from '@deepseek-ai/cordis';
import type { Agent, AgentHandle, CreateAgentOptions } from '@deepseek-ai/dsh-agent';
/** Capture the learning session's model for a task and its stored record.
 * @param agent - Learning session that authorized the task.
 * @returns The provider and model accepted by the stored job schema, or undefined before selection.
 */
export declare function mainModel(agent: Agent): {
    provider: string;
    model: string;
} | undefined;
/** Run source-limited workers outside learning workspaces and retain their native histories. */
export declare function createImportAgent(ctx: Context, workspace: string, options: Omit<CreateAgentOptions, 'meta'>): Promise<AgentHandle>;
/** Hide legacy import records without deleting them or resuming their temporary tools. */
export declare function registerTaskSessions(ctx: Context): void;
//# sourceMappingURL=task-sessions.d.ts.map