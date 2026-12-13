/** Source-backed question generation; all output remains an editable parent-review draft. */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { type ExamGenerationRequest, type ExamPassage, type ExamQuestion, type ExamConcept } from './schema.ts';
/** Verified textbook content and the exact concept reference retained by each question. */
export interface ExamGenerationMaterial {
    reference: ExamConcept;
    definition: string;
    example: string;
    text: string;
}
/** Validate model output against the parent's count, kinds and verified source set. */
export declare function parseExamQuestions(value: unknown, input: ExamGenerationRequest, materials: ExamGenerationMaterial[]): ExamQuestion[];
/** Validate model output including optional shared reading passages for passage-grouped questions. */
export declare function parseExamDraftContent(value: unknown, input: ExamGenerationRequest, materials: ExamGenerationMaterial[]): {
    questions: ExamQuestion[];
    passages?: ExamPassage[];
};
/** Generate through the existing restricted assistance session and retain its native log. */
export declare function generateExamQuestions(ctx: Context, agent: Agent, input: ExamGenerationRequest, materials: ExamGenerationMaterial[], timeoutMs: number, signal: AbortSignal, learnerGrade?: string): Promise<{
    questions: ExamQuestion[];
    passages?: ExamPassage[];
}>;
//# sourceMappingURL=generate.d.ts.map