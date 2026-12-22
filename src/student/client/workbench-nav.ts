/** Pure navigation state machine for the Student right-hand learning workbench. */
import type { CadencePeriod } from '../types.ts'
import type { TutoringSelection } from '../tutoring/schema.ts'
import type { ProfileQuery } from '../profile/service.ts'
import type { WorkbenchRouteIntent } from './workbench-intent.ts'

/** Top-level perspective: learner focus view vs. separated parent review and maintenance view. */
export type WorkbenchMode = 'learner' | 'parent'

/** Three primary learner tabs shown under the workbench header. */
export type LearnerTab = 'today' | 'notebooks' | 'rewards'

/** Active subject tab inside the unified notebooks view. */
export type WordbookTab = 'english' | 'chinese' | 'math'

/** Focused task views pushed onto the unified back stack. */
export type OverlayFrame =
  | { readonly kind: 'practice'; readonly selectionKey: string }
  | { readonly kind: 'cadence'; readonly period?: CadencePeriod | undefined }
  | { readonly kind: 'courses'; readonly courseId?: string | undefined }
  | { readonly kind: 'library' }

/** Targeted evidence filter passed when drilling into parent profile records. */
export type EvidenceScope =
  | { readonly kind: 'topic'; readonly id: string }
  | { readonly kind: 'course'; readonly id: string }
  | { readonly kind: 'evidence'; readonly id: string }

/** Saved learner location restored when exiting parent mode after an evidence deep link. */
export interface ParentReturnSnapshot {
  /** Learner tab active before entering parent mode. */
  readonly learnerTab: LearnerTab
  /** Overlay stack active before entering parent mode. */
  readonly stack: readonly OverlayFrame[]
}

/** Active local 5-minute practice session preserved across tab switches until completed or discarded. */
export interface ActivePracticeSession {
  /** Stable serialization key for identifying whether a new open targets the same practice. */
  readonly selectionKey: string
  /** Verified tutoring selection driving PracticeRunner. */
  readonly selection: TutoringSelection
}

/** Pending request to switch from an active practice session to a different selection. */
export interface PendingPracticeSwitch {
  /** Target selection key awaiting confirmation. */
  readonly selectionKey: string
  /** Target tutoring selection awaiting confirmation. */
  readonly selection: TutoringSelection
}

/** Complete navigation and lifecycle state owned by the LearningSidebar workbench. */
export interface WorkbenchNavState {
  /** Active perspective (`learner` default, `parent` explicit). */
  readonly mode: WorkbenchMode
  /** Selected primary learner tab (`today` | `notebooks` | `rewards`). */
  readonly learnerTab: LearnerTab
  /** Pushed focused views with a unified back bar. */
  readonly stack: readonly OverlayFrame[]
  /** Snapshot used to return to the exact learner location after exiting parent mode. */
  readonly parentReturnSnapshot: ParentReturnSnapshot | null
  /** Remembered subject tab inside `notebooks`. */
  readonly wordbookTab: WordbookTab
  /** Remembered review period when opening `cadence`. */
  readonly cadencePeriod: CadencePeriod | undefined
  /** Monotonic trigger resetting LearningRewards to its album root when explicitly entered. */
  readonly rewardEntry: number
  /** Monotonic trigger focusing the records tab when entering parent profile via session summary. */
  readonly recordsEntry: number
  /** Active evidence drill-down scope in parent profile. */
  readonly evidenceScope: EvidenceScope | null
  /** Active evidence list filters in parent profile. */
  readonly evidenceFilters: Pick<ProfileQuery, 'source' | 'outcome' | 'unassessedOnly'>
  /** Current pagination offset index for parent evidence list. */
  readonly evidencePage: number
  /** Current pagination offset index for rewards receipts. */
  readonly rewardPage: number
  /** Preserved local practice session kept mounted while browsing other tabs. */
  readonly activePractice: ActivePracticeSession | null
  /** Pending practice replacement waiting for user confirmation so unsaved drafts are never silently lost. */
  readonly pendingPracticeSwitch: PendingPracticeSwitch | null
}

