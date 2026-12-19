/** HyperFrames-compatible animated micro-lesson & step-by-step slideshow tool (`study_explainer`). */
import { defineTool } from '@deepseek-ai/dsh-tools';
import { z } from 'zod';
import { STUDY_EXPLAINER_TOOL_NAME, explainerMetaFrom, validateExplainerDocument, } from "./explainer-meta.js";
export { EXPLAINER_ISLAND_TYPE, STUDY_EXPLAINER_TOOL_NAME, buildExplainerSteps, explainerMetaFrom, explainerMetaSchema, extractScenesFromHtml, extractSlideshowIsland, upsertSlideshowIsland, validateExplainerDocument, } from "./explainer-meta.js";
const MAX_EXPLAINER_BYTES = 512 * 1024;
const DESCRIPTION = 'Render a HyperFrames-compatible animated micro-lesson / step-by-step interactive slideshow inline. ' +
    'Load the study-explainer skill before the first call, write a self-contained 1280×720 HTML composition with ' +
    'data-composition-id/data-start/data-duration scenes, a seekable timeline (window.__hfSeek(t) or window.__timelines), ' +
    'and a <script type="application/hyperframes-slideshow+json"> island with progressive fragments, optional branching ' +
    'hotspots, and per-step narration. The client plays smooth animations between steps, reads narration aloud via ' +
    'Student TTS, supports timeline scrubbing and fullscreen cinema mode, and exports standalone HyperFrames HTML.';
/** Build the `study_explainer` tool definition.
 * @returns The tool definition to register on `ctx.tools`.
 */
export function studyExplainerTool() {
    return defineTool({
        name: STUDY_EXPLAINER_TOOL_NAME,
        description: DESCRIPTION,
        parameters: {
            title: {
                type: 'string',
                required: true,
                description: 'Concise explainer title (e.g. "平行四边形面积 · 剪拼推导").',
            },
            html: {
                type: 'string',
                required: true,
                description: 'Complete HyperFrames-compatible HTML document following the study-explainer skill contract.',
            },
            slidesJson: {
                type: 'string',
                description: 'Optional JSON string overriding or supplying the application/hyperframes-slideshow+json manifest.',
            },
        },
        output: {
            schema: {
                type: 'object',
                additionalProperties: false,
                properties: {
                    title: { type: 'string', required: true },
                    html: { type: 'string', required: true },
                    width: { type: 'integer', required: true },
                    height: { type: 'integer', required: true },
                    duration: { type: 'number', required: true },
                    scenes: { type: 'json', required: true },
                    manifest: { type: 'json', required: true },
                    sceneCount: { type: 'integer', required: true },
                    stepCount: { type: 'integer', required: true },
                    branchCount: { type: 'integer', required: true },
                },
            },
            render: (_args, value) => [{
                    type: 'text',
                    text: `Rendered animated explainer "${value.title}" (${value.sceneCount} scene(s), ${value.stepCount} step(s), ${value.branchCount} branch(es), ${value.duration.toFixed(1)}s) inline. Invite the learner to step through or play the narration and try any checkpoint question.`,
                }],
            presentationMeta: (_args, value) => ({
                kind: 'study-explainer',
                title: value.title,
                html: value.html,
                width: value.width,
                height: value.height,
                duration: value.duration,
                scenes: value.scenes,
                manifest: value.manifest,
            }),
        },
        isConcurrencySafe: () => true,
        async execute(args) {
            const title = typeof args.title === 'string' && args.title.trim() ? args.title.trim() : '动画微课';
            const html = typeof args.html === 'string' ? args.html.trim() : '';
            if (!html)
                throw new Error('study_explainer: html is required');
            if (Buffer.byteLength(html, 'utf8') > MAX_EXPLAINER_BYTES) {
                throw new Error(`study_explainer: html exceeds ${MAX_EXPLAINER_BYTES} bytes`);
            }
            let manifestOverride;
            if (typeof args.slidesJson === 'string' && args.slidesJson.trim()) {
                try {
                    manifestOverride = JSON.parse(args.slidesJson);
                }
                catch (err) {
                    throw new Error(`study_explainer: slidesJson is not valid JSON (${err instanceof Error ? err.message : String(err)})`);
                }
            }
            const validated = validateExplainerDocument(html, manifestOverride);
            if (Buffer.byteLength(validated.html, 'utf8') > MAX_EXPLAINER_BYTES) {
                throw new Error(`study_explainer: assembled html exceeds ${MAX_EXPLAINER_BYTES} bytes`);
            }
            const stepCount = validated.manifest.slides.reduce((sum, slide) => sum + (slide.fragments && slide.fragments.length > 0 ? slide.fragments.length : 1), 0);
            return {
                title,
                html: validated.html,
                width: validated.width,
                height: validated.height,
                duration: validated.duration,
                scenes: z.json().parse(JSON.parse(JSON.stringify(validated.scenes))),
                manifest: z.json().parse(JSON.parse(JSON.stringify(validated.manifest))),
                sceneCount: validated.manifest.slides.length,
                stepCount,
                branchCount: validated.manifest.slideSequences.length,
            };
        },
        presentCall: () => ({
            card: 'generic',
            title: '动画微课',
            kind: 'other',
        }),
        presentResult(_args, result) {
            if (result.isError)
                return undefined;
            const meta = explainerMetaFrom(result.meta);
            if (!meta)
                return undefined;
            return { card: 'generic', title: `动画微课 · ${meta.title}` };
        },
    });
}
//# sourceMappingURL=explainer.js.map