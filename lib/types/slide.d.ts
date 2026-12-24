/**
 * `openmaic_slide` tool: normalize a model-authored slide JSON into a full
 * PPTist Slide (1280×720) and persist it in meta for SlideCanvas rendering.
 * @module @openmaic/dsh-openmaic/slide
 */
import { type ToolDefinition } from '@deepseek-ai/dsh-tools';
export { OPENMAIC_SLIDE_TOOL_NAME, slideMetaFrom } from './slide-meta.js';
export type { SlideMeta } from './slide-meta.js';
/**
 * Build the `openmaic_slide` tool definition.
 * @returns the tool definition to register on `ctx.tools`.
 */
export declare function openmaicSlideTool(): ToolDefinition;
//# sourceMappingURL=slide.d.ts.map