/** Navigation events accepted by `workbenchNavReducer`. */
export type WorkbenchNavAction =
  | { readonly type: 'SWITCH_LEARNER_TAB'; readonly tab: LearnerTab; readonly wordbookTab?: WordbookTab | undefined }
  | { readonly type: 'PUSH_OVERLAY'; readonly frame: OverlayFrame }
  | { readonly type: 'OPEN_PRACTICE'; readonly selection: TutoringSelection; readonly force?: boolean | undefined }
  | { readonly type: 'CONFIRM_PRACTICE_SWITCH'; readonly choice: 'keep' | 'replace' | 'cancel' }
  | { readonly type: 'RESUME_PRACTICE' }
  | { readonly type: 'FINISH_PRACTICE' }
  | { readonly type: 'ENTER_PARENT'; readonly scope?: EvidenceScope | null | undefined; readonly focusRecords?: boolean | undefined }
  | { readonly type: 'EXIT_PARENT' }
  | { readonly type: 'POP_BACK' }
  | { readonly type: 'GO_TODAY' }
  | { readonly type: 'SET_WORDBOOK_TAB'; readonly tab: WordbookTab }
  | { readonly type: 'SET_CADENCE_PERIOD'; readonly period: CadencePeriod }
  | { readonly type: 'SET_EVIDENCE_SCOPE'; readonly scope: EvidenceScope | null }
  | { readonly type: 'SET_EVIDENCE_FILTERS'; readonly filters: Pick<ProfileQuery, 'source' | 'outcome' | 'unassessedOnly'> }
  | { readonly type: 'SET_EVIDENCE_PAGE'; readonly page: number }
  | { readonly type: 'SET_REWARD_PAGE'; readonly page: number }

/** Derive a deterministic key for a tutoring selection so identical practice entries resume cleanly. */
export function practiceSelectionKey(selection: TutoringSelection): string {
  return JSON.stringify(selection)
}

/** Construct the initial navigation state for a newly mounted learner session. */
export function createInitialWorkbenchNavState(initialWordbookTab: WordbookTab): WorkbenchNavState {
  return {
    mode: 'learner',
    learnerTab: 'today',
    stack: [],
    parentReturnSnapshot: null,
    wordbookTab: initialWordbookTab,
    cadencePeriod: undefined,
    rewardEntry: 0,
    recordsEntry: 0,
    evidenceScope: null,
    evidenceFilters: {},
    evidencePage: 0,
    rewardPage: 0,
    activePractice: null,
    pendingPracticeSwitch: null,
  }
}

/** Read the top pushed overlay frame, or undefined when at a root tab. */
export function currentOverlayFrame(state: WorkbenchNavState): OverlayFrame | undefined {
  return state.stack.at(-1)
}

/** True only when the 3D growth diorama view is the active visible surface (never on Today or parent mode). */
export function isRewardsSurfaceActive(state: WorkbenchNavState): boolean {
  return state.mode === 'learner' && state.learnerTab === 'rewards' && state.stack.length === 0
}

/** Map legacy external `WorkbenchRouteIntent` values into pure navigation actions. */
export function mapRouteIntentToAction(intent: WorkbenchRouteIntent): WorkbenchNavAction {
  if (intent.route === 'practice') return { type: 'OPEN_PRACTICE', selection: intent.selection }
  if (intent.route === 'home') return { type: 'GO_TODAY' }
  if (intent.route === 'words') return { type: 'SWITCH_LEARNER_TAB', tab: 'notebooks' }
  if (intent.route === 'rewards') return { type: 'SWITCH_LEARNER_TAB', tab: 'rewards' }
  if (intent.route === 'cadence') return { type: 'PUSH_OVERLAY', frame: { kind: 'cadence' } }
  if (intent.route === 'courses') return { type: 'PUSH_OVERLAY', frame: { kind: 'courses' } }
  if (intent.route === 'library') return { type: 'PUSH_OVERLAY', frame: { kind: 'library' } }
  return { type: 'ENTER_PARENT', scope: null }
}

function pushFrame(stack: readonly OverlayFrame[], frame: OverlayFrame): readonly OverlayFrame[] {
  const top = stack.at(-1)
  if (top && JSON.stringify(top) === JSON.stringify(frame)) return stack
  return [...stack, frame]
}

