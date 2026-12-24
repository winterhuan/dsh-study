/**
 * `openmaic_slide` tool: normalize a model-authored slide JSON into a full
 * PPTist Slide (1280×720) and persist it in meta for SlideCanvas rendering.
 * @module @openmaic/dsh-openmaic/slide
 */
import { defineTool } from '@deepseek-ai/dsh-tools';
import { OPENMAIC_SLIDE_TOOL_NAME, slideMetaFrom } from './slide-meta.js';
import { toolPresentation } from "./tool-present.js";
export { OPENMAIC_SLIDE_TOOL_NAME, slideMetaFrom } from './slide-meta.js';
const CANVAS_WIDTH = 1280;
const CANVAS_RATIO = 0.5625;
const MAX_SLIDE_BYTES = 512 * 1024;
const DEFAULT_THEME = {
    backgroundColor: '#ffffff',
    themeColors: ['#5b9bd5', '#ed7d31', '#a5a5a5', '#ffc000', '#4472c4', '#70ad47'],
    fontColor: '#333333',
    fontName: 'Arial',
};
const DESCRIPTION = 'Render one OpenMAIC slide inline. Write the slide JSON as an object with ' +
    'an `elements` array (and optional `background`) per the openmaic-slide ' +
    'skill, then pass it in `slide` with a short `title`.';
function normalizeSlide(input) {
    const positive = (v, fallback) => typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : fallback;
    return {
        id: typeof input.id === 'string' && input.id !== '' ? input.id : crypto.randomUUID(),
        viewportSize: positive(input.viewportSize, CANVAS_WIDTH),
        viewportRatio: positive(input.viewportRatio, CANVAS_RATIO),
        theme: (input.theme && typeof input.theme === 'object') ? input.theme : DEFAULT_THEME,
        ...(input.background && typeof input.background === 'object' ? { background: input.background } : {}),
        elements: Array.isArray(input.elements) ? input.elements : [],
    };
}
/**
 * Build the `openmaic_slide` tool definition.
 * @returns the tool definition to register on `ctx.tools`.
 */
export function openmaicSlideTool() {
    return defineTool({
        name: OPENMAIC_SLIDE_TOOL_NAME,
        description: DESCRIPTION,
        parameters: {
            slide: { type: 'object', required: true, additionalProperties: true, description: 'The slide JSON: an object with an `elements` array (and optional `background`), per the openmaic-slide skill.' },
            title: { type: 'string', description: 'Concise slide title. Defaults to "OpenMAIC 幻灯片".' },
        },
        output: {
            schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    slide: { type: 'object', required: true, additionalProperties: true },
                    title: { type: 'string', required: true },
                },
            },
            render: (_args, value) => [{ type: 'text', text: `Rendered the slide "${value.title}" inline.` }],
            presentationMeta: (_args, value) => ({ kind: 'openmaic-slide', slide: value.slide, title: value.title }),
        },
        async execute(args) {
            const raw = args.slide;
            if (!Array.isArray(raw.elements) || raw.elements.length === 0)
                throw new Error('openmaic_slide: slide must have a non-empty `elements` array');
            const normalized = normalizeSlide(raw);
            if (Buffer.byteLength(JSON.stringify(normalized), 'utf8') > MAX_SLIDE_BYTES)
                throw new Error(`openmaic_slide: slide exceeds ${MAX_SLIDE_BYTES} bytes`);
            const title = typeof args.title === 'string' && args.title.trim() !== '' ? args.title.trim() : 'OpenMAIC 幻灯片';
            return { slide: normalized, title };
        },
        ...toolPresentation('OpenMAIC slide', 'OpenMAIC', slideMetaFrom),
    });
}
//# sourceMappingURL=slide.js.map