import type { StudentSessionId } from '../types.ts';
import type { RecentEntry } from '../tutoring/recent.ts';
import type { Translate } from './locales.ts';
/** Application callbacks keep session navigation and cancellation outside presentation. */
export interface RecentActions {
    read(sessionId: StudentSessionId, signal: AbortSignal): Promise<{
        rows: (RecentEntry & {
            sessionId: StudentSessionId;
        })[];
        partial: boolean;
    }>;
    open(sessionId: StudentSessionId): Promise<void>;
}
/** Show excerpts with a link to complete original messages and audio.
 * @param props - Authorized reader, current session and locale.
 * @returns Bounded list preserving loaded content during a refresh failure.
 */
export declare function RecentLearning({ sessionId, active, actions, t }: {
    sessionId: StudentSessionId;
    active: boolean;
    actions: RecentActions;
    t: Translate;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=recent-learning.d.ts.map