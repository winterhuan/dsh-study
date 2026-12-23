/** OpenMAIC credentials in Student's built-in plugin configuration entry. */
import type { Context } from '@deepseek-ai/cordis';
import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { OpenmaicCredentialField, OpenmaicCredentialSettings } from '../openmaic/settings.ts';
import type { VideoDoctorReport } from '../video/schema.ts';
import type { AvailableStudyModel } from '../fast-model/config.ts';
import { NS } from './openmaic-settings-copy.ts';
declare module '@deepseek-ai/dsh-client-ui-slots' {
    interface ResourceProtocolMap {
        'student-openmaic-settings': OpenmaicCredentialSettings;
    }
}
type Actions = {
    save: (field: OpenmaicCredentialField, ref: string, value: string) => Promise<boolean>;
    notify: (saved: boolean) => void;
    videoDoctor?: ((signal: AbortSignal) => Promise<VideoDoctorReport>) | undefined;
    listModels?: ((signal: AbortSignal) => Promise<AvailableStudyModel[]>) | undefined;
};
type CardProps = PropsRuntime<'plugins.item'> & PropsLocale<typeof NS> & Actions;
/** Render write-only credentials with local drafts that disappear when the page closes.
 * @param props - Plugin page, localized copy, resource reader and credential actions.
 * @returns The authorization form or its loading and retry state.
 */
export declare function OpenmaicSettingsCard(props: CardProps): string | import("react").JSX.Element;
/** Mount Student's configuration and refresh presence after credential changes.
 * @param ctx - Student client context owning registrations and subscriptions.
 */
export declare function registerOpenmaicSettings(ctx: Context): void;
export {};
//# sourceMappingURL=openmaic-settings.d.ts.map