import type { DatabaseSync } from 'node:sqlite';
import { type Textbook, type TextbookPage } from '../textbooks/schema.ts';
/** Convert the old metadata columns and file references without consulting the workspace. */
export declare function ensureTextbookMetadata(db: DatabaseSync): void;
/** Replace an optional organization task in the same transaction as the book. */
export declare function saveOrganization(db: DatabaseSync, book: Textbook): void;
/** Project one book and its current organization task. */
export declare function readBook(db: DatabaseSync, id: string): Textbook | undefined;
/** Retain the original upload descriptor separately from mutable proofreading data. */
export declare function savePageMetadata(db: DatabaseSync, page: TextbookPage): void;
/** Assemble editable page data without reading the original image. */
export declare function readTextbookPage(db: DatabaseSync, bookId: string, id: string): TextbookPage | undefined;
//# sourceMappingURL=textbook-metadata.d.ts.map