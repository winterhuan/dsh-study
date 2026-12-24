/** Fixed-version answer matching shared by online submissions and transcribed paper answers. */
import { type ExamQuestion, type ReviewedAnswer } from './schema.ts';
/** Compute positive greatest common divisor for two bigints (returning `1n` when both are zero). */
export declare function bigintGcd(a: bigint, b: bigint): bigint;
/** Minimal question slice needed for deterministic answer normalization. */
export type AnswerNormalizationTarget = Pick<ExamQuestion, 'caseSensitive' | 'normalizeSpaces' | 'answerRules'>;
/** Normalize one candidate or learner answer string strictly according to the sealed question rules. */
export declare function normalizedAnswer(question: AnswerNormalizationTarget, value: string): string;
/** Only the sealed rules determine a suggestion; final results require parent confirmation. */
export declare function scoreExamAnswer(question: ExamQuestion, response: string): ReviewedAnswer;
//# sourceMappingURL=scoring.d.ts.map