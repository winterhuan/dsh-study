import type { DatabaseSync } from 'node:sqlite';
import type { NotebookSourceRef } from './notebook-review-state.ts';
/** Minimal entry shape shared by all three subject notebooks. */
export interface NotebookEntryBase<Source extends NotebookSourceRef = NotebookSourceRef> {
    id: string;
    revision: number;
    normalized: string;
    sources: Source[];
    updatedAt: number;
    category?: string | undefined;
}
/** Configuration describing one SQLite-backed subject notebook table pair and error messages. */
export interface NotebookStoreConfig<Entry extends NotebookEntryBase> {
    entriesTable: string;
    receiptsTable: string;
    hasCategory: boolean;
    parseEntry(raw: unknown): Entry;
    messages: {
        extractHint: string;
        receiptConflict: string;
        maxEntries: string;
        missing: string;
        revisionConflict: string;
        categoryCollision?: string | undefined;
    };
}
/** Shared SQLite transaction, receipt idempotency, lookup, and CAS helpers for subject notebook stores. */
export declare class BaseNotebookStore<Entry extends NotebookEntryBase, Reply extends {
    entry?: Entry;
    entries?: Entry[];
    addedCount?: number;
    removed?: string;
}> {
    protected readonly db: DatabaseSync;
    protected readonly cfg: NotebookStoreConfig<Entry>;
    constructor(db: DatabaseSync, cfg: NotebookStoreConfig<Entry>);
    protected transaction<T>(operation: () => T): T;
    protected decode(row: Record<string, unknown>): Entry;
    /** List current entries, optionally limited to one textbook, lesson, or category. */
    list(owner: string, bookId?: string, lessonId?: string, category?: string): Entry[];
    /** Count total saved entries for one learner owner. */
    count(owner: string): number;
    /** Read exact entries in request order; missing or foreign entries are omitted. */
    byIds(owner: string, ids: readonly string[]): Entry[];
    protected withReceipt(owner: string, requestId: string, request: unknown, execute: () => Reply): Reply;
    protected loadForCas(owner: string, id: string, revision: number): Entry;
    protected findByNormalized(owner: string, normalized: string, category?: string): Entry | undefined;
    protected assertCategoryAvailable(owner: string, nextCategory: string, normalized: string, excludeId: string): void;
    protected assertBelowLimit(owner: string): void;
    protected insertEntry(owner: string, entry: Entry): void;
    protected saveEntry(owner: string, entry: Entry): void;
    protected removeEntry(owner: string, id: string, revision: number): Reply;
    protected static entryId(parts: readonly unknown[]): string;
}
//# sourceMappingURL=notebook-core.d.ts.map