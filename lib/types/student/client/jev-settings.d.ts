/** Jev review connection settings within the Study plugin page. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from './openmaic-settings-copy.ts';
/** Render Jev's endpoint and write-only API key with atomic field edits.
 * @param props - Host-owned settings form, localized copy and save notification.
 * @returns The Jev connection form.
 */
export declare function JevSettings({ form, t, notify }: PropsLocale<typeof NS> & {
    form: ConfigPageForm | undefined;
    notify: (saved: boolean) => void;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=jev-settings.d.ts.map