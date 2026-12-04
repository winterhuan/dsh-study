/**
 * The model-facing `openmaic_render` tool: take one inline-HTML teaching
 * fragment as a direct argument, validate it against the inline contract, and
 * project it into the persisted `tool/result` meta so the browser half renders
 * it as a sandboxed card and replay reproduces the same card byte for byte.
 *
 * Passing the markup as an argument (rather than a file path) keeps the node
 * half free of any filesystem dependency; the model-facing result stays a
 * one-line confirmation so the fragment (already in the model's own output)
 * is not re-echoed into context.
 *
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