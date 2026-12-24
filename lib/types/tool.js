/**
 * `openmaic_render` tool: validate an inline-HTML teaching fragment and persist
 * it in `tool/result` meta for replay-stable sandboxed rendering.
 * @module @openmaic/dsh-openmaic/tool
 */
import { defineTool } from '@deepseek-ai/dsh-tools';
import { openmaicMetaFrom, validateFragment, OPENMAIC_RENDER_TOOL_NAME } from "./fragment.js";
import { toolPresentation } from "./tool-present.js";
export { OPENMAIC_RENDER_TOOL_NAME } from "./fragment.js";
/** Size ceiling for one fragment; teaching cards should stay well under it. */
export const MAX_FRAGMENT_BYTES = 256 * 1024;
const DESCRIPTION = 'Show the user an interactive OpenMAIC teaching card (a concept card, quiz, ' +
    'step-by-step walkthrough, or slide) rendered inline in the conversation. ' +
    'Pass the markup in `fragment`: literal inline HTML only, no document ' +
    'skeleton. Load the `openmaic-render` skill for the authoring contract first.';
/**
 * Build the `openmaic_render` tool definition.
 * @returns the tool definition to register on `ctx.tools`.
 */
export function openmaicRenderTool() {
    return defineTool({
        name: OPENMAIC_RENDER_TOOL_NAME,
        description: DESCRIPTION,
        parameters: {
            fragment: { type: 'string', required: true, description: 'The inline HTML fragment to render (markup, style, and script; no <!doctype>, <html>, <head>, or <body>).' },
            title: { type: 'string', description: 'Concise card title. Defaults to "OpenMAIC 课堂".' },
        },
        output: {
            schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    title: { type: 'string', required: true },
                    sizeBytes: { type: 'integer', required: true },
                    fragment: { type: 'string', required: true },
                },
            },
            render: (_args, value) => [{ type: 'text', text: `Rendered "${value.title}" inline (${value.sizeBytes} bytes). The user sees the interactive card in the conversation.` }],
            presentationMeta: (_args, value) => ({ kind: 'openmaic-render', fragment: value.fragment, title: value.title }),
        },
        async execute(args) {
            const sizeBytes = validateFragment(args.fragment, MAX_FRAGMENT_BYTES);
            const title = args.title?.trim() || 'OpenMAIC 课堂';
            return { title, sizeBytes, fragment: args.fragment };
        },
        ...toolPresentation('OpenMAIC', 'OpenMAIC', openmaicMetaFrom),
    });
}
//# sourceMappingURL=tool.js.map