import type { ToolExecution } from '@deepseek-ai/dsh-tools';
import type { StudyFiles } from './read.ts';
/**
 * Bind official-file reads and guarded textbook writes to the calling execution world.
 * @param exec - current registered agent and cancellation signal.
 * @returns filesystem adapter that preserves DSH containment and write policy.
 */
export declare function workspaceStudyFiles(exec: Pick<ToolExecution, 'agent' | 'signal'>): StudyFiles;
/** Use the protected database for active Student records when the Host is mounted.
 * @param exec - Calling Agent and cancellation signal.
 * @returns Validated Host writes and the active storage reader.
 */
export declare function applicationStudyFiles(exec: Pick<ToolExecution, 'agent' | 'signal'>): StudyFiles;
//# sourceMappingURL=application.d.ts.map