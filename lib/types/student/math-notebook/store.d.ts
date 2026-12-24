/** Protected math formula and method notebook entries stored separately from language wordbooks. */
import type { DatabaseSync } from 'node:sqlite';
import { BaseNotebookStore } from '../notebook-core.ts';
import { type MathNotebookCommand, type MathNotebookEntry, type MathNotebookReply } from './schema.ts';
/** One current math notebook entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
export declare class MathNotebookStore extends BaseNotebookStore<MathNotebookEntry, MathNotebookReply> {
    constructor(db: DatabaseSync);
    /** Apply a validated mutation atomically with an owner-scoped retry receipt. */
    command(owner: string, input: MathNotebookCommand, now: number): MathNotebookReply;
    private add;
    private update;
    private mergeSource;
}
//# sourceMappingURL=store.d.ts.map