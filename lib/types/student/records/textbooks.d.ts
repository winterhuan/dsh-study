/** Relational textbook metadata; images and Markdown remain contained workspace files. */
import type { DatabaseSync } from 'node:sqlite';
/** Read a registered file without following symlinks outside the owning workspace. */
export declare function materialBytes(workspace: string, path: string): Buffer;
/** Project existing textbook transport shapes from their entity tables. */
export declare class TextbookRecords {
    private readonly db;
    private readonly workspace;
    private readonly artifacts;
    /** Discard decoded artifacts after the owning database connection observes a change. */
    clearReadCache(): void;
    constructor(db: DatabaseSync, workspace: string);
    read(path: string): unknown;
    register(path: string, mediaType: string): string;
    write(path: string, raw: unknown): void;
}
//# sourceMappingURL=textbooks.d.ts.map