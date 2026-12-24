/** Chinese wordbook entries bound to reviewed textbook sources and isolated from English vocabulary. */
import { z } from 'zod';
import type { ExtractedChineseWordCandidate } from './extract.ts';
/** Five primary-Chinese accumulation categories. */
export declare const chineseWordCategorySchema: z.ZodEnum<{
    "char-read": "char-read";
    "char-write": "char-write";
    word: "word";
    polyphone: "polyphone";
    sentence: "sentence";
}>;
/** One supported Chinese wordbook entry category. */
export type ChineseWordCategory = z.infer<typeof chineseWordCategorySchema>;
/** Three conversational review modes tailored to Chinese wordbook entries. */
export declare const chineseWordReviewModeSchema: z.ZodEnum<{
    sentence: "sentence";
    recognize: "recognize";
    dictate: "dictate";
}>;
/** Conversational review mode for a Chinese wordbook batch. */
export type ChineseWordReviewMode = z.infer<typeof chineseWordReviewModeSchema>;
/** A confirmed Chinese textbook page and source sentence where an entry originated. */
export declare const chineseWordSourceSchema: z.ZodObject<{
    sentence: z.ZodOptional<z.ZodString>;
    bookId: z.ZodString;
    pageId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodOptional<z.ZodString>;
    contentSha256: z.ZodString;
}, z.core.$strict>;
/** Saved source metadata; does not guarantee the textbook page stayed unchanged. */
export type ChineseWordSource = z.infer<typeof chineseWordSourceSchema>;
/** One current Chinese wordbook entry; repeated capture merges sources without duplicating. */
export declare const chineseWordEntrySchema: z.ZodObject<{
    term: z.ZodString;
    normalized: z.ZodString;
    category: z.ZodEnum<{
        "char-read": "char-read";
        "char-write": "char-write";
        word: "word";
        polyphone: "polyphone";
        sentence: "sentence";
    }>;
    pinyin: z.ZodDefault<z.ZodString>;
    meaning: z.ZodDefault<z.ZodString>;
    note: z.ZodDefault<z.ZodString>;
    sources: z.ZodArray<z.ZodObject<{
        sentence: z.ZodOptional<z.ZodString>;
        bookId: z.ZodString;
        pageId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodOptional<z.ZodString>;
        contentSha256: z.ZodString;
    }, z.core.$strict>>;
    id: z.ZodString;
    revision: z.ZodNumber;
    createdAt: z.ZodNumber;
    updatedAt: z.ZodNumber;
}, z.core.$strict>;
/** A captured Chinese character, word, polyphone or memorable sentence with traceable sources. */
export type ChineseWordEntry = z.infer<typeof chineseWordEntrySchema>;
/** Validated Chinese wordbook read or idempotent mutation command. */
export declare const chineseWordCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"extract">;
    bookId: z.ZodString;
    lessonId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"list">;
    bookId: z.ZodOptional<z.ZodString>;
    lessonId: z.ZodOptional<z.ZodString>;
    category: z.ZodOptional<z.ZodEnum<{
        "char-read": "char-read";
        "char-write": "char-write";
        word: "word";
        polyphone: "polyphone";
        sentence: "sentence";
    }>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"add">;
    requestId: z.ZodString;
    source: z.ZodObject<{
        sentence: z.ZodOptional<z.ZodString>;
        bookId: z.ZodString;
        pageId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodOptional<z.ZodString>;
        contentSha256: z.ZodString;
    }, z.core.$strict>;
    pinyin: z.ZodOptional<z.ZodString>;
    meaning: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
    term: z.ZodString;
    category: z.ZodEnum<{
        "char-read": "char-read";
        "char-write": "char-write";
        word: "word";
        polyphone: "polyphone";
        sentence: "sentence";
    }>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"add-batch">;
    requestId: z.ZodString;
    items: z.ZodArray<z.ZodObject<{
        source: z.ZodObject<{
            sentence: z.ZodOptional<z.ZodString>;
            bookId: z.ZodString;
            pageId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodOptional<z.ZodString>;
            contentSha256: z.ZodString;
        }, z.core.$strict>;
        pinyin: z.ZodOptional<z.ZodString>;
        meaning: z.ZodOptional<z.ZodString>;
        note: z.ZodOptional<z.ZodString>;
        term: z.ZodString;
        category: z.ZodEnum<{
            "char-read": "char-read";
            "char-write": "char-write";
            word: "word";
            polyphone: "polyphone";
            sentence: "sentence";
        }>;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"update">;
    requestId: z.ZodString;
    id: z.ZodString;
    revision: z.ZodNumber;
    pinyin: z.ZodOptional<z.ZodString>;
    meaning: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
    category: z.ZodOptional<z.ZodEnum<{
        "char-read": "char-read";
        "char-write": "char-write";
        word: "word";
        polyphone: "polyphone";
        sentence: "sentence";
    }>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"remove">;
    requestId: z.ZodString;
    id: z.ZodString;
    revision: z.ZodNumber;
}, z.core.$strict>], "action">;
/** Chinese wordbook command accepted by the Student Host. */
export type ChineseWordCommand = z.infer<typeof chineseWordCommandSchema>;
/** Bounded Chinese wordbook reply. */
export interface ChineseWordReply {
    entries?: ChineseWordEntry[];
    entry?: ChineseWordEntry;
    removed?: string;
    candidates?: ExtractedChineseWordCandidate[];
    addedCount?: number;
}
/** Normalize Unicode composition and repeated spaces while preserving Chinese punctuation. */
export declare function normalizeChineseTerm(term: string): string;
/** Accept 1–60 non-control characters containing at least one CJK ideograph. */
export declare function validChineseTerm(term: string): boolean;
/** Infer a sensible default category when capturing a highlighted span from a Chinese passage. */
export declare function inferChineseWordCategory(term: string): ChineseWordCategory;
//# sourceMappingURL=schema.d.ts.map