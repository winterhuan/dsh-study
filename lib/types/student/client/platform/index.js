/** Barrel export for client platform infrastructure (RPC lifecycle, navigation, toast). */
export { unwrapRemote, isAbortError, formatErrorMessage, createScopedSignal, } from "./rpc/types.js";
export { createAbortScope } from "./rpc/client.js";
export { useAsyncAction } from "./rpc/useAsyncAction.js";
export { createStudyNavigator, requestExamNavigation, readExamNavigation, clearExamNavigation, subscribeExamNavigation, } from "./navigation/navigator.js";
export { createInitialWorkbenchNavState, currentOverlayFrame, isRewardsSurfaceActive, mapRouteIntentToAction, practiceSelectionKey, workbenchNavReducer, } from "./navigation/workbench-nav.js";
export { createStudyToastController, } from "./toast/store.js";
//# sourceMappingURL=index.js.map