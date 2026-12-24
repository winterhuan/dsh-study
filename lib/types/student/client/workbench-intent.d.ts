/** Cross-panel navigation intent for selecting a specific route or launching zero-wait local practice in the workbench. */
import type { TutoringSelection } from '../tutoring/schema.ts';
type WorkbenchRoutePayload = {
    route: 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words' | 'cadence';
} | {
    route: 'practice';
    selection: TutoringSelection;
};
/** One-shot workbench navigation or local practice launch intent. */
export type WorkbenchRouteIntent = WorkbenchRoutePayload & {
    sequence: number;
};
/** Request switching the workbench to a specific top-level route. */
export declare function requestWorkbenchRoute(route: 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words' | 'cadence'): void;
/** Open the zero-wait local PracticeRunner inside the workbench for a verified Tier A/B selection. */
export declare function requestWorkbenchPractice(selection: TutoringSelection): void;
/** Read the pending workbench route intent, if any. */
export declare function readWorkbenchRouteIntent(): WorkbenchRouteIntent | undefined;
/** Clear a consumed workbench route intent. */
export declare function clearWorkbenchRouteIntent(value: WorkbenchRouteIntent): void;
/** Subscribe to cross-panel workbench route intents. */
export declare function subscribeWorkbenchRouteIntent(listener: () => void): () => void;
export {};
//# sourceMappingURL=workbench-intent.d.ts.map