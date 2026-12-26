/** Restricted native Agent submits candidates; the service owns durable intake updates. */
import type { Context } from '@deepseek-ai/cordis';
import { z } from 'zod';
import type { ConceptCatalogEntry } from './diagnosis.ts';
/** Schema validating candidate mistakes recognized from paper photos. */
export declare const recognitionSchema: z.ZodObject<{
    pageReview: z.ZodOptional<z.ZodArray<z.ZodObject<{
        pageId: z.ZodString;
        questionCount: z.ZodNumber;
    }, z.core.$strict>>>;
    questions: z.ZodArray<z.ZodObject<{
        number: z.ZodString;
        stem: z.ZodString;
        answer: z.ZodString;
        responseEvidence: z.ZodOptional<z.ZodObject<{
            firstResponseStatus: z.ZodEnum<{
                visible: "visible";
                "not-recorded": "not-recorded";
                unclear: "unclear";
            }>;
            firstResponse: z.ZodNullable<z.ZodString>;
            correctedResponse: z.ZodNullable<z.ZodString>;
            marking: z.ZodOptional<z.ZodEnum<{
                none: "none";
                unclear: "unclear";
                correct: "correct";
                wrong: "wrong";
            }>>;
        }, z.core.$strict>>;
        parts: z.ZodOptional<z.ZodArray<z.ZodObject<{
            prompt: z.ZodString;
            answer: z.ZodString;
            reference: z.ZodString;
            judgment: z.ZodEnum<{
                unknown: "unknown";
                blank: "blank";
                correct: "correct";
                wrong: "wrong";
                partial: "partial";
            }>;
            responseEvidence: z.ZodOptional<z.ZodObject<{
                firstResponseStatus: z.ZodEnum<{
                    visible: "visible";
                    "not-recorded": "not-recorded";
                    unclear: "unclear";
                }>;
                firstResponse: z.ZodNullable<z.ZodString>;
                correctedResponse: z.ZodNullable<z.ZodString>;
                marking: z.ZodOptional<z.ZodEnum<{
                    none: "none";
                    unclear: "unclear";
                    correct: "correct";
                    wrong: "wrong";
                }>>;
            }, z.core.$strict>>;
        }, z.core.$strict>>>;
        judgment: z.ZodEnum<{
            unknown: "unknown";
            wrong: "wrong";
            partial: "partial";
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
            spelling: "spelling";
            grammar: "grammar";
            comprehension: "comprehension";
            typo: "typo";
            "word-usage": "word-usage";
            calculation: "calculation";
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
    judgment: "unknown" | "wrong" | "partial";
    errorTags: ("polyphone" | "sentence" | "pinyin" | "reading" | "recitation" | "vocabulary" | "listening" | "concept" | "spelling" | "grammar" | "comprehension" | "typo" | "word-usage" | "calculation" | "reading-condition" | "modeling" | "unit-format" | "geometry-visual" | "verification")[];
    conceptIds: string[];
    diagnosis: string;
    regions: {
        pageId: string;
        x: number;
        y: number;
        width: number;
        height: number;
    }[];
    responseEvidence?: {
        firstResponseStatus: "visible" | "not-recorded" | "unclear";
        firstResponse: string | null;
        correctedResponse: string | null;
        marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
    } | undefined;
    parts?: {
        prompt: string;
        answer: string;
        reference: string;
        judgment: "unknown" | "blank" | "correct" | "wrong" | "partial";
        responseEvidence?: {
            firstResponseStatus: "visible" | "not-recorded" | "unclear";
            firstResponse: string | null;
            correctedResponse: string | null;
            marking?: "none" | "unclear" | "correct" | "wrong" | undefined;
        } | undefined;
    }[] | undefined;
}[]>;
//# sourceMappingURL=parser.d.ts.map