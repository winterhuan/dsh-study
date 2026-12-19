import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { VideoDoctorReport } from '../video/schema.ts';
import type { NS } from './openmaic-settings-copy.ts';
/** Display browser, FFmpeg, and optional HyperFrames CLI readiness in Study Settings. */
export declare function VideoSettings({ doctor, t, }: PropsLocale<typeof NS> & {
    doctor?: ((signal: AbortSignal) => Promise<VideoDoctorReport>) | undefined;
}): import("react").JSX.Element;
//# sourceMappingURL=video-settings.d.ts.map