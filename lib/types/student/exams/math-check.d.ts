/** Deterministic pure-arithmetic evaluator for flagging suspicious math exam drafts before sealing. */
import type { ExamQuestion } from './schema.ts';
/** One arithmetic self-check warning surfaced during parent draft review. */
export interface MathDraftWarning {
    questionId: string;
    expression: string;
    computed: string;
    acceptedAnswers: string[];
    message: string;
}
/** Safely evaluate a pure arithmetic expression (`+ - * / ()` with integers or decimals) using exact rationals. */
export declare function evaluatePureArithmetic(raw: string): string | undefined;
/** Check pure arithmetic questions in a math draft and return mismatch warnings for parent inspection. */
export declare function verifyMathDraftQuestions(questions: readonly ExamQuestion[]): MathDraftWarning[];
//# sourceMappingURL=math-check.d.ts.map