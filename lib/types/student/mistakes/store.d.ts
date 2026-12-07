/** SQLite owns one current value per entity; deletion retains only a synchronization marker. */
import type { DatabaseSync } from 'node:sqlite';
import { type Capture, type Mistake, type MistakeRow } from './schema.ts';
/** Used only by the owning StudentRecordStore connection. */
export declare class MistakeStore {
    private readonly db;
    readonly workspace: string;
    constructor(db: DatabaseSync, workspace: string);
    private decode;
    row(key: string): MistakeRow | undefined;
    batch(id: string): Capture;
    questions(batchId?: string): Mistake[];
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
    path(batchId: string, pageId: string): string;
    image(batchId: string, pageId: string): {
        bytes: Buffer<ArrayBufferLike>;
        mediaType: "image/jpeg" | "image/png" | "image/webp";
    };
    /** Replace untouched recognition candidates and mark every page ready in the same transaction. */
    completeRecognition(batchId: string, requestId: string, candidates: Mistake[], previous: {
        key: string;
        revision: number;
    }[]): void;
    /** Photo bytes are durable before their metadata becomes visible; repeated uploads reuse their page. */
    upload(batchId: string, pageId: string, bytes: Buffer): Promise<MistakeRow>;
    /** Prune metadata first; an interrupted file removal is retried on the next read. */
    cleanup(batchId: string): void;
    /** Internal cleanup advances the cursor while preserving the client's last retry receipt. */
    private replace;
    recover(): void;
}
//# sourceMappingURL=store.d.ts.map