/**
 * `openmaic_widget` tool: post-processes a complete widget HTML document
 * (LaTeX to KaTeX) and persists it in meta for sandboxed rendering.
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