import type { PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { Mistake, MistakeCommand, MistakeReply, MistakeLink, StudentSessionId, MistakeExamRequest, ExamVersionReceipt, MistakeDiagnosisJob } from '../types.ts';
import type { LearningStatus } from '../profile/schema.ts';
import type { LinkSuggestion } from '../mistakes/suggestions.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
import { NS } from './mistakes-copy.ts';
/** Mutations retain Host revision checks; notices live outside the notebook panel. */
export interface MistakeActions {
    suggest?(question: Mistake, revision: number, signal: AbortSignal): Promise<LinkSuggestion[]>;
    diagnoseBatch?(mistakeIds: string[], signal: AbortSignal): Promise<MistakeDiagnosisJob>;
    diagnosisStatus?(signal: AbortSignal): Promise<MistakeDiagnosisJob | undefined>;
    stopDiagnosis?(): Promise<MistakeDiagnosisJob | undefined>;
    openExamAttempt?(attemptId: string): void;
    createMistakeExam?(request: MistakeExamRequest): Promise<ExamVersionReceipt>;
    addMathPitfall?(question: Mistake, link: MistakeLink): Promise<void>;
    practiceGroup?(selection: Extract<TutoringSelection, {
        kind: 'mistakes';
    }>, requestId: string): Promise<void>;
    explainMistake?(id: string, revision: number, requestId: string): Promise<void>;
    practice?(id: string, revision: number, requestId: string): Promise<void>;
    openSession(id: string): Promise<void>;
    command(request: MistakeCommand): Promise<MistakeReply>;
    notify(message: string, success: boolean): void;
}
type Props = PropsRuntime<'student.mistakes'> & PropsLocale<typeof NS> & {
    active?: boolean;
    openMistakeId?: string;
    mistakeStates?: Record<string, LearningStatus> | undefined;
    mistakeActions: (session: StudentSessionId) => MistakeActions;
};
/** Subject browsing remains mounted behind intake and question dialogs. */
export declare function MistakePanel(props: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=mistakes-view.d.ts.map