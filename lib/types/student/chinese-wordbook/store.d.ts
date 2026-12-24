/** Protected Chinese wordbook entries and retry receipts stored separately from English vocabulary. */
import type { DatabaseSync } from 'node:sqlite';
import { BaseNotebookStore } from '../notebook-core.ts';
import { type ChineseWordCommand, type ChineseWordEntry, type ChineseWordReply } from './schema.ts';
/** One current entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
export declare class ChineseWordbookStore extends BaseNotebookStore<ChineseWordEntry, ChineseWordReply> {
    constructor(db: DatabaseSync);
    /** Apply a validated mutation atomically with an owner-scoped retry receipt. */
    command(owner: string, input: ChineseWordCommand, now: number): ChineseWordReply;
    private add;
    private update;
    private mergeSource;
}
//# sourceMappingURL=store.d.ts.map