/** Barrel export for client platform infrastructure (RPC lifecycle, navigation, toast). */
export {
  unwrapRemote,
  isAbortError,
  formatErrorMessage,
  createScopedSignal,
  type RemoteResult,
  type ScopedSignalHandle,
} from './rpc/types.ts'
export { createAbortScope, type AbortScope } from './rpc/client.ts'
export { useAsyncAction, type AsyncActionHandle, type UseAsyncActionOptions } from './rpc/useAsyncAction.ts'
export {
  createStudyNavigator,
  requestExamNavigation,
  readExamNavigation,
  clearExamNavigation,
  subscribeExamNavigation,
  type ExamNavigationIntent,
  type ExamNavigationTarget,
  type KnowledgeIntent,
  type KnowledgeSection,
  type KnowledgeSectionIntent,
  type LearningTarget,
  type StudyNavigator,
  type StudyNavigatorHostHooks,
  type WorkbenchRouteIntent,
  type WorkbenchTopRoute,
} from './navigation/navigator.ts'
export {
  createInitialWorkbenchNavState,
  currentOverlayFrame,
  isRewardsSurfaceActive,
  mapRouteIntentToAction,
  practiceSelectionKey,
  workbenchNavReducer,
  type ActivePracticeSession,
  type EvidenceScope,
  type LearnerTab,
  type OverlayFrame,
  type ParentReturnSnapshot,
  type PendingPracticeSwitch,
  type WordbookTab,
  type WorkbenchMode,
  type WorkbenchNavAction,
  type WorkbenchNavState,
} from './navigation/workbench-nav.ts'
export {
  createStudyToastController,
  type StudyToastController,
  type StudyToastNotice,
  type StudyToastTone,
} from './toast/store.ts'
