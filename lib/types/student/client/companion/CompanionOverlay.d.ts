import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from '../locales.ts';
/** Render the floating 3D companion at bottom-right or bottom-left whenever a Student session is active and not docked in the sidebar.
 * @param props - Shell overlay runtime and studentDesk locale helper.
 * @returns Floating dock container or null when docked inside the sidebar or silenced during formal exams.
 */
export declare function CompanionOverlay({ t }: PropsRuntime<'shell.overlay'> & PropsLocale<typeof NS>): import("react").JSX.Element | null;
//# sourceMappingURL=CompanionOverlay.d.ts.map