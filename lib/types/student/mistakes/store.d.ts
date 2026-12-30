import { MistakeRows } from './rows.ts';
import type { DatabaseSync } from 'node:sqlite';
import { type Capture, type Mistake, type MistakeRow, type MistakeCommand, type SourcePage } from './schema.ts';
/** Source paths depend only on host-generated IDs, never filenames or labels. */
export declare const workbookPhotoPath: (id: string) => string;
/** Used only by the owning StudentRecordStore connection. */
export declare class MistakeStore {
    private readonly db;
    readonly workspace: string;
    private readonly owner;
    private readonly previews;
    readonly data: MistakeRows;
    constructor(db: DatabaseSync, workspace: string, owner?: () => string);
    private decode;
    row(key: string): MistakeRow | undefined;
    /** Retrieve confirmation metadata when an error is reinstated after regrading. */
    retained(id: string): Mistake | undefined;
    batch(id: string): Capture;
    questions(batchId?: string): Mistake[];
    /** Read current questions and revisions together for profile counts and practice eligibility. */
    questionsWithRevision(): Array<{
        question: Mistake;
        revision: number;
        questionId: string;
        answeredAt: number | null;
        equivalentRevisions?: number[];
    }>;
    private trackLinks;
    /** Only model submissions hash the question itself; human saves hash their complete command. */
    recognitionCandidates(batchId: string): {
        key: string;
        revision: number;
    }[];
    batches(): Capture[];
    changes(after: number): {
        rows: MistakeRow[];
        cursor: number;
        more: boolean;
    };
    /** One transaction covers the latest content and the retry receipt, never old content. */
    write(key: string, revision: number, operationId: string, input: unknown, change: () => Capture | Mistake | null): MistakeRow;
    /** The two sync rows and one historical answer are a single replayable write. */
    record(command: Extract<MistakeCommand, {
        action: 'record';
    }>): MistakeRow;
    /** Write a source-owned mistake projection inside the caller's existing SQLite transaction. */
    writeSourceInTransaction(key: string, operationId: string, input: unknown, value: Capture | Mistake | null, answerId?: string): MistakeRow;
    /** Close a reviewed intake or remove an empty one, checking current content in the write transaction.
     * @param command - Revision-checked close or empty cleanup request.
     * @returns The resulting current row, including the deletion marker for empty intakes.
     */
    endIntake(command: Extract<MistakeCommand, {
        action: 'finish' | 'clean-empty';
    }>): MistakeRow;
    path(batchId: string, pageId: string): string;
    image(batchId: string, pageId: string): {
        bytes: Buffer<ArrayBufferLike>;
        mediaType: "image/jpeg" | "image/png" | "image/webp";
    };
    /** Asynchronously read an intake original photo without blocking the event loop. */
    imageAsync(batchId: string, pageId: string): Promise<{
        bytes: Buffer<ArrayBufferLike>;
        mediaType: "image/jpeg" | "image/png" | "image/webp";
    }>;
    /** Share bounded, orientation-correct previews without persisting another source image.
     * @param batchId - Owning intake identity.
     * @param pageId - Retained source identity.
     * @param sha256 - Source digest observed by the reader.
     * @returns A WebP preview; missing or changed originals reject even on cache hits.
     */
    preview(batchId: string, pageId: string, sha256: string): Promise<Buffer>;
    /** Replace untouched recognition candidates and mark every page ready in the same transaction. */
    completeRecognition(batchId: string, requestId: string, candidates: Mistake[], previous: {
        key: string;
        revision: number;
    }[]): void;
    private assertUploadAllowed;
    /** Photo bytes are durable before their metadata becomes visible; repeated uploads reuse their page. */
    upload(batchId: string, pageId: string, bytes: Buffer): Promise<MistakeRow>;
    /** Retain an independent source for a workbook or a linked mistake before publishing metadata. */
    retainPhoto(pageId: string, bytes: Buffer, mistakeBatch?: string): Promise<SourcePage>;
    private storePhoto;
    /** Prune metadata first; an interrupted file removal is retried on the next read. */
    cleanup(batchId: string, preloadedQuestions?: Mistake[]): void;
    /** Internal cleanup advances the cursor while preserving the client's last retry receipt. */
    private replace;
    recover(): void;
}
//# sourceMappingURL=store.d.ts.map