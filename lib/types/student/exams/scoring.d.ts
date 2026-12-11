/** Fixed-version answer matching shared by online submissions and transcribed paper answers. */
import type { ExamQuestion, ReviewedAnswer } from './schema.ts';
/** Only the sealed rules determine a suggestion; final results require parent confirmation. */
export declare function normalizedAnswer(question: ExamQuestion, value: string): string;
/** Only the sealed rules determine a suggestion; final results require parent confirmation. */
export declare function scoreExamAnswer(question: ExamQuestion, response: string): ReviewedAnswer;
//# sourceMappingURL=scoring.d.ts.map