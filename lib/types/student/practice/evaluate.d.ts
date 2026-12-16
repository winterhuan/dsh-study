import type { AnswerRules } from '../exams/schema.ts';
import type { PracticeCheckKind } from './schema.ts';
/** Deterministic evaluation result for a learner submission. */
export interface PracticeEvaluation {
    outcome: 'correct' | 'incorrect' | 'unknown';
    feedback: string;
}
/** Normalize one answer string using the shared exam scoring rules.
 * @param kind - Deterministic check category.
 * @param value - Raw learner or reference answer.
 * @param override - Optional per-item rule overrides.
 * @returns Canonical normalized string.
 */
export declare function normalizePracticeAnswer(kind: PracticeCheckKind, value: string, override?: Partial<AnswerRules>): string;
/** Deterministically check an objective learner answer; audio-only or self-check items stay honest.
 * @param input - Learner answer, check mode, accepted answers and optional self-review outcome.
 * @returns Honest outcome and concise deterministic feedback.
 */
export declare function evaluatePracticeAnswer(input: {
    answer: string;
    recording?: boolean;
    checkKind: PracticeCheckKind;
    acceptedAnswers?: readonly string[];
    answerRules?: Partial<AnswerRules>;
    selfOutcome?: 'correct' | 'incorrect' | 'unknown';
}): PracticeEvaluation;
/** Build progressive non-spoiler local hints for an English vocabulary term.
 * @param term - Target English word or phrase.
 * @param sentence - Optional confirmed textbook sentence containing the term.
 * @returns Ordered hints from smallest phonics cue to masked sentence context.
 */
export declare function buildEnglishWordHints(term: string, sentence?: string): {
    hints: string[];
    phonics: string[];
};
/** Build progressive non-spoiler local hints for a Chinese wordbook entry.
 * @param term - Target Chinese word or character.
 * @param pinyin - Optional verified textbook pinyin.
 * @param meaning - Optional explanation.
 * @param sentence - Optional confirmed textbook sentence.
 * @returns Ordered non-spoiler hints.
 */
export declare function buildChineseWordHints(term: string, pinyin?: string, meaning?: string, sentence?: string): string[];
/** Build progressive local hints for a math notebook entry or objective mistake.
 * @param stem - Question stem or math formula title.
 * @param opts - Optional note, excerpt, or formula expression.
 * @returns Ordered non-spoiler first-step hints.
 */
export declare function buildMathHints(stem: string, opts?: {
    note?: string;
    excerpt?: string;
    expression?: string;
}): string[];
/** Decide whether a mistake's reference answer can be objectively checked locally.
 * @param reference - Confirmed reference answer string from the mistake store.
 * @param subject - Mistake subject.
 * @returns Check kind and accepted answers when deterministically checkable, else self-check.
 */
export declare function classifyMistakeCheck(reference: string, subject: 'chinese' | 'math' | 'english' | 'other'): {
    checkKind: PracticeCheckKind;
    acceptedAnswers: string[];
};
//# sourceMappingURL=evaluate.d.ts.map