/** Additive SQLite records leave legacy pages, photos and confirmed attempts intact. */
import type { DatabaseSync } from 'node:sqlite';
import { type WorkbookIntake, type WorkbookJob, type WorkbookProblem, type WorkbookRecapture } from './intake-schema.ts';
import type { WorkbookPage } from './schema.ts';
import type { WorkbookRows } from './rows.ts';
/** Intake metadata uses page-local revisions and the existing workspace transaction queue. */
export declare class WorkbookIntakeStore {
    private readonly db;
    private readonly rows;
    private readonly records;
    private readonly migrated;
    constructor(db: DatabaseSync, rows: WorkbookRows);
    private authorize;
    /** Resolve a workbook only through its learner-and-term owner. */
    workbook(owner: string, workbookId: string): {
        id: string;
        title: string;
        bookId: string;
        subject: "chinese" | "math" | "english";
        archived: boolean;
    };
    /** Backfill stable capture identities without inventing legacy timestamps or altering page bodies. */
    migrate(owner: string, workbookId: string, preloadedPages?: WorkbookPage[]): WorkbookPage[];
    /** One request identity cannot be reused for a different upload. */
    requested(owner: string, workbookId: string, request: string): {
        id: string;
        workbookId: string;
        pageId: string;
        photoId: string;
        batchId: string;
        captureSeq: number;
        uploadedAt: number | null;
        deviceRequestId: string | null;
        sha256: string;
        role: "key" | "work";
        recaptureId?: string | undefined;
        derivedFrom?: string | undefined;
        crop?: "left" | "top" | "bottom" | "right" | undefined;
    } | undefined;
    /** Open phone-facing requests are durable until a matching upload is accepted. */
    recaptures(owner: string, workbookId?: string): WorkbookRecapture[];
    recapture(owner: string, workbookId: string, id: string): WorkbookRecapture;
    /** Resolve a task only after the exact workbook upload has been retained. */
    resolveRecapture(owner: string, workbookId: string, id: string): void;
    split(sourcePage: string): {
        sourceRevision: number;
        leftPage: string;
        rightPage: string;
        axis: "horizontal" | "vertical";
    } | undefined;
    saveSplit(sourcePage: string, sourceRevision: number, leftPage: string, rightPage: string, axis: 'horizontal' | 'vertical'): void;
    /** Derived crops keep the original upload asset addressable and identify their source. */
    captureDerived(owner: string, page: WorkbookPage, sourcePage: string, crop: 'left' | 'right' | 'top' | 'bottom'): void;
    /** Create one task per missing printed page, or one replacement task per referenced page. */
    createRecaptures(owner: string, workbookId: string, reason: WorkbookRecapture['reason'], pageIds: string[], detail: string, pages: WorkbookPage[]): WorkbookRecapture[];
    /** Register an original only after its bytes have been durably retained. */
    capture(owner: string, page: WorkbookPage, input: {
        batchId?: string | undefined;
        requestId?: string | undefined;
        captureSeq?: number | undefined;
        recaptureId?: string | undefined;
    }, photoId?: string): void;
    /** Order pages by capture sequence within a batch and upload time across batches. */
    captureOrder(page: WorkbookPage): {
        batchId: string;
        captureSeq: number;
        uploadedAt: number | null;
        ordinal: number;
    };
    private raw;
    private fresh;
    private currentRecord;
    /** A changed source invalidates all automatic approvals without removing its old assets. */
    get(page: WorkbookPage): WorkbookIntake;
    /** Caller holds StudentRecords.run; unrelated pages do not participate in this CAS. */
    put(page: WorkbookPage, value: WorkbookIntake, revision: number): WorkbookIntake;
    /** List only tasks scoped to this learner and term. */
    jobs(owner: string): WorkbookJob[];
    /** Persist scheduling intent before starting any paid work. */
    saveJob(job: WorkbookJob): WorkbookJob;
    /** Bulk-load current intake projections for a list of pages without N+1 queries. */
    getAll(pages: readonly WorkbookPage[]): Map<string, WorkbookIntake>;
    /** Build issues across all capture batches, keeping numbering resets separate. */
    problems(pages: WorkbookPage[], indexHash: string, preloadedIntakes?: Map<string, WorkbookIntake>): WorkbookProblem[];
}
//# sourceMappingURL=intake-store.d.ts.map