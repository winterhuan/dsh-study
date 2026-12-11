/** Textbook metadata records are SQLite projections. */
import type { DatabaseSync } from 'node:sqlite';
import { TextbookRecords } from './textbooks.ts';
/** Project textbook metadata records. */
export declare class StudentDocuments {
    readonly db: DatabaseSync;
    readonly textbooks: TextbookRecords;
    constructor(db: DatabaseSync, workspace: string);
    read(path: string): unknown;
    write(path: string, raw: unknown): void;
}
//# sourceMappingURL=documents.d.ts.map