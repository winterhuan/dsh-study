/** Fixed-version answer matching shared by online submissions and transcribed paper answers. */
import type { ExamQuestion, ReviewedAnswer } from './schema.ts';
/** Normalize one candidate or learner answer string strictly according to the sealed question rules. */
export declare function normalizedAnswer(question: ExamQuestion, value: string): string;
/** Only the sealed rules determine a suggestion; final results require parent confirmation. */
export declare function scoreExamAnswer(question: ExamQuestion, response: string): ReviewedAnswer;
//# sourceMappingURL=scoring.d.ts.map