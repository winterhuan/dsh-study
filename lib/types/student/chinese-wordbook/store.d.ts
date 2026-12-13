/** Protected Chinese wordbook entries and retry receipts stored separately from English vocabulary. */
import type { DatabaseSync } from 'node:sqlite';
import { type ChineseWordCategory, type ChineseWordCommand, type ChineseWordEntry, type ChineseWordReply } from './schema.ts';
/** One current entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
export declare class ChineseWordbookStore {
    private readonly db;
    constructor(db: DatabaseSync);
    private transaction;
    private decode;
    /** List current entries, optionally filtered by textbook, lesson or category. */
    list(owner: string, bookId?: string, lessonId?: string, category?: ChineseWordCategory): ChineseWordEntry[];
    /** Count total saved Chinese wordbook entries for one learner owner. */
    count(owner: string): number;
    /** Read exact entries in request order; missing or foreign entries are omitted. */
    byIds(owner: string, ids: readonly string[]): ChineseWordEntry[];
    /** Apply a validated mutation atomically with an owner-scoped retry receipt. */
    command(owner: string, input: ChineseWordCommand, now: number): ChineseWordReply;
    private addBatch;
    private add;
    private update;
    private remove;
    private save;
    private mergeSource;
}
//# sourceMappingURL=store.d.ts.map