/** Browser navigation keeps classroom sign-in under the user's control. */
import type { OpenmaicPlaybackResult } from '../openmaic/playback.ts';
import type { Translate } from './locales.ts';
/** Reserve a tab during the click gesture, then navigate after the authorized link resolves.
 * @param resolve - Session-authorized classroom link lookup.
 * @param t - Localized blocked-popup and closed-tab messages.
 * @returns The handoff result; failures close the reserved tab and leave the current page intact.
 */
export declare function openClassroom(resolve: () => Promise<OpenmaicPlaybackResult>, t: Translate): Promise<OpenmaicPlaybackResult>;
//# sourceMappingURL=classroom.d.ts.map