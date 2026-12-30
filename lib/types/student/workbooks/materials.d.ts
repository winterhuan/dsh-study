import type { DatabaseSync } from 'node:sqlite';
import type { WorkbookMaterial } from './schema.ts';
/** Resolve current photos at read time. Missing originals cannot hide a question or its transcript. */
export declare function materialReader(db: DatabaseSync, owner: string): (id: string) => WorkbookMaterial[];
//# sourceMappingURL=materials.d.ts.map