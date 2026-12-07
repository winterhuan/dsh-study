/** Restricted native Agent submits candidates; the service owns durable intake updates. */
import type { Context } from '@deepseek-ai/cordis';
import { z } from 'zod';
export declare const recognitionSchema: z.ZodObject<{
    questions: z.ZodArray<z.ZodObject<{
        number: z.ZodString;
        stem: z.ZodString;
        answer: z.ZodString;
        judgment: z.ZodEnum<{
            unknown: "unknown";
            wrong: "wrong";
            partial: "partial";
        }>;
        regions: z.ZodArray<z.ZodObject<{
            pageId: z.ZodString;
            x: z.ZodNumber;
            y: z.ZodNumber;
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** Read every ordered photo as one paper; candidates retain all source pages and aborts never return results. */
export declare function recognizeMistakes(ctx: Context, workspace: string, sessionId: string, title: string, photos: {
    id: string;
    bytes: Buffer;
}[], route: {
    provider: string;
    model: string;
}, signal: AbortSignal): Promise<{
    number: string;
    stem: string;
    answer: string;
    judgment: "unknown" | "wrong" | "partial";
    regions: {
        pageId: string;
        x: number;
        y: number;
        width: number;
        height: number;
    }[];
}[]>;
//# sourceMappingURL=parser.d.ts.map