import type { CadenceCheckIn, CadenceCommand, CadencePaperRequest, CadencePeriod, CadenceView, EnglishTouch, ExamVersionReceipt, MistakeExamRequest, ReadingEntry, StudentSessionId, TutoringSelection } from '../types.ts';
import type { Translate } from './locales.ts';
/** Remote actions owned by the Student sidebar for cadence check-ins, reading logs, and paper creation. */
export interface CadenceActions {
    command(sessionId: StudentSessionId, command: CadenceCommand): Promise<{
        checkIn?: CadenceCheckIn;
        englishTouch?: EnglishTouch;
        reading?: ReadingEntry;
        removed?: boolean;
    }>;
    createPaper(sessionId: StudentSessionId, request: CadencePaperRequest): Promise<ExamVersionReceipt>;
    createMathVariantPaper?(sessionId: StudentSessionId, request: MistakeExamRequest): Promise<ExamVersionReceipt>;
    openExamVersion?(sessionId: StudentSessionId, versionId: string): void;
}
/** Full daily/weekly/monthly spaced-review panel with discipline trackers (Math depth, English daily streak, Chinese reading volume). */
export declare function CadencePanel({ sessionId, data, learnerGrade, initialPeriod, actions, onPractice, onOpenLesson, onOpenReadingLibrary, onOpenNotebooks, onDraftTutor, onRefresh, notify, t, busy: parentBusy }: {
    sessionId: StudentSessionId;
    data: CadenceView;
    learnerGrade?: string;
    initialPeriod?: CadencePeriod;
    actions?: CadenceActions;
    onPractice(selection: TutoringSelection): Promise<void>;
    onOpenLesson?(bookId: string, lessonId: string): void;
    onOpenReadingLibrary?(): void;
    onOpenNotebooks?(tab?: 'english' | 'chinese' | 'math'): void;
    onDraftTutor?(prompt: string): void;
    onRefresh(): void;
    notify(message: string, success: boolean): void;
    t: Translate;
    busy: boolean;
}): import("react").JSX.Element;
//# sourceMappingURL=cadence-panel.d.ts.map