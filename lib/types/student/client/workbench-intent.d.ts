/** Cross-panel navigation intent for selecting a specific route in the learning workbench. */
export type WorkbenchRouteIntent = {
    route: 'home' | 'courses' | 'library' | 'profile' | 'rewards' | 'words';
    sequence: number;
};
export declare function requestWorkbenchRoute(route: WorkbenchRouteIntent['route']): void;
export declare function readWorkbenchRouteIntent(): WorkbenchRouteIntent | undefined;
export declare function clearWorkbenchRouteIntent(value: WorkbenchRouteIntent): void;
export declare function subscribeWorkbenchRouteIntent(listener: () => void): () => void;
//# sourceMappingURL=workbench-intent.d.ts.map