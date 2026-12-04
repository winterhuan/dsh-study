/**
 * `openmaic_slide` tool: render one OpenMAIC slide inline. The model writes
 * the slide JSON per the bundled `openmaic-slide` skill (which follows the
 * @openmaic/generation slide-content contract, outputting `{background,
 * elements}`). The tool normalizes it into a full PPTist Slide — it owns the
 * canvas size and ratio (1280 × 720, i.e. viewportRatio 9/16) so the model
 * cannot get the geometry wrong — and the browser half renders it with
 * `@openmaic/renderer`'s SlideCanvas.
 *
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