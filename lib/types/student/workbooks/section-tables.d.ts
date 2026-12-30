import type { DatabaseSync } from 'node:sqlite';
/** Available before the shared activity schema is used, including in a fresh workspace. */
export declare function ensureSections(db: DatabaseSync): void;
/** A question has one transcription slot and may refer to other scans for context. */
export declare function ensureQuestionMaterials(db: DatabaseSync): void;
/** A scan is an intake receipt. It has no foreign key to a section or activity. */
export declare function createWorkbookTables(db: DatabaseSync): void;
//# sourceMappingURL=section-tables.d.ts.map