/** Source-limited native Agent for lesson and concept candidates, without curriculum tools. */
import type { Context } from '@deepseek-ai/cordis';
import { z } from 'zod';
import type { TextbookModel } from './schema.ts';
/** Validated lesson and concept candidate extracted from one textbook page. */
export declare const candidateSchema: z.ZodObject<{
    unit: z.ZodString;
    title: z.ZodString;
    supplemental: z.ZodBoolean;
    concepts: z.ZodArray<z.ZodObject<{
        name: z.ZodString;
        definition: z.ZodString;
        example: z.ZodString;
        foundation: z.ZodString;
        relatedNames: z.ZodArray<z.ZodString>;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** Inferred single-page knowledge candidate type. */
export type PageCandidate = z.infer<typeof candidateSchema>;
/** Input payload passed to single-page knowledge candidate generation. */
export interface CandidateInput {
    textbook: string;
    subject?: string;
    page: {
        id: string;
        position: number;
        text: string;
    };
    previous?: {
        text: string;
        unit: string;
        title: string;
    };
    next?: string;
    reviewedSkills?: string[]; /** Supplied for a rejected candidate; absent for initial generation. */
    feedback?: string;
}
/** Generate one page at a time with adjacent context; the caller owns checkpoints and publication. */
export declare function generatePageCandidate(ctx: Context, workspace: string, route: TextbookModel, input: CandidateInput, sessionId: string, timeoutMs: number, signal: AbortSignal): Promise<PageCandidate>;
//# sourceMappingURL=generator.d.ts.map