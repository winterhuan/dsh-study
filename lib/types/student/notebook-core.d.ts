import type { DatabaseSync } from 'node:sqlite';
import type { NotebookSourceRef } from './notebook-review-state.ts';
/** Minimal source shape persisted inside a subject notebook entry. */
export interface NotebookPersistedSource extends NotebookSourceRef {
    pageId: string;
    contentSha256: string;
    sentence?: string | undefined;
    excerpt?: string | undefined;
}
/** Minimal entry shape shared by all three subject notebooks. */
export interface NotebookEntryBase<Source extends NotebookPersistedSource = NotebookPersistedSource> {
    id: string;
    revision: number;
    normalized: string;
    sources: Source[];
    createdAt: number;
    updatedAt: number;
    category?: string | undefined;
}
/** Minimal normalized command shape handled by `BaseNotebookStore.command`. */
export type NotebookCommandBase<Source extends NotebookPersistedSource = NotebookPersistedSource> = {
    action: 'extract';
    bookId: string;
    lessonId?: string | undefined;
} | {
    action: 'list';
    bookId?: string | undefined;
    lessonId?: string | undefined;
    category?: string | undefined;
} | ({
    action: 'add';
    requestId: string;
    source: Source;
    category?: string | undefined;
} & Record<string, unknown>) | {
    action: 'add-batch';
    requestId: string;
    items: Array<{
        source: Source;
        category?: string | undefined;
    } & Record<string, unknown>>;
} | ({
    action: 'update';
    requestId: string;
    id: string;
    revision: number;
    category?: string | undefined;
} & Record<string, unknown>) | {
    action: 'remove';
    requestId: string;
    id: string;
    revision: number;
};
/** Configuration describing one SQLite-backed subject notebook table pair, validation, and error messages. */
export interface NotebookStoreConfig<Entry extends NotebookEntryBase<Source>, Command extends NotebookCommandBase<Source>, Source extends NotebookPersistedSource = Entry['sources'][number]> {
    entriesTable: string;
    receiptsTable: string;
    hasCategory: boolean;
    keyField: 'term' | 'title';
    editableFields: readonly string[];
    parseEntry(raw: unknown): Entry;
    parseCommand(raw: unknown): Command;
    validKey(raw: string): boolean;
    normalizeKey(raw: string): string;
    maxSourcesMessage?: string | undefined;
    messages: {
        extractHint: string;
        invalidKey: string;
        receiptConflict: string;
        maxEntries: string;
        missing: string;
        revisionConflict: string;
        categoryCollision?: string | undefined;
    };
}
/** Shared SQLite transaction, receipt idempotency, lookup, command dispatch, and CAS helpers for subject notebook stores. */
export declare class BaseNotebookStore<Entry extends NotebookEntryBase<Source>, Command extends NotebookCommandBase<Source>, Reply extends {
    entry?: Entry;
    entries?: Entry[];
    addedCount?: number;
    removed?: string;
}, Source extends NotebookPersistedSource = Entry['sources'][number]> {
    protected readonly db: DatabaseSync;
    protected readonly cfg: NotebookStoreConfig<Entry, Command, Source>;
    private readonly fields;
    private readonly sources;
    private readonly quote;
    constructor(db: DatabaseSync, cfg: NotebookStoreConfig<Entry, Command, Source>);
    private ensure;
    protected decode(row: Record<string, unknown>): Entry;
    /** List current entries, optionally limited to one textbook, lesson, or category. */
    list(owner: string, bookId?: string, lessonId?: string, category?: string): Entry[];
    /** Count total saved entries for one learner owner. */
    count(owner: string): number;
    /** Read exact entries in request order; missing or foreign entries are omitted. */
    byIds(owner: string, ids: readonly string[]): Entry[];
    /** Apply a validated notebook command atomically with an owner-scoped retry receipt. */
    command(owner: string, input: Command, now: number): Reply;
    private addItem;
    private updateItem;
    private mergeSource;
    private loadForCas;
    private saveEntry;
}
//# sourceMappingURL=notebook-core.d.ts.map