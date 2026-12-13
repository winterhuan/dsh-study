/** Protected math formula and method notebook entries stored separately from language wordbooks. */
import type { DatabaseSync } from 'node:sqlite';
import { type MathNotebookCategory, type MathNotebookCommand, type MathNotebookEntry, type MathNotebookReply } from './schema.ts';
/** One current math notebook entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
export declare class MathNotebookStore {
    private readonly db;
    constructor(db: DatabaseSync);
    private transaction;
    private decode;
    /** List current entries, optionally filtered by textbook, lesson or category. */
    list(owner: string, bookId?: string, lessonId?: string, category?: MathNotebookCategory): MathNotebookEntry[];
    /** Count total saved math notebook entries for one learner owner. */
    count(owner: string): number;
    /** Read exact entries in request order; missing or foreign entries are omitted. */
    byIds(owner: string, ids: readonly string[]): MathNotebookEntry[];
    /** Apply a validated mutation atomically with an owner-scoped retry receipt. */
    command(owner: string, input: MathNotebookCommand, now: number): MathNotebookReply;
    private addBatch;
    private add;
    private update;
    private remove;
    private mergeSource;
    private save;
}
//# sourceMappingURL=store.d.ts.map