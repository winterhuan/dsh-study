/** Optional fast-model routing settings within the Study built-in plugin configuration page. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from './openmaic-settings-copy.ts';
/** Configure an optional low-latency DSH model for lightweight learning tasks; blank falls back to the main model.
 * @param props - Host-owned settings form, localized copy and save notification.
 * @returns The fast-model routing settings section.
 */
export declare function FastModelSettings({ form, t, notify }: PropsLocale<typeof NS> & {
    form: ConfigPageForm | undefined;
    notify: (saved: boolean) => void;
}): import("react").JSX.Element;
//# sourceMappingURL=fast-model-settings.d.ts.map