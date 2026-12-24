import { type ExamAttemptView, type ExamQuestion, type ExamVersion } from '../exams/schema.ts';
import type { ExamTranslate } from './exams-copy.ts';
/** Render untrusted exam Markdown and inline/display KaTeX math consistently. */
export declare function ExamMathText({ text, t }: {
    text: string;
    t: ExamTranslate;
}): import("react").JSX.Element;
/** Render a question's reading/recitation passage box when it starts a passage group. */
export declare function QuestionPassage({ version, question, prevQuestion, t, showContinued, labeled }: {
    version: ExamVersion;
    question: ExamQuestion;
    prevQuestion?: ExamQuestion | undefined;
    t: ExamTranslate;
    showContinued?: boolean;
    labeled?: boolean;
}): import("react").JSX.Element | null;
/** Render one question's student answer area (tianzi grids, recitation lines, math grids, or standard lines). */
export declare function QuestionAnswerArea({ question, t }: {
    question: ExamQuestion;
    t: ExamTranslate;
}): import("react").JSX.Element;
/** Shared page numbering aligns student A4 sheets, Phone upload pages and transcription review. */
export declare function ExamPaper({ version, attempt, workspaceId, t }: {
    version: ExamVersion;
    attempt?: ExamAttemptView;
    workspaceId?: string;
    t: ExamTranslate;
}): import("react").JSX.Element;
/** Print only the provided student sheets with offline KaTeX styles; report overflowing questions before opening the dialog. */
export declare function printExam(node: HTMLElement, t: ExamTranslate): Promise<void>;
//# sourceMappingURL=exams-paper.d.ts.map