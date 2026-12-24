import { createIntentChannel } from "./client-utils.js";
const channel = createIntentChannel();
/** Request switching the workbench to a specific top-level route. */
export function requestWorkbenchRoute(route) { channel.publish({ route }); }
/** Open the zero-wait local PracticeRunner inside the workbench for a verified Tier A/B selection. */
export function requestWorkbenchPractice(selection) { channel.publish({ route: 'practice', selection }); }
/** Read the pending workbench route intent, if any. */
export function readWorkbenchRouteIntent() { return channel.read(); }
/** Clear a consumed workbench route intent. */
export function clearWorkbenchRouteIntent(value) { channel.consume(value.sequence); }
/** Subscribe to cross-panel workbench route intents. */
export function subscribeWorkbenchRouteIntent(listener) { return channel.subscribe(listener); }
//# sourceMappingURL=workbench-intent.js.map