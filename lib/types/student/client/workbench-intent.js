let current;
let sequence = 0;
const listeners = new Set();
export function requestWorkbenchRoute(route) {
    current = { route, sequence: ++sequence };
    for (const listener of listeners)
        listener();
}
export function readWorkbenchRouteIntent() { return current; }
export function clearWorkbenchRouteIntent(value) {
    if (current?.sequence === value.sequence)
        current = undefined;
}
export function subscribeWorkbenchRouteIntent(listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}
//# sourceMappingURL=workbench-intent.js.map