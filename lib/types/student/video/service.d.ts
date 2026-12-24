import type { TtsReply, TtsRequest } from '../tts/config.ts';
import { type RenderExplainerMp4Reply, type RenderExplainerMp4Request, type VideoDoctorReport } from './schema.ts';
/** Probe local host environment for browser, FFmpeg, and optional HyperFrames CLI availability. */
export declare function probeVideoEnvironment(options: {
    ffmpegPath?: string | undefined;
    browserPath?: string | undefined;
    signal: AbortSignal;
}): Promise<VideoDoctorReport>;
/** Render a validated HyperFrames-compatible explainer document into a local H.264/AAC MP4 video. */
export declare function renderExplainerMp4(options: {
    request: RenderExplainerMp4Request;
    workspaceDir?: string | undefined;
    ffmpegPath?: string | undefined;
    browserPath?: string | undefined;
    synthesizeSpeech?: ((req: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    signal: AbortSignal;
}): Promise<RenderExplainerMp4Reply>;
//# sourceMappingURL=service.d.ts.map