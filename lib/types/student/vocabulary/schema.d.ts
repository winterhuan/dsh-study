/** English vocabulary entries bound to reviewed textbook sources. */
import { z } from 'zod';
import type { ExtractedVocabularyCandidate } from './extract.ts';
/** A textbook page and the sentence a captured term came from. */
export declare const vocabularySourceSchema: z.ZodObject<{
    sentence: z.ZodOptional<z.ZodString>;
    bookId: z.ZodString;
    pageId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodOptional<z.ZodString>;
    contentSha256: z.ZodString;
}, z.core.$strict>;
/** Saved source metadata; it does not prove the term is still part of the page. */
export type VocabularySource = z.infer<typeof vocabularySourceSchema>;
/** One current term; repeated capture appends a source rather than creating another entry. */
export declare const vocabularyEntrySchema: z.ZodObject<{
    term: z.ZodString;
    normalized: z.ZodString;
    reading: z.ZodDefault<z.ZodString>;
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
/** A captured term, its optional reading and meaning, and every retained source. */
export type VocabularyEntry = z.infer<typeof vocabularyEntrySchema>;
/** Validated notebook read or mutation; mutations carry a retry identity. */
export declare const vocabularyCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"extract">;
    bookId: z.ZodString;
    lessonId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"list">;
    bookId: z.ZodOptional<z.ZodString>;
    lessonId: z.ZodOptional<z.ZodString>;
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
    reading: z.ZodOptional<z.ZodString>;
    meaning: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
    term: z.ZodString;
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
        reading: z.ZodOptional<z.ZodString>;
        meaning: z.ZodOptional<z.ZodString>;
        note: z.ZodOptional<z.ZodString>;
        term: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"update">;
    requestId: z.ZodString;
    id: z.ZodString;
    revision: z.ZodNumber;
    reading: z.ZodOptional<z.ZodString>;
    meaning: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"remove">;
    requestId: z.ZodString;
    id: z.ZodString;
    revision: z.ZodNumber;
}, z.core.$strict>], "action">;
/** Notebook command; every mutation is idempotent by request identity. */
export type VocabularyCommand = z.infer<typeof vocabularyCommandSchema>;
/** Bounded notebook reply; list returns entries and mutations return one entry or a deletion. */
export interface VocabularyReply {
    entries?: VocabularyEntry[];
    entry?: VocabularyEntry;
    removed?: string;
    candidates?: ExtractedVocabularyCandidate[];
    addedCount?: number;
}
/** Review mode selected when starting conversational English vocabulary practice. */
export declare const englishWordReviewModeSchema: z.ZodEnum<{
    "listen-phonics": "listen-phonics";
    spell: "spell";
    context: "context";
}>;
/** One English vocabulary review mode. */
export type EnglishWordReviewMode = z.infer<typeof englishWordReviewModeSchema>;
/** Normalize case, apostrophes, hyphens and repeated spaces for one stable entry. */
export declare function normalizeVocabularyTerm(term: string): string;
/** Accept one to four plain English words, allowing apostrophes and hyphens. */
export declare function validVocabularyTerm(term: string): boolean;
//# sourceMappingURL=schema.d.ts.map