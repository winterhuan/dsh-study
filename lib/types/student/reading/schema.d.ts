/** Extracurricular reading shelf (paper books), private imported passage library, and 5-genre balance schemas. */
import { z } from 'zod';
/** Five balanced primary Chinese reading genres to prevent single-genre reading bias. */
export declare const readingGenreSchema: z.ZodEnum<{
    info: "info";
    story: "story";
    science: "science";
    fable: "fable";
    poem: "poem";
}>;
/** Five balanced primary Chinese reading genre keys. */
export type ReadingGenre = z.infer<typeof readingGenreSchema>;
/** Ordered list of all five reading genres. */
export declare const READING_GENRES: readonly ReadingGenre[];
/** One whole physical/paper book tracked on the learner's reading shelf. */
export declare const shelfBookSchema: z.ZodObject<{
    id: z.ZodString;
    title: z.ZodString;
    author: z.ZodDefault<z.ZodString>;
    genre: z.ZodEnum<{
        info: "info";
        story: "story";
        science: "science";
        fable: "fable";
        poem: "poem";
    }>;
    totalPages: z.ZodNumber;
    currentPage: z.ZodNumber;
    charsPerPage: z.ZodDefault<z.ZodNumber>;
    status: z.ZodEnum<{
        reading: "reading";
        finished: "finished";
    }>;
    catalogId: z.ZodOptional<z.ZodString>;
    note: z.ZodDefault<z.ZodString>;
    startedAt: z.ZodNumber;
    finishedAt: z.ZodNullable<z.ZodNumber>;
    updatedAt: z.ZodNumber;
}, z.core.$strict>;
/** Persisted physical book on the learner's reading shelf. */
export type ShelfBook = z.infer<typeof shelfBookSchema>;
/** One private reading passage imported from Markdown/TXT or pasted by a parent. */
export declare const readingPassageSchema: z.ZodObject<{
    id: z.ZodString;
    title: z.ZodString;
    author: z.ZodDefault<z.ZodString>;
    genre: z.ZodEnum<{
        info: "info";
        story: "story";
        science: "science";
        fable: "fable";
        poem: "poem";
    }>;
    sourceLabel: z.ZodDefault<z.ZodString>;
    content: z.ZodString;
    chars: z.ZodNumber;
    readCount: z.ZodNumber;
    lastReadAt: z.ZodNullable<z.ZodNumber>;
    createdAt: z.ZodNumber;
    updatedAt: z.ZodNumber;
}, z.core.$strict>;
/** Persisted passage inside the learner's private reading library. */
export type ReadingPassage = z.infer<typeof readingPassageSchema>;
/** One curated grade-aligned recommended book (e.g., Happy Reading Bar). */
export interface RecommendedBook {
    catalogId: string;
    title: string;
    author: string;
    genre: ReadingGenre;
    gradeMin: number;
    gradeMax: number;
    estimatedPages: number;
    blurb: string;
    series: string;
}
/** One raw uploaded text/Markdown file payload for batch passage import. */
export declare const importedFileSchema: z.ZodObject<{
    filename: z.ZodString;
    content: z.ZodString;
}, z.core.$strict>;
/** Authorized mutations and reads for the extracurricular reading shelf and private passage library. */
export declare const readingCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"list">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"add-book">;
    title: z.ZodString;
    author: z.ZodOptional<z.ZodString>;
    genre: z.ZodEnum<{
        info: "info";
        story: "story";
        science: "science";
        fable: "fable";
        poem: "poem";
    }>;
    totalPages: z.ZodNumber;
    currentPage: z.ZodOptional<z.ZodNumber>;
    catalogId: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"update-book-progress">;
    id: z.ZodString;
    currentPage: z.ZodNumber;
    date: z.ZodString;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"remove-book">;
    id: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"import-passages">;
    genre: z.ZodEnum<{
        info: "info";
        story: "story";
        science: "science";
        fable: "fable";
        poem: "poem";
    }>;
    files: z.ZodArray<z.ZodObject<{
        filename: z.ZodString;
        content: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"mark-passage-read">;
    id: z.ZodString;
    date: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"remove-passage">;
    id: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"capture-word">;
    term: z.ZodString;
    category: z.ZodEnum<{
        "char-read": "char-read";
        "char-write": "char-write";
        word: "word";
        polyphone: "polyphone";
        sentence: "sentence";
    }>;
    passageTitle: z.ZodOptional<z.ZodString>;
}, z.core.$strict>], "action">;
/** Validated reading library command. */
export type ReadingCommand = z.infer<typeof readingCommandSchema>;
/** Counts across the five balanced reading genres and the genre most needing attention. */
export interface ReadingGenreBalance {
    counts: Record<ReadingGenre, number>;
    leastReadGenre: ReadingGenre;
}
/** Response returned by `student.reading(...)`. */
export interface ReadingReply {
    books: ShelfBook[];
    passages: ReadingPassage[];
    recommendations: RecommendedBook[];
    importedCount?: number;
    updatedBook?: ShelfBook;
    updatedPassage?: ReadingPassage;
}
//# sourceMappingURL=schema.d.ts.map