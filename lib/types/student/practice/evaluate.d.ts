import { type AnswerRules } from '../exams/schema.ts';
import type { PracticeCheckKind } from './schema.ts';
/** Deterministic evaluation result for a learner submission. */
export interface PracticeEvaluation {
    outcome: 'correct' | 'incorrect' | 'unknown';
    feedback: string;
}
/** Normalize one answer string using the shared exam scoring rules. */
export declare function normalizePracticeAnswer(kind: PracticeCheckKind, value: string, override?: Partial<AnswerRules>): string;
/** Deterministically check an objective learner answer; audio-only or self-check items stay honest. */
export declare function evaluatePracticeAnswer(input: {
    answer: string;
    recording?: boolean;
    checkKind: PracticeCheckKind;
    acceptedAnswers?: readonly string[];
    answerRules?: Partial<AnswerRules>;
    selfOutcome?: 'correct' | 'incorrect' | 'unknown';
}): PracticeEvaluation;
/** Build progressive non-spoiler local hints for an English vocabulary term. */
export declare function buildEnglishWordHints(term: string, sentence?: string): {
    hints: string[];
    phonics: string[];
};
/** Build progressive non-spoiler local hints for a Chinese wordbook entry. */
export declare function buildChineseWordHints(term: string, pinyin?: string, meaning?: string, sentence?: string): string[];
/** Build progressive local hints for a math notebook entry or objective mistake. */
export declare function buildMathHints(stem: string, opts?: {
    note?: string;
    excerpt?: string;
    expression?: string;
}): string[];
/** Decide whether a mistake's reference answer can be objectively checked locally. */
export declare function classifyMistakeCheck(reference: string, subject: 'chinese' | 'math' | 'english' | 'other'): {
    checkKind: PracticeCheckKind;
    acceptedAnswers: string[];
};
//# sourceMappingURL=evaluate.d.ts.map