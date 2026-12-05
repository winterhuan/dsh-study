import type { Context } from '@deepseek-ai/cordis';
import type { AgentHandle, CreateAgentOptions } from '@deepseek-ai/dsh-agent';
/** Run source-limited workers outside learning workspaces and retain their native histories. */
export declare function createImportAgent(ctx: Context, workspace: string, options: Omit<CreateAgentOptions, 'meta'>): Promise<AgentHandle>;
/** Hide legacy import records without deleting them or resuming their temporary tools. */
export declare function registerTaskSessions(ctx: Context): void;
//# sourceMappingURL=task-sessions.d.ts.map