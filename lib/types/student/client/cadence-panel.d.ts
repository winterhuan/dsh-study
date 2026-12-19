import type { CadenceCheckIn, CadenceCommand, CadencePaperRequest, CadencePeriod, CadenceView, ExamVersionReceipt, StudentSessionId, TutoringSelection } from '../types.ts';
import type { Translate } from './locales.ts';
/** Remote actions owned by the Student sidebar for cadence check-ins and review paper creation. */
export interface CadenceActions {
    command(sessionId: StudentSessionId, command: CadenceCommand): Promise<{
        checkIn: CadenceCheckIn;
    }>;
    createPaper(sessionId: StudentSessionId, request: CadencePaperRequest): Promise<ExamVersionReceipt>;
    openExamVersion?(sessionId: StudentSessionId, versionId: string): void;
}
/** Full daily/weekly/monthly spaced-review panel with practice launchers and instant review paper builder. */
export declare function CadencePanel({ sessionId, data, initialPeriod, actions, onPractice, onOpenLesson, onOpenNotebooks, onRefresh, notify, t, busy: parentBusy }: {
    sessionId: StudentSessionId;
    data: CadenceView;
    initialPeriod?: CadencePeriod;
    actions?: CadenceActions;
    onPractice(selection: TutoringSelection): Promise<void>;
    onOpenLesson?(bookId: string, lessonId: string): void;
    onOpenNotebooks?(): void;
    onRefresh(): void;
    notify(message: string, success: boolean): void;
    t: Translate;
    busy: boolean;
}): import("react").JSX.Element;
//# sourceMappingURL=cadence-panel.d.ts.map