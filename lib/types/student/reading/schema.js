/** Extracurricular reading shelf (paper books), private imported passage library, and 5-genre balance schemas. */
import { z } from 'zod';
const idStr = z.string().regex(/^[a-zA-Z0-9_:-]{1,120}$/u);
const dateStr = z.string().date();
/** Five balanced primary Chinese reading genres to prevent single-genre reading bias. */
export const readingGenreSchema = z.enum(['story', 'science', 'fable', 'poem', 'info']);
/** Ordered list of all five reading genres. */
export const READING_GENRES = ['story', 'science', 'fable', 'poem', 'info'];
/** One whole physical/paper book tracked on the learner's reading shelf. */
export const shelfBookSchema = z.object({
    id: idStr,
    title: z.string().trim().min(1).max(200),
    author: z.string().trim().max(120).default(''),
    genre: readingGenreSchema,
    totalPages: z.number().int().min(1).max(5000),
    currentPage: z.number().int().min(0).max(5000),
    charsPerPage: z.number().int().min(50).max(2000).default(220),
    status: z.enum(['reading', 'finished']),
    catalogId: z.string().max(120).optional(),
    note: z.string().trim().max(500).default(''),
    startedAt: z.number().int().positive(),
    finishedAt: z.number().int().positive().nullable(),
    updatedAt: z.number().int().positive(),
}).strict();
/** One private reading passage imported from Markdown/TXT or pasted by a parent. */
export const readingPassageSchema = z.object({
    id: idStr,
    title: z.string().trim().min(1).max(200),
    author: z.string().trim().max(120).default(''),
    genre: readingGenreSchema,
    sourceLabel: z.string().trim().max(200).default(''),
    content: z.string().trim().min(1).max(20_000),
    chars: z.number().int().min(1).max(200_000),
    readCount: z.number().int().min(0).max(10_000),
    lastReadAt: z.number().int().positive().nullable(),
    createdAt: z.number().int().positive(),
    updatedAt: z.number().int().positive(),
}).strict();
/** One raw uploaded text/Markdown file payload for batch passage import. */
export const importedFileSchema = z.object({
    filename: z.string().trim().min(1).max(240),
    content: z.string().min(1).max(200_000),
}).strict();
/** Authorized mutations and reads for the extracurricular reading shelf and private passage library. */
export const readingCommandSchema = z.discriminatedUnion('action', [
    z.object({ action: z.literal('list') }).strict(),
    z.object({
        action: z.literal('add-book'),
        title: z.string().trim().min(1).max(200),
        author: z.string().trim().max(120).optional(),
        genre: readingGenreSchema,
        totalPages: z.number().int().min(1).max(5000),
        currentPage: z.number().int().min(0).max(5000).optional(),
        catalogId: z.string().trim().min(1).max(120).optional(),
        note: z.string().trim().max(500).optional(),
    }).strict(),
    z.object({
        action: z.literal('update-book-progress'),
        id: idStr,
        currentPage: z.number().int().min(0).max(5000),
        date: dateStr,
        note: z.string().trim().max(500).optional(),
    }).strict(),
    z.object({
        action: z.literal('remove-book'),
        id: idStr,
    }).strict(),
    z.object({
        action: z.literal('import-passages'),
        genre: readingGenreSchema,
        files: z.array(importedFileSchema).min(1).max(30),
    }).strict(),
    z.object({
        action: z.literal('mark-passage-read'),
        id: idStr,
        date: dateStr,
    }).strict(),
    z.object({
        action: z.literal('remove-passage'),
        id: idStr,
    }).strict(),
    z.object({
        action: z.literal('capture-word'),
        term: z.string().trim().min(1).max(60),
        category: z.enum(['char-read', 'char-write', 'word', 'polyphone', 'sentence']),
        passageTitle: z.string().trim().max(200).optional(),
    }).strict(),
]);
//# sourceMappingURL=schema.js.map