/** Relational textbook metadata; images and Markdown remain contained workspace files. */
import type { DatabaseSync } from 'node:sqlite';
/** Read a registered file without following symlinks outside the owning workspace. */
export declare function materialBytes(workspace: string, path: string): Buffer;
/** Asynchronously read a registered file without blocking the event loop or following symlinks.
 * @param workspace - Owning workspace directory.
 * @param path - Workspace-relative material file path.
 * @returns Contained file bytes up to 20 MB.
 */
export declare function materialBytesAsync(workspace: string, path: string): Promise<Buffer>;
/** Project existing textbook transport shapes from their entity tables. */
export declare class TextbookRecords {
    private readonly db;
    private readonly workspace;
    private readonly artifacts;
    /** Discard decoded artifacts after the owning database connection observes a change. */
    clearReadCache(): void;
    constructor(db: DatabaseSync, workspace: string);
    private saveArtifact;
    read(path: string): unknown;
    register(path: string, mediaType: string): string;
    write(path: string, raw: unknown): void;
}
//# sourceMappingURL=textbooks.d.ts.map