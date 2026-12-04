/**
 * `openmaic_widget` tool: render a complete OpenMAIC widget document the model
 * wrote (following the bundled `openmaic-widget` skill) as a sandboxed card.
 * The model streams the HTML in its own output, so there is no tool-side LLM
 * call and no timeout; the tool just post-processes (LaTeX to KaTeX) and
 * projects the document into persisted meta for the browser half to render.
 *
 * @module @openmaic/dsh-openmaic/widget
 */
import { type ToolDefinition } from '@deepseek-ai/dsh-tools';
export { OPENMAIC_WIDGET_TOOL_NAME, SUPPORTED_WIDGET_TYPES, extractStreamingWidget, widgetMetaFrom, } from './widget-meta.js';
export type { SupportedWidgetType, WidgetMeta } from './widget-meta.js';
/**
 * Build the `openmaic_widget` tool definition.
 * @returns the tool definition to register on `ctx.tools`.
 */
export declare function openmaicWidgetTool(): ToolDefinition;
//# sourceMappingURL=widget.d.ts.map