/** Pure reducer governing learner tabs, parent mode boundary, back stack, and practice draft lifecycle. */
export function workbenchNavReducer(state: WorkbenchNavState, action: WorkbenchNavAction): WorkbenchNavState {
  switch (action.type) {
    case 'GO_TODAY':
      return {
        ...state,
        mode: 'learner',
        learnerTab: 'today',
        stack: [],
        parentReturnSnapshot: null,
        evidenceScope: null,
        pendingPracticeSwitch: null,
      }

    case 'SWITCH_LEARNER_TAB':
      return {
        ...state,
        mode: 'learner',
        learnerTab: action.tab,
        stack: [],
        parentReturnSnapshot: null,
        evidenceScope: null,
        pendingPracticeSwitch: null,
        wordbookTab: action.wordbookTab ?? state.wordbookTab,
        rewardEntry: action.tab === 'rewards' ? state.rewardEntry + 1 : state.rewardEntry,
      }

    case 'PUSH_OVERLAY': {
      const nextPeriod = action.frame.kind === 'cadence' && action.frame.period !== undefined
        ? action.frame.period
        : state.cadencePeriod
      return {
        ...state,
        mode: 'learner',
        parentReturnSnapshot: null,
        pendingPracticeSwitch: null,
        cadencePeriod: nextPeriod,
        stack: pushFrame(state.stack, action.frame),
      }
    }

    case 'OPEN_PRACTICE': {
      const selectionKey = practiceSelectionKey(action.selection)
      if (state.activePractice && state.activePractice.selectionKey === selectionKey) {
        return {
          ...state,
          mode: 'learner',
          pendingPracticeSwitch: null,
          stack: pushFrame(state.stack, { kind: 'practice', selectionKey }),
        }
      }
      if (state.activePractice && !action.force) {
        return {
          ...state,
          pendingPracticeSwitch: { selectionKey, selection: action.selection },
        }
      }
      const nextStack = currentOverlayFrame(state)?.kind === 'practice'
        ? [...state.stack.slice(0, -1), { kind: 'practice' as const, selectionKey }]
        : pushFrame(state.stack, { kind: 'practice', selectionKey })
      return {
        ...state,
        mode: 'learner',
        activePractice: { selectionKey, selection: action.selection },
        pendingPracticeSwitch: null,
        stack: nextStack,
      }
    }

    case 'CONFIRM_PRACTICE_SWITCH': {
      if (!state.pendingPracticeSwitch) return state
      if (action.choice === 'cancel') return { ...state, pendingPracticeSwitch: null }
      if (action.choice === 'keep') {
        if (!state.activePractice) return { ...state, pendingPracticeSwitch: null }
        return {
          ...state,
          mode: 'learner',
          pendingPracticeSwitch: null,
          stack: pushFrame(state.stack, { kind: 'practice', selectionKey: state.activePractice.selectionKey }),
        }
      }
      const target = state.pendingPracticeSwitch
      const nextStack = currentOverlayFrame(state)?.kind === 'practice'
        ? [...state.stack.slice(0, -1), { kind: 'practice' as const, selectionKey: target.selectionKey }]
        : pushFrame(state.stack, { kind: 'practice', selectionKey: target.selectionKey })
      return {
        ...state,
        mode: 'learner',
        activePractice: { selectionKey: target.selectionKey, selection: target.selection },
        pendingPracticeSwitch: null,
        stack: nextStack,
      }
    }

    case 'RESUME_PRACTICE': {
      if (!state.activePractice) return state
      return {
        ...state,
        mode: 'learner',
        pendingPracticeSwitch: null,
        stack: pushFrame(state.stack, { kind: 'practice', selectionKey: state.activePractice.selectionKey }),
      }
    }

    case 'FINISH_PRACTICE': {
      const nextStack = currentOverlayFrame(state)?.kind === 'practice' ? state.stack.slice(0, -1) : state.stack
      return {
        ...state,
        activePractice: null,
        pendingPracticeSwitch: null,
        stack: nextStack,
      }
    }

    case 'ENTER_PARENT': {
      const snapshot = state.mode === 'learner'
        ? { learnerTab: state.learnerTab, stack: state.stack }
        : state.parentReturnSnapshot
      return {
        ...state,
        mode: 'parent',
        stack: [],
        parentReturnSnapshot: snapshot,
        evidenceScope: action.scope ?? null,
        evidencePage: 0,
        evidenceFilters: action.focusRecords ? {} : state.evidenceFilters,
        recordsEntry: action.focusRecords ? state.recordsEntry + 1 : state.recordsEntry,
        pendingPracticeSwitch: null,
      }
    }

    case 'EXIT_PARENT': {
      const snap = state.parentReturnSnapshot
      return {
        ...state,
        mode: 'learner',
        learnerTab: snap ? snap.learnerTab : state.learnerTab,
        stack: snap ? snap.stack : [],
        parentReturnSnapshot: null,
        evidenceScope: null,
        pendingPracticeSwitch: null,
      }
    }

    case 'POP_BACK': {
      if (state.pendingPracticeSwitch) return { ...state, pendingPracticeSwitch: null }
      if (state.mode === 'parent') {
        if (state.evidenceScope !== null) {
          return { ...state, evidenceScope: null, evidencePage: 0 }
        }
        return workbenchNavReducer(state, { type: 'EXIT_PARENT' })
      }
      if (state.stack.length > 0) {
        return { ...state, stack: state.stack.slice(0, -1) }
      }
      return state
    }

    case 'SET_WORDBOOK_TAB':
      return { ...state, wordbookTab: action.tab }

    case 'SET_CADENCE_PERIOD':
      return { ...state, cadencePeriod: action.period }

    case 'SET_EVIDENCE_SCOPE':
      return { ...state, evidenceScope: action.scope, evidencePage: 0 }

    case 'SET_EVIDENCE_FILTERS':
      return { ...state, evidenceFilters: action.filters, evidencePage: 0 }

    case 'SET_EVIDENCE_PAGE':
      return { ...state, evidencePage: action.page }

    case 'SET_REWARD_PAGE':
      return { ...state, rewardPage: action.page }
  }
}
