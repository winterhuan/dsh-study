/** HyperFrames-compatible animated micro-lesson & step-by-step slideshow tool (`study_explainer`). */
import { type ToolDefinition } from '@deepseek-ai/dsh-tools';
export { EXPLAINER_ISLAND_TYPE, STUDY_EXPLAINER_TOOL_NAME, buildExplainerSteps, explainerMetaFrom, explainerMetaSchema, extractScenesFromHtml, extractSlideshowIsland, upsertSlideshowIsland, validateExplainerDocument, type ExplainerHotspot, type ExplainerManifest, type ExplainerMeta, type ExplainerScene, type ExplainerSlide, type ExplainerStep, } from './explainer-meta.ts';
/**
 * Build the `study_explainer` tool definition.
 * @returns The tool definition to register on `ctx.tools`.
 */
export declare function studyExplainerTool(): ToolDefinition;
//# sourceMappingURL=explainer.d.ts.map