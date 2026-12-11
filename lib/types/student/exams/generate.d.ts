/** Source-backed question generation; all output remains an editable parent-review draft. */
import type { Context } from '@deepseek-ai/cordis';
import type { Agent } from '@deepseek-ai/dsh-agent';
import { type ExamGenerationRequest, type ExamQuestion, type ExamConcept } from './schema.ts';
/** Verified textbook content and the exact concept reference retained by each question. */
export interface ExamGenerationMaterial {
    reference: ExamConcept;
    definition: string;
    example: string;
    text: string;
}
/** Validate model output against the parent's count, kinds and verified source set. */
export declare function parseExamQuestions(value: unknown, input: ExamGenerationRequest, materials: ExamGenerationMaterial[]): ExamQuestion[];
/** Generate through the existing restricted assistance session and retain its native log. */
export declare function generateExamQuestions(ctx: Context, agent: Agent, input: ExamGenerationRequest, materials: ExamGenerationMaterial[], timeoutMs: number, signal: AbortSignal): Promise<ExamQuestion[]>;
//# sourceMappingURL=generate.d.ts.map