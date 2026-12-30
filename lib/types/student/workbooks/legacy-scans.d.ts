/** Read-only v4 adapter, used before replacing the old workbook tables. */
import type { DatabaseSync } from 'node:sqlite';
import { type WorkbookPage } from './schema.ts';
export declare function legacyScans(db: DatabaseSync): WorkbookPage[];
//# sourceMappingURL=legacy-scans.d.ts.map