/** Math formula and method notebook entries bound to reviewed textbook sources. */
import { z } from 'zod';
import type { ExtractedMathNotebookCandidate } from './extract.ts';
/** Four primary-math notebook entry categories. */
export declare const mathNotebookCategorySchema: z.ZodEnum<{
    unit: "unit";
    formula: "formula";
    method: "method";
    pitfall: "pitfall";
}>;
/** One supported math notebook entry category. */
export type MathNotebookCategory = z.infer<typeof mathNotebookCategorySchema>;
/** Three conversational review modes tailored to math notebook entries. */
export declare const mathNotebookReviewModeSchema: z.ZodEnum<{
    recall: "recall";
    flaw: "flaw";
    apply: "apply";
}>;
/** Conversational review mode for a math notebook batch. */
export type MathNotebookReviewMode = z.infer<typeof mathNotebookReviewModeSchema>;
/** A confirmed math textbook page and optional source excerpt where an entry originated. */
export declare const mathNotebookSourceSchema: z.ZodObject<{
    bookId: z.ZodString;
    pageId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodOptional<z.ZodString>;
    contentSha256: z.ZodString;
    excerpt: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Saved source metadata; does not guarantee the textbook page stayed unchanged. */
export type MathNotebookSource = z.infer<typeof mathNotebookSourceSchema>;
/** One current math notebook entry; repeated capture merges sources without duplicating. */
export declare const mathNotebookEntrySchema: z.ZodObject<{
    id: z.ZodString;
    revision: z.ZodNumber;
    title: z.ZodString;
    normalized: z.ZodString;
    category: z.ZodEnum<{
        unit: "unit";
        formula: "formula";
        method: "method";
        pitfall: "pitfall";
    }>;
    expression: z.ZodDefault<z.ZodString>;
    example: z.ZodDefault<z.ZodString>;
    note: z.ZodDefault<z.ZodString>;
    sources: z.ZodArray<z.ZodObject<{
        bookId: z.ZodString;
        pageId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodOptional<z.ZodString>;
        contentSha256: z.ZodString;
        excerpt: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    createdAt: z.ZodNumber;
    updatedAt: z.ZodNumber;
}, z.core.$strict>;
/** A captured math formula, unit conversion, solving method or pitfall reminder with traceable sources. */
export type MathNotebookEntry = z.infer<typeof mathNotebookEntrySchema>;
/** Validated math notebook read or idempotent mutation command. */
export declare const mathNotebookCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"extract">;
    bookId: z.ZodString;
    lessonId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"list">;
    bookId: z.ZodOptional<z.ZodString>;
    lessonId: z.ZodOptional<z.ZodString>;
    category: z.ZodOptional<z.ZodEnum<{
        unit: "unit";
        formula: "formula";
        method: "method";
        pitfall: "pitfall";
    }>>;
}, z.core.$strict>, z.ZodObject<{
    title: z.ZodString;
    category: z.ZodEnum<{
        unit: "unit";
        formula: "formula";
        method: "method";
        pitfall: "pitfall";
    }>;
    expression: z.ZodOptional<z.ZodString>;
    example: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
    source: z.ZodObject<{
        bookId: z.ZodString;
        pageId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodOptional<z.ZodString>;
        contentSha256: z.ZodString;
        excerpt: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>;
    action: z.ZodLiteral<"add">;
    requestId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"add-batch">;
    requestId: z.ZodString;
    items: z.ZodArray<z.ZodObject<{
        title: z.ZodString;
        category: z.ZodEnum<{
            unit: "unit";
            formula: "formula";
            method: "method";
            pitfall: "pitfall";
        }>;
        expression: z.ZodOptional<z.ZodString>;
        example: z.ZodOptional<z.ZodString>;
        note: z.ZodOptional<z.ZodString>;
        source: z.ZodObject<{
            bookId: z.ZodString;
            pageId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodOptional<z.ZodString>;
            contentSha256: z.ZodString;
            excerpt: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"update">;
    requestId: z.ZodString;
    id: z.ZodString;
    revision: z.ZodNumber;
    category: z.ZodOptional<z.ZodEnum<{
        unit: "unit";
        formula: "formula";
        method: "method";
        pitfall: "pitfall";
    }>>;
    expression: z.ZodOptional<z.ZodString>;
    example: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"remove">;
    requestId: z.ZodString;
    id: z.ZodString;
    revision: z.ZodNumber;
}, z.core.$strict>], "action">;
/** Math notebook command accepted by the Student Host. */
export type MathNotebookCommand = z.infer<typeof mathNotebookCommandSchema>;
/** Bounded math notebook reply. */
export interface MathNotebookReply {
    entries?: MathNotebookEntry[];
    entry?: MathNotebookEntry;
    removed?: string;
    candidates?: ExtractedMathNotebookCandidate[];
    addedCount?: number;
}
/** Normalize Unicode composition, case and repeated spaces for deduplication. */
export declare function normalizeMathNotebookTitle(title: string): string;
/** Accept 1–80 non-control characters containing at least one letter, digit or CJK ideograph. */
export declare function validMathNotebookTitle(title: string): boolean;
/** Infer a default math notebook category from selected textbook text. */
export declare function inferMathNotebookCategory(text: string): MathNotebookCategory;
//# sourceMappingURL=schema.d.ts.map