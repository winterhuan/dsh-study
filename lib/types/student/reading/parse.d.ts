/** Deterministic Markdown/TXT reading file parser, 5-genre balance analysis, and grade-tiered book-chat prompts. */
import type { ReadingEntry } from '../cadence/schema.ts';
import { type ReadingGenre, type ReadingGenreBalance } from './schema.ts';
/** Count readable Chinese characters (falling back to non-whitespace length for mixed/Latin text). */
export declare function countReadingChars(text: string): number;
/** Parsed candidate passage ready to persist in the private reading library. */
export interface ParsedImportPassage {
    title: string;
    content: string;
    chars: number;
    sourceLabel: string;
}
/** Parse one uploaded Markdown or plain-text file into one or multiple reading passages.
 * Splits multi-story collections separated by `## ` headings when at least 2 sections have >= 60 readable chars.
 */
export declare function parseImportedReadingFile(filename: string, rawText: string): ParsedImportPassage[];
/** Map a legacy ReadingEntry category into one of the five balanced reading genres. */
export declare function categoryToGenre(category: ReadingEntry['category'], title?: string): ReadingGenre;
/** Compute counts across all five genres and select the genre most needing balance. */
export declare function computeGenreBalance(entries: readonly Pick<ReadingEntry, 'category' | 'title'>[], explicitGenres?: readonly ReadingGenre[]): ReadingGenreBalance;
/** Build a grade-tiered 2-minute book/passage chat prompt that avoids exam-style drilling and collects good phrases. */
export declare function buildBookChatPrompt(title: string, genre: ReadingGenre, gradeText?: string, progress?: string | {
    currentPage: number;
    totalPages: number;
}): string;
/** Build a grade-tiered prompt to generate one short passage targeting an under-read genre. */
export declare function buildGenreReadingPrompt(genre: ReadingGenre, gradeText?: string): string;
//# sourceMappingURL=parse.d.ts.map