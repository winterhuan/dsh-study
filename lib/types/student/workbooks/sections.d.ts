import type { DatabaseSync, SQLOutputValue } from 'node:sqlite';
import type { Workbook, WorkbookAssignment, WorkbookPage, WorkbookSection } from './schema.ts';
type Row = Record<string, SQLOutputValue>;
export declare function readScope(row: Row, lessons: string[]): WorkbookAssignment;
/** Scope identity is the verified set of chapter IDs, not a scan title or page number. */
export declare function resolveSection(db: DatabaseSync, book: Workbook, page: WorkbookPage, index: number): string;
export declare function listSections(db: DatabaseSync, owner: string): WorkbookSection[];
export {};
//# sourceMappingURL=sections.d.ts.map