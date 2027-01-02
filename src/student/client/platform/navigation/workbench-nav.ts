/** Re-export of the pure workbench navigation reducer under the `platform/navigation` namespace. */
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
} from '../../workbench-nav.ts'
