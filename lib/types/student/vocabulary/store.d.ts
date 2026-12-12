/** Protected vocabulary entries and retry receipts owned by one workspace record database. */
import type { DatabaseSync } from 'node:sqlite';
import { type VocabularyCommand, type VocabularyEntry, type VocabularyReply } from './schema.ts';
/** One current value per normalized term; mutations are idempotent by request identity. */
export declare class VocabularyStore {
    private readonly db;
    constructor(db: DatabaseSync);
    private transaction;
    private decode;
    /** List current entries, optionally limited to one textbook or lesson. */
    list(owner: string, bookId?: string, lessonId?: string): VocabularyEntry[];
    count(owner: string): number;
    /** Read exact entries in request order; missing or foreign entries are omitted. */
    byIds(owner: string, ids: readonly string[]): VocabularyEntry[];
    /** Apply a validated mutation atomically with an owner-scoped retry receipt. */
    command(owner: string, input: VocabularyCommand, now: number): VocabularyReply;
    private addBatch;
    private add;
    private update;
    private remove;
    private save;
    private mergeSource;
}
//# sourceMappingURL=store.d.ts.map