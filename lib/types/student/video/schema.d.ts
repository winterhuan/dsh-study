/** Schemas and types for local explainer MP4 rendering and environment diagnostics. */
import { z } from 'zod';
/** Diagnostic status of one local host dependency (browser, FFmpeg, optional HyperFrames CLI). */
export interface VideoDependencyStatus {
    available: boolean;
    path?: string;
    detail?: string;
}
/** Host capability report for animated explainers and local MP4 video export. */
export interface VideoDoctorReport {
    browser: VideoDependencyStatus;
    ffmpeg: VideoDependencyStatus;
    hyperframesCli: VideoDependencyStatus;
    mp4Ready: boolean;
}
/** Bounded request to render a HyperFrames-compatible explainer into a local MP4 video. */
export declare const renderExplainerMp4RequestSchema: z.ZodObject<{
    title: z.ZodString;
    html: z.ZodString;
    fps: z.ZodDefault<z.ZodNumber>;
    includeAudio: z.ZodDefault<z.ZodBoolean>;
    saveToWorkspace: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strict>;
/** Validated request payload for local explainer MP4 rendering. */
export type RenderExplainerMp4Request = z.infer<typeof renderExplainerMp4RequestSchema>;
/** Rendered MP4 video metadata and optional inline base64 payload for browser playback/download. */
export interface RenderExplainerMp4Reply {
    filename: string;
    mediaType: 'video/mp4';
    bytes: number;
    durationSec: number;
    width: number;
    height: number;
    fps: number;
    hasAudio: boolean;
    savedPath?: string;
    data?: string;
}
//# sourceMappingURL=schema.d.ts.map