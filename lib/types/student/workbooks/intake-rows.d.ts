import type { DatabaseSync } from 'node:sqlite';
import { type WorkbookAsset, type WorkbookIntake, type WorkbookJob, type WorkbookRecapture } from './intake-schema.ts';
/** Upload history, scheduling and review receipts are independent of graded attempts. */
export declare class IntakeRows {
    private readonly db;
    constructor(db: DatabaseSync);
    asset(a: WorkbookAsset, request: string | null): void;
    requested(workbookId: string, request: string): {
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
    recapture(owner: string, r: WorkbookRecapture): void;
    recaptures(owner: string, workbookId?: string): {
        id: string;
        workbookId: string;
        pageId: string | null;
        kind: "missing" | "replace";
        role: "key" | "work";
        section: string;
        printedPage: string;
        number: number;
        reason: "number" | "review" | "quality" | "spread" | "gap" | "order";
        detail: string;
        createdAt: number;
        resolvedAt: number | null;
    }[];
    job(j: WorkbookJob): void;
    jobs(owner: string): {
        id: string;
        workbookId: string;
        owner: string;
        sessionId: string;
        kind: "organize" | "transcribe";
        state: "failed" | "queued" | "reviewing" | "organizing" | "recognizing" | "idle" | "paused";
        model: {
            provider: string;
            model: string;
        };
        indexHash: string;
        retryUncertain: boolean;
        createdAt: number;
        message: string;
        items: {
            pageId: string;
            revision: number;
            phase: "running" | "failed" | "queued" | "checking" | "blocked" | "done";
            message: string;
        }[];
    }[];
    put(record: WorkbookIntake, revision: number): void;
    read(scope: 'workbook' | 'page', id: string): WorkbookIntake[];
}
//# sourceMappingURL=intake-rows.d.ts.map