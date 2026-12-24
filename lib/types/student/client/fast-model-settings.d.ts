/** Per-operation model routing settings within the Study built-in plugin configuration page. */
import type { ConfigPageForm } from '@deepseek-ai/dsh-client-ui-plugin-manager/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { AvailableStudyModel } from '../fast-model/config.ts';
import type { NS } from './openmaic-settings-copy.ts';
/** Configure explicit DSH provider/model assignments per Study operation category; blank follows the session main model. */
export declare function FastModelSettings({ form, listModels, t, notify }: PropsLocale<typeof NS> & {
    form: ConfigPageForm | undefined;
    listModels?: ((signal: AbortSignal) => Promise<AvailableStudyModel[]>) | undefined;
    notify: (saved: boolean) => void;
}): import("react").JSX.Element;
//# sourceMappingURL=fast-model-settings.d.ts.map