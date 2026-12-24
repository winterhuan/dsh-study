/** Declarative multi-step practice pack tool (`study_practice_pack`) for zero-wait local stepping and progressive hints. */
import { type ToolDefinition } from '@deepseek-ai/dsh-tools';
export { PRACTICE_PACK_TOOL_NAME, practicePackMetaFrom, practicePackMetaSchema, type PracticePackItem, type PracticePackMeta } from './practice-pack-meta.ts';
/**
 * Build the `study_practice_pack` tool definition.
 * @returns The tool definition to register on `ctx.tools`.
 */
export declare function studyPracticePackTool(): ToolDefinition;
//# sourceMappingURL=practice-pack.d.ts.map