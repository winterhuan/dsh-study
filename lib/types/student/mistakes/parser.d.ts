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
        region: z.ZodObject<{
            x: z.ZodNumber;
            y: z.ZodNumber;
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, z.core.$strict>;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** Keep the image, model request and candidate submission in a separate background Session; aborts never return candidates. */
export declare function recognizeMistakes(ctx: Context, workspace: string, sessionId: string, title: string, bytes: Buffer, route: {
    provider: string;
    model: string;
}, signal: AbortSignal): Promise<{
    number: string;
    stem: string;
    answer: string;
    judgment: "unknown" | "wrong" | "partial";
    region: {
        x: number;
        y: number;
        width: number;
        height: number;
    };
}[]>;
//# sourceMappingURL=parser.d.ts.map