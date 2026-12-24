/**
 * `openmaic_widget` tool: post-processes a complete widget HTML document
 * (LaTeX to KaTeX) and persists it in meta for sandboxed rendering.
 * @module @openmaic/dsh-openmaic/widget
 */
import { defineTool } from '@deepseek-ai/dsh-tools';
import { postProcessInteractiveHtml } from '@openmaic/generation';
import { OPENMAIC_WIDGET_TOOL_NAME, SUPPORTED_WIDGET_TYPES, widgetMetaFrom, } from './widget-meta.js';
import { toolPresentation } from "./tool-present.js";
export { OPENMAIC_WIDGET_TOOL_NAME, SUPPORTED_WIDGET_TYPES, extractStreamingWidget, widgetMetaFrom, } from './widget-meta.js';
const DESCRIPTION = 'Render a complete OpenMAIC widget HTML document inline. Write the full ' +
    'document (with <!doctype>/<html>/<head>/<body>, an embedded widget-config ' +
    'JSON, and the postMessage listener) by following the openmaic-widget ' +
    'skill, then pass it in `html` with the `widgetType` and a short `title`.';
const MAX_WIDGET_BYTES = 512 * 1024;
/**
 * Build the `openmaic_widget` tool definition.
 * @returns the tool definition to register on `ctx.tools`.
 */
export function openmaicWidgetTool() {
    return defineTool({
        name: OPENMAIC_WIDGET_TOOL_NAME,
        description: DESCRIPTION,
        parameters: {
            html: { type: 'string', required: true, description: 'The complete widget HTML document (simulation, game, or code), written per the openmaic-widget skill contract.' },
            widgetType: { type: 'string', enum: [...SUPPORTED_WIDGET_TYPES], description: 'Widget kind: simulation, game, or code. Defaults to simulation.' },
            title: { type: 'string', description: 'Concise widget title. Defaults to "OpenMAIC 课堂".' },
        },
        output: {
            schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    html: { type: 'string', required: true },
                    title: { type: 'string', required: true },
                    widgetType: { type: 'string', required: true, enum: [...SUPPORTED_WIDGET_TYPES] },
                },
            },
            render: (_args, value) => [{ type: 'text', text: `Rendered the ${value.widgetType} widget "${value.title}" inline.` }],
            presentationMeta: (_args, value) => ({ kind: 'openmaic-widget', html: value.html, title: value.title, widgetType: value.widgetType }),
        },
        async execute(args) {
            const html = typeof args.html === 'string' ? args.html.trim() : '';
            if (html === '')
                throw new Error('openmaic_widget: html is required');
            if (Buffer.byteLength(html, 'utf8') > MAX_WIDGET_BYTES)
                throw new Error(`openmaic_widget: html exceeds ${MAX_WIDGET_BYTES} bytes`);
            const title = typeof args.title === 'string' && args.title.trim() !== '' ? args.title.trim() : 'OpenMAIC 课堂';
            const widgetType = (args.widgetType ?? 'simulation');
            return { html: postProcessInteractiveHtml(html), title, widgetType };
        },
        ...toolPresentation('OpenMAIC widget', 'OpenMAIC', widgetMetaFrom),
    });
}
//# sourceMappingURL=widget.js.map