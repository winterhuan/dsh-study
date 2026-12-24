/** Restricted native Agent submits candidates; the service owns durable intake updates. */
import type { Context } from '@deepseek-ai/cordis';
import { z } from 'zod';
import type { ConceptCatalogEntry } from './diagnosis.ts';
/** Schema validating candidate mistakes recognized from paper photos. */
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
            reading: "reading";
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
            "reading-condition": "reading-condition";
            modeling: "modeling";
            "unit-format": "unit-format";
            "geometry-visual": "geometry-visual";
            verification: "verification";
        }>>>;
        conceptIds: z.ZodDefault<z.ZodArray<z.ZodString>>;
        diagnosis: z.ZodDefault<z.ZodString>;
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
}, signal: AbortSignal, subject?: 'math' | 'chinese' | 'english' | 'other', concepts?: readonly ConceptCatalogEntry[]): Promise<{
    number: string;
    stem: string;
    answer: string;
    judgment: "unknown" | "partial" | "wrong";
    errorTags: ("polyphone" | "sentence" | "pinyin" | "reading" | "recitation" | "vocabulary" | "listening" | "concept" | "calculation" | "spelling" | "grammar" | "comprehension" | "typo" | "word-usage" | "reading-condition" | "modeling" | "unit-format" | "geometry-visual" | "verification")[];
    conceptIds: string[];
    diagnosis: string;
    regions: {
        pageId: string;
        x: number;
        y: number;
        width: number;
        height: number;
    }[];
}[]>;
//# sourceMappingURL=parser.d.ts.map