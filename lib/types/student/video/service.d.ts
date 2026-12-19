import type { TtsReply, TtsRequest } from '../tts/config.ts';
import { type RenderExplainerMp4Reply, type RenderExplainerMp4Request, type VideoDoctorReport } from './schema.ts';
/** Probe local host environment for browser, FFmpeg, and optional HyperFrames CLI availability.
 * @param options - Optional explicit FFmpeg/browser paths and cancellation signal.
 * @returns Structured capability report for UI settings and render preconditions.
 */
export declare function probeVideoEnvironment(options: {
    ffmpegPath?: string | undefined;
    browserPath?: string | undefined;
    signal: AbortSignal;
}): Promise<VideoDoctorReport>;
/** Render a validated HyperFrames-compatible explainer document into a local H.264/AAC MP4 video.
 * Synthesizes per-step narration via Student TTS when available (voice drives step hold durations),
 * captures deterministic frames from local headless Chrome via CDP, and muxes with FFmpeg.
 */
export declare function renderExplainerMp4(options: {
    request: RenderExplainerMp4Request;
    workspaceDir?: string | undefined;
    ffmpegPath?: string | undefined;
    browserPath?: string | undefined;
    synthesizeSpeech?: ((req: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    signal: AbortSignal;
}): Promise<RenderExplainerMp4Reply>;
//# sourceMappingURL=service.d.ts.map