import type { DatabaseSync } from 'node:sqlite';
import type { MistakeRecord } from './schema.ts';
/** Read-only sync metadata belongs to the answer, outside the editable mistake form. */
export declare function mistakeRecord(db: DatabaseSync, key: string): MistakeRecord;
/** A single revision may be visible through multiple answers. Keep each sync cursor unique and the retry receipt intact. */
export declare function publishQuestionChange(db: DatabaseSync, entityId: string, change: 'links' | 'content' | 'progress', except?: string): void;
//# sourceMappingURL=projections.d.ts.map