/**
 * `openmaic_render` tool: validate an inline-HTML teaching fragment and persist
 * it in `tool/result` meta for replay-stable sandboxed rendering.
 * @module @openmaic/dsh-openmaic/tool
 */
import { type ToolDefinition } from '@deepseek-ai/dsh-tools';
export { OPENMAIC_RENDER_TOOL_NAME } from './fragment.ts';
/** Size ceiling for one fragment; teaching cards should stay well under it. */
export declare const MAX_FRAGMENT_BYTES: number;
/**
 * Build the `openmaic_render` tool definition.
 * @returns the tool definition to register on `ctx.tools`.
 */
export declare function openmaicRenderTool(): ToolDefinition;
//# sourceMappingURL=tool.d.ts.map