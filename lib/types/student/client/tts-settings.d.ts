/** Companion voice (TTS) settings within the Study built-in plugin configuration page. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from './openmaic-settings-copy.ts';
/** Configure local/browser/external companion TTS preferences without exposing secrets. */
export declare function TtsSettings({ form, t, notify }: PropsLocale<typeof NS> & {
    form: ConfigPageForm | undefined;
    notify: (saved: boolean) => void;
}): import("react").JSX.Element;
//# sourceMappingURL=tts-settings.d.ts.map