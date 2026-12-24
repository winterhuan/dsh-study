/** Protected vocabulary entries and retry receipts owned by one workspace record database. */
import type { DatabaseSync } from 'node:sqlite';
import { BaseNotebookStore } from '../notebook-core.ts';
import { type VocabularyCommand, type VocabularyEntry, type VocabularyReply } from './schema.ts';
/** One current value per normalized term; mutations are idempotent by request identity. */
export declare class VocabularyStore extends BaseNotebookStore<VocabularyEntry, VocabularyCommand, VocabularyReply> {
    constructor(db: DatabaseSync);
}
//# sourceMappingURL=store.d.ts.map