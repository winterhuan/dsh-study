import type { DatabaseSync } from 'node:sqlite';
import { type KnowledgePoint } from './point.ts';
import type { KnowledgeBook, KnowledgeIndex } from './schema.ts';
/** One learner-scoped identity shared by textbook concepts and workbook questions. */
export declare class KnowledgePointCatalog {
    private readonly db;
    constructor(db: DatabaseSync);
    find(owner: string, subject: KnowledgePoint['subject'], value: string): KnowledgePoint | undefined;
    get(owner: string, id: string): KnowledgePoint | undefined;
    getOrCreate(owner: string, subject: KnowledgePoint['subject'], value: string): KnowledgePoint;
    /** Link each textbook description to the same point across edits, including a rename. */
    registerTextbookIndex(owner: string, subject: KnowledgePoint['subject'], index: KnowledgeIndex): void;
    /** Keep the reviewed source text separate from the learner's edits to a shared point. */
    refreshSources(owner: string, bookId: string): void;
    /** Only the currently reviewed textbook contributes source links to the profile. */
    sources(owner: string, books: KnowledgeBook[]): Map<string, {
        id: string;
        subject: "chinese" | "math" | "english";
        name: string;
    }>;
    prerequisites(owner: string, book: string): NonNullable<KnowledgeBook['prerequisites']>;
    textbookPoint(owner: string, bookId: string, conceptId: string): string | undefined;
}
//# sourceMappingURL=catalog.d.ts.map