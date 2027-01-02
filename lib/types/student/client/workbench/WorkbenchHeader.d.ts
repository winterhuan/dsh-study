import type { OverlayFrame, WorkbenchNavAction, WorkbenchNavState } from '../workbench-nav.ts';
import type { Translate } from '../locales.ts';
export interface WorkbenchHeaderProps {
    nav: WorkbenchNavState;
    overlay: OverlayFrame | undefined;
    isParent: boolean;
    isPracticeTop: boolean;
    learnerName: string | undefined;
    learnerGrade: string | undefined;
    notebookTabLabel: string;
    pendingRewardsCount: number;
    error: string;
    resumeFailed: boolean;
    onClearError: () => void;
    dispatch: (action: WorkbenchNavAction) => void;
    t: Translate;
}
/** Unified header shell separating Learner focus navigation from Parent review mode. */
export declare function WorkbenchHeader({ nav, overlay, isParent, isPracticeTop, learnerName, learnerGrade, notebookTabLabel, pendingRewardsCount, error, resumeFailed, onClearError, dispatch, t, }: WorkbenchHeaderProps): import("react").JSX.Element;
//# sourceMappingURL=WorkbenchHeader.d.ts.map