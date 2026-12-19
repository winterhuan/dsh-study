/** Schemas and types for local explainer MP4 rendering and environment diagnostics. */
import { z } from 'zod';
/** Bounded request to render a HyperFrames-compatible explainer into a local MP4 video. */
export const renderExplainerMp4RequestSchema = z.object({
    title: z.string().trim().min(1).max(160),
    html: z.string().min(1).max(512 * 1024),
    fps: z.number().int().min(12).max(30).default(24),
    includeAudio: z.boolean().default(true),
    saveToWorkspace: z.boolean().default(true),
}).strict();
//# sourceMappingURL=schema.js.map