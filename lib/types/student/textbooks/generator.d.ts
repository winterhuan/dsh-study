import type { Context } from '@deepseek-ai/cordis';
import { z } from 'zod';
import type { TextbookModel } from './schema.ts';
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
export type PageCandidate = z.infer<typeof candidateSchema>;
export interface CandidateInput {
    textbook: string;
    page: {
        id: string;
        text: string;
    };
    previous?: {
        text: string;
        unit: string;
        title: string;
    };
    next?: string;
}
/** Generate one page at a time with adjacent context; the caller owns checkpoints and publication. */
export declare function generatePageCandidate(ctx: Context, workspace: string, route: TextbookModel, input: CandidateInput, timeoutMs: number, signal: AbortSignal): Promise<PageCandidate>;
//# sourceMappingURL=generator.d.ts.map