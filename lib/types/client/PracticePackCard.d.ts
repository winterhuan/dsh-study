import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { PracticeRecordInput } from '../student/practice/schema.ts';
import type { NS } from '../student/client/locales.ts';
import type { SubmitTutoringAnswer } from '../student/client/tutoring-answer.tsx';
/** Optional callbacks wired from TeachingAids in Student sessions. */
export interface PracticePackHandlers {
    submitToTutor?: SubmitTutoringAnswer;
    rawSelection?: unknown;
    materialTitle?: string | undefined;
    recordPractice?: (input: PracticeRecordInput) => Promise<void>;
    onLocalCorrect?: () => void;
}
/** Keyed toolview for `study_practice_pack`. */
export declare function PracticePackCard({ callId, block, t, submitToTutor, rawSelection, materialTitle, recordPractice, onLocalCorrect }: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS> & PracticePackHandlers): import("react").JSX.Element;
//# sourceMappingURL=PracticePackCard.d.ts.map