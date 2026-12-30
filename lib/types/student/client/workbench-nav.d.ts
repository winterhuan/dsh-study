/** Pure navigation state machine for the Student right-hand learning workbench. */
import type { CadencePeriod } from '../types.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
import type { ProfileQuery } from '../profile/service.ts';
import type { WorkbenchRouteIntent } from './workbench-intent.ts';
/** Top-level perspective: learner focus view vs. separated parent review and maintenance view. */
export type WorkbenchMode = 'learner' | 'parent';
/** Three primary learner tabs shown under the workbench header. */
export type LearnerTab = 'today' | 'notebooks' | 'rewards';
/** Active subject tab inside the unified notebooks view. */
export type WordbookTab = 'english' | 'chinese' | 'math';
/** Focused task views pushed onto the unified back stack. */
export type OverlayFrame = {
    readonly kind: 'practice';
    readonly selectionKey: string;
} | {
    readonly kind: 'cadence';
    readonly period?: CadencePeriod | undefined;
} | {
    readonly kind: 'courses';
    readonly courseId?: string | undefined;
} | {
    readonly kind: 'library';
};
/** Targeted evidence filter passed when drilling into parent profile records. */
export type EvidenceScope = {
    readonly kind: 'topic';
    readonly id: string;
} | {
    readonly kind: 'course';
    readonly id: string;
} | {
    readonly kind: 'evidence';
    readonly id: string;
};
/** Saved learner location restored when exiting parent mode after an evidence deep link. */
export interface ParentReturnSnapshot {
    /** Learner tab active before entering parent mode. */
    readonly learnerTab: LearnerTab;
    /** Overlay stack active before entering parent mode. */
    readonly stack: readonly OverlayFrame[];
}
/** Active local 5-minute practice session preserved across tab switches until completed or discarded. */
export interface ActivePracticeSession {
    /** Stable serialization key for identifying whether a new open targets the same practice. */
    readonly selectionKey: string;
    /** Verified tutoring selection driving PracticeRunner. */
    readonly selection: TutoringSelection;
}
/** Pending request to switch from an active practice session to a different selection. */
export interface PendingPracticeSwitch {
    /** Target selection key awaiting confirmation. */
    readonly selectionKey: string;
    /** Target tutoring selection awaiting confirmation. */
    readonly selection: TutoringSelection;
}
/** Complete navigation and lifecycle state owned by the LearningSidebar workbench. */
export interface WorkbenchNavState {
    /** Active perspective (`learner` default, `parent` explicit). */
    readonly mode: WorkbenchMode;
    /** Selected primary learner tab (`today` | `notebooks` | `rewards`). */
    readonly learnerTab: LearnerTab;
    /** Pushed focused views with a unified back bar. */
    readonly stack: readonly OverlayFrame[];
    /** Snapshot used to return to the exact learner location after exiting parent mode. */
    readonly parentReturnSnapshot: ParentReturnSnapshot | null;
    /** Remembered subject tab inside `notebooks`. */
    readonly wordbookTab: WordbookTab;
    /** Remembered review period when opening `cadence`. */
    readonly cadencePeriod: CadencePeriod | undefined;
    /** Monotonic trigger resetting LearningRewards to its album root when explicitly entered. */
    readonly rewardEntry: number;
    /** Monotonic trigger focusing the records tab when entering parent profile via session summary. */
    readonly recordsEntry: number;
    /** Active evidence drill-down scope in parent profile. */
    readonly evidenceScope: EvidenceScope | null;
    /** Active evidence list filters in parent profile. */
    readonly evidenceFilters: Pick<ProfileQuery, 'source' | 'outcome' | 'unassessedOnly' | 'scope'>;
    /** Current pagination offset index for parent evidence list. */
    readonly evidencePage: number;
    /** Current pagination offset index for rewards receipts. */
    readonly rewardPage: number;
    /** Preserved local practice session kept mounted while browsing other tabs. */
    readonly activePractice: ActivePracticeSession | null;
    /** Pending practice replacement waiting for user confirmation so unsaved drafts are never silently lost. */
    readonly pendingPracticeSwitch: PendingPracticeSwitch | null;
}
/** Navigation events accepted by `workbenchNavReducer`. */
export type WorkbenchNavAction = {
    readonly type: 'SWITCH_LEARNER_TAB';
    readonly tab: LearnerTab;
    readonly wordbookTab?: WordbookTab | undefined;
} | {
    readonly type: 'PUSH_OVERLAY';
    readonly frame: OverlayFrame;
} | {
    readonly type: 'OPEN_PRACTICE';
    readonly selection: TutoringSelection;
    readonly force?: boolean | undefined;
} | {
    readonly type: 'CONFIRM_PRACTICE_SWITCH';
    readonly choice: 'keep' | 'replace' | 'cancel';
} | {
    readonly type: 'RESUME_PRACTICE';
} | {
    readonly type: 'FINISH_PRACTICE';
} | {
    readonly type: 'ENTER_PARENT';
    readonly scope?: EvidenceScope | null | undefined;
    readonly focusRecords?: boolean | undefined;
} | {
    readonly type: 'EXIT_PARENT';
} | {
    readonly type: 'POP_BACK';
} | {
    readonly type: 'GO_TODAY';
} | {
    readonly type: 'SET_WORDBOOK_TAB';
    readonly tab: WordbookTab;
} | {
    readonly type: 'SET_CADENCE_PERIOD';
    readonly period: CadencePeriod;
} | {
    readonly type: 'SET_EVIDENCE_SCOPE';
    readonly scope: EvidenceScope | null;
} | {
    readonly type: 'SET_EVIDENCE_FILTERS';
    readonly filters: Pick<ProfileQuery, 'source' | 'outcome' | 'unassessedOnly' | 'scope'>;
} | {
    readonly type: 'SET_EVIDENCE_PAGE';
    readonly page: number;
} | {
    readonly type: 'SET_REWARD_PAGE';
    readonly page: number;
};
/** Derive a deterministic key for a tutoring selection so identical practice entries resume cleanly. */
export declare function practiceSelectionKey(selection: TutoringSelection): string;
/** Construct the initial navigation state for a newly mounted learner session. */
export declare function createInitialWorkbenchNavState(initialWordbookTab: WordbookTab): WorkbenchNavState;
/** Read the top pushed overlay frame, or undefined when at a root tab. */
export declare function currentOverlayFrame(state: WorkbenchNavState): OverlayFrame | undefined;
/** True only when the 3D growth diorama view is the active visible surface (never on Today or parent mode). */
export declare function isRewardsSurfaceActive(state: WorkbenchNavState): boolean;
/** Map legacy external `WorkbenchRouteIntent` values into pure navigation actions. */
export declare function mapRouteIntentToAction(intent: WorkbenchRouteIntent): WorkbenchNavAction;
/** Pure reducer governing learner tabs, parent mode boundary, back stack, and practice draft lifecycle. */
export declare function workbenchNavReducer(state: WorkbenchNavState, action: WorkbenchNavAction): WorkbenchNavState;
//# sourceMappingURL=workbench-nav.d.ts.map