/** Cross-panel navigation intent for selecting a specific route or launching zero-wait local practice in the workbench. */
import type { TutoringSelection } from '../tutoring/schema.ts';
export type WorkbenchRouteIntent = {
    route: 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words' | 'cadence';
    sequence: number;
} | {
    route: 'practice';
    selection: TutoringSelection;
    sequence: number;
};
export declare function requestWorkbenchRoute(route: 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words' | 'cadence'): void;
/** Open the zero-wait local PracticeRunner inside the workbench for a verified Tier A/B selection.
 * @param selection - Verified tutoring selection eligible for local deterministic practice.
 */
export declare function requestWorkbenchPractice(selection: TutoringSelection): void;
export declare function readWorkbenchRouteIntent(): WorkbenchRouteIntent | undefined;
export declare function clearWorkbenchRouteIntent(value: WorkbenchRouteIntent): void;
export declare function subscribeWorkbenchRouteIntent(listener: () => void): () => void;
//# sourceMappingURL=workbench-intent.d.ts.map