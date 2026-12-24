/** Additive SQLite storage for the extracurricular reading shelf (paper books) and private imported passage library. */
import type { DatabaseSync } from 'node:sqlite';
import { type ReadingGenre, type ReadingPassage, type ShelfBook } from './schema.ts';
import type { ParsedImportPassage } from './parse.ts';
/** Owner-scoped storage for physical reading shelf books and private electronic reading passages. */
export declare class ReadingStore {
    private readonly db;
    constructor(db: DatabaseSync);
    private listOwned;
    private getOwned;
    private insertOwned;
    private updateOwned;
    private removeOwned;
    /** List all books on the learner's extracurricular reading shelf, reading first then most recently updated. */
    listBooks(owner: string): ShelfBook[];
    /** Add a book to the reading shelf (deduplicating by catalogId or exact title). */
    addBook(owner: string, input: {
        title: string;
        author?: string;
        genre: ReadingGenre;
        totalPages: number;
        currentPage?: number;
        catalogId?: string;
        note?: string;
        now?: number;
    }): ShelfBook;
    /** Update reading progress on one shelf book and return both the updated book and delta pages read. */
    updateBookProgress(owner: string, id: string, currentPage: number, note?: string, now?: number): {
        book: ShelfBook;
        deltaPages: number;
    };
    /** Remove one book from the reading shelf. */
    removeBook(owner: string, id: string): boolean;
    /** List all imported/pasted passages in the learner's private reading library, newest first. */
    listPassages(owner: string): ReadingPassage[];
    /** Lightweight passage metadata for profile and cadence summaries without reading full passage bodies. */
    listPassageMeta(owner: string): Array<Pick<ReadingPassage, 'id' | 'genre' | 'readCount'>>;
    /** Import one or more parsed passages, deduplicating identical title+content pairs. */
    importPassages(owner: string, genre: ReadingGenre, items: readonly ParsedImportPassage[], now?: number): ReadingPassage[];
    /** Increment read count for one private reading library passage. */
    markPassageRead(owner: string, id: string, now?: number): ReadingPassage;
    /** Delete one private reading library passage. */
    removePassage(owner: string, id: string): boolean;
}
//# sourceMappingURL=store.d.ts.map