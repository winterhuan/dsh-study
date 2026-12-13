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
            partial: "partial";
            wrong: "wrong";
        }>;
        errorTags: z.ZodDefault<z.ZodArray<z.ZodEnum<{
            polyphone: "polyphone";
            sentence: "sentence";
            pinyin: "pinyin";
            recitation: "recitation";
            vocabulary: "vocabulary";
            listening: "listening";
            concept: "concept";
            calculation: "calculation";
            spelling: "spelling";
            grammar: "grammar";
            comprehension: "comprehension";
            typo: "typo";
            "word-usage": "word-usage";
            reading: "reading";
            "reading-condition": "reading-condition";
            modeling: "modeling";
            "unit-format": "unit-format";
            "geometry-visual": "geometry-visual";
            verification: "verification";
        }>>>;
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
}, signal: AbortSignal, subject?: 'math' | 'chinese' | 'english' | 'other'): Promise<{
    number: string;
    stem: string;
    answer: string;
    judgment: "unknown" | "partial" | "wrong";
    errorTags: ("polyphone" | "sentence" | "pinyin" | "recitation" | "vocabulary" | "listening" | "concept" | "calculation" | "spelling" | "grammar" | "comprehension" | "typo" | "word-usage" | "reading" | "reading-condition" | "modeling" | "unit-format" | "geometry-visual" | "verification")[];
    regions: {
        pageId: string;
        x: number;
        y: number;
        width: number;
        height: number;
    }[];
}[]>;
//# sourceMappingURL=parser.d.ts.map