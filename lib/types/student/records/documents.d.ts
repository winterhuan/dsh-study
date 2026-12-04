/** Textbook metadata and the existing optional learner profile are SQLite projections. */
import type { DatabaseSync } from 'node:sqlite';
import { TextbookRecords } from './textbooks.ts';
/** Project only textbook records and the retained learner profile. */
export declare class StudentDocuments {
    readonly db: DatabaseSync;
    private readonly workspace;
    readonly textbooks: TextbookRecords;
    constructor(db: DatabaseSync, workspace: string);
    read(path: string): unknown;
    write(path: string, raw: unknown): void;
}
//# sourceMappingURL=documents.d.ts.map