/** Capture identities, source-bound review receipts and recoverable workbook tasks. */
import { z } from 'zod';
export declare const workbookRole: z.ZodEnum<{
    blank: "blank";
    foreign: "foreign";
    practice: "practice";
    cover: "cover";
    test: "test";
    answer_key: "answer_key";
    toc: "toc";
    spread: "spread";
}>;
export declare const workbookIssue: z.ZodEnum<{
    number: "number";
    review: "review";
    duplicate: "duplicate";
    quality: "quality";
    spread: "spread";
    gap: "gap";
    order: "order";
    lesson: "lesson";
    handwriting: "handwriting";
}>;
export declare const workbookRecaptureKind: z.ZodEnum<{
    missing: "missing";
    replace: "replace";
}>;
export declare const workbookRecaptureReason: z.ZodEnum<{
    number: "number";
    review: "review";
    quality: "quality";
    spread: "spread";
    gap: "gap";
    order: "order";
}>;
export declare const organizationSchema: z.ZodObject<{
    role: z.ZodEnum<{
        blank: "blank";
        foreign: "foreign";
        practice: "practice";
        cover: "cover";
        test: "test";
        answer_key: "answer_key";
        toc: "toc";
        spread: "spread";
    }>;
    section: z.ZodString;
    printedPage: z.ZodString;
    title: z.ZodString;
    lessons: z.ZodArray<z.ZodString>;
    duplicateOf: z.ZodNullable<z.ZodString>;
    answerFor: z.ZodArray<z.ZodObject<{
        section: z.ZodString;
        from: z.ZodNumber;
        to: z.ZodNumber;
    }, z.core.$strict>>;
    handwriting: z.ZodEnum<{
        none: "none";
        unclear: "unclear";
        present: "present";
    }>;
    marks: z.ZodEnum<{
        none: "none";
        unclear: "unclear";
        present: "present";
    }>;
    issues: z.ZodArray<z.ZodEnum<{
        number: "number";
        review: "review";
        duplicate: "duplicate";
        quality: "quality";
        spread: "spread";
        gap: "gap";
        order: "order";
        lesson: "lesson";
        handwriting: "handwriting";
    }>>;
    evidence: z.ZodString;
}, z.core.$strict>;
export declare const preflightSchema: z.ZodObject<{
    sha256: z.ZodString;
    width: z.ZodNumber;
    height: z.ZodNumber;
    signature: z.ZodString;
    mean: z.ZodNumber;
    deviation: z.ZodNumber;
    edge: z.ZodNumber;
    warnings: z.ZodArray<z.ZodEnum<{
        resolution: "resolution";
        exposure: "exposure";
        blur: "blur";
        similar: "similar";
        unreadable: "unreadable";
    }>>;
    similarTo: z.ZodNullable<z.ZodString>;
    duplicateOf: z.ZodNullable<z.ZodString>;
}, z.core.$strict>;
declare const receiptSchema: z.ZodObject<{
    requestId: z.ZodString;
    scores: z.ZodRecord<z.ZodString, z.ZodNumber>;
    adjudication: z.ZodArray<z.ZodObject<{
        check: z.ZodString;
        verdict: z.ZodEnum<{
            "needs-correction": "needs-correction";
            accepted: "accepted";
            uncertain: "uncertain";
        }>;
        originalEvidence: z.ZodString;
        transcriptionEvidence: z.ZodString;
        reason: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>;
export declare const intakeSchema: z.ZodObject<{
    pageId: z.ZodString;
    sourceId: z.ZodString;
    sha256: z.ZodNullable<z.ZodString>;
    revision: z.ZodNumber;
    pageRevision: z.ZodNumber;
    indexHash: z.ZodString;
    preflight: z.ZodNullable<z.ZodObject<{
        sha256: z.ZodString;
        width: z.ZodNumber;
        height: z.ZodNumber;
        signature: z.ZodString;
        mean: z.ZodNumber;
        deviation: z.ZodNumber;
        edge: z.ZodNumber;
        warnings: z.ZodArray<z.ZodEnum<{
            resolution: "resolution";
            exposure: "exposure";
            blur: "blur";
            similar: "similar";
            unreadable: "unreadable";
        }>>;
        similarTo: z.ZodNullable<z.ZodString>;
        duplicateOf: z.ZodNullable<z.ZodString>;
    }, z.core.$strict>>;
    organization: z.ZodNullable<z.ZodObject<{
        role: z.ZodEnum<{
            blank: "blank";
            foreign: "foreign";
            practice: "practice";
            cover: "cover";
            test: "test";
            answer_key: "answer_key";
            toc: "toc";
            spread: "spread";
        }>;
        section: z.ZodString;
        printedPage: z.ZodString;
        title: z.ZodString;
        lessons: z.ZodArray<z.ZodString>;
        duplicateOf: z.ZodNullable<z.ZodString>;
        answerFor: z.ZodArray<z.ZodObject<{
            section: z.ZodString;
            from: z.ZodNumber;
            to: z.ZodNumber;
        }, z.core.$strict>>;
        handwriting: z.ZodEnum<{
            none: "none";
            unclear: "unclear";
            present: "present";
        }>;
        marks: z.ZodEnum<{
            none: "none";
            unclear: "unclear";
            present: "present";
        }>;
        issues: z.ZodArray<z.ZodEnum<{
            number: "number";
            review: "review";
            duplicate: "duplicate";
            quality: "quality";
            spread: "spread";
            gap: "gap";
            order: "order";
            lesson: "lesson";
            handwriting: "handwriting";
        }>>;
        evidence: z.ZodString;
    }, z.core.$strict>>;
    approval: z.ZodEnum<{
        manual: "manual";
        pending: "pending";
        jev: "jev";
    }>;
    organizationReview: z.ZodNullable<z.ZodObject<{
        requestId: z.ZodString;
        scores: z.ZodRecord<z.ZodString, z.ZodNumber>;
        adjudication: z.ZodArray<z.ZodObject<{
            check: z.ZodString;
            verdict: z.ZodEnum<{
                "needs-correction": "needs-correction";
                accepted: "accepted";
                uncertain: "uncertain";
            }>;
            originalEvidence: z.ZodString;
            transcriptionEvidence: z.ZodString;
            reason: z.ZodString;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    transcriptionReview: z.ZodNullable<z.ZodObject<{
        requestId: z.ZodString;
        scores: z.ZodRecord<z.ZodString, z.ZodNumber>;
        adjudication: z.ZodArray<z.ZodObject<{
            check: z.ZodString;
            verdict: z.ZodEnum<{
                "needs-correction": "needs-correction";
                accepted: "accepted";
                uncertain: "uncertain";
            }>;
            originalEvidence: z.ZodString;
            transcriptionEvidence: z.ZodString;
            reason: z.ZodString;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    transcriptionHash: z.ZodString;
    repairs: z.ZodNumber;
    acceptedIssues: z.ZodArray<z.ZodEnum<{
        number: "number";
        review: "review";
        duplicate: "duplicate";
        quality: "quality";
        spread: "spread";
        gap: "gap";
        order: "order";
        lesson: "lesson";
        handwriting: "handwriting";
    }>>;
    message: z.ZodString;
}, z.core.$strict>;
export declare const assetSchema: z.ZodObject<{
    id: z.ZodString;
    workbookId: z.ZodString;
    pageId: z.ZodString;
    photoId: z.ZodString;
    batchId: z.ZodString;
    captureSeq: z.ZodNumber;
    uploadedAt: z.ZodNullable<z.ZodNumber>;
    deviceRequestId: z.ZodNullable<z.ZodString>;
    recaptureId: z.ZodOptional<z.ZodString>;
    sha256: z.ZodString;
    role: z.ZodEnum<{
        key: "key";
        work: "work";
    }>;
    derivedFrom: z.ZodOptional<z.ZodString>;
    crop: z.ZodOptional<z.ZodEnum<{
        left: "left";
        top: "top";
        bottom: "bottom";
        right: "right";
    }>>;
}, z.core.$strict>;
export declare const workbookRecaptureSchema: z.ZodObject<{
    id: z.ZodString;
    workbookId: z.ZodString;
    pageId: z.ZodNullable<z.ZodString>;
    kind: z.ZodEnum<{
        missing: "missing";
        replace: "replace";
    }>;
    role: z.ZodEnum<{
        key: "key";
        work: "work";
    }>;
    section: z.ZodString;
    printedPage: z.ZodString;
    number: z.ZodNumber;
    reason: z.ZodEnum<{
        number: "number";
        review: "review";
        quality: "quality";
        spread: "spread";
        gap: "gap";
        order: "order";
    }>;
    detail: z.ZodString;
    createdAt: z.ZodNumber;
    resolvedAt: z.ZodNullable<z.ZodNumber>;
}, z.core.$strict>;
export declare const workbookJobSchema: z.ZodObject<{
    id: z.ZodString;
    workbookId: z.ZodString;
    owner: z.ZodString;
    sessionId: z.ZodString;
    kind: z.ZodEnum<{
        organize: "organize";
        transcribe: "transcribe";
    }>;
    state: z.ZodEnum<{
        failed: "failed";
        queued: "queued";
        reviewing: "reviewing";
        organizing: "organizing";
        recognizing: "recognizing";
        idle: "idle";
        paused: "paused";
    }>;
    model: z.ZodObject<{
        provider: z.ZodString;
        model: z.ZodString;
    }, z.core.$strict>;
    indexHash: z.ZodString;
    retryUncertain: z.ZodBoolean;
    createdAt: z.ZodNumber;
    message: z.ZodString;
    items: z.ZodArray<z.ZodObject<{
        pageId: z.ZodString;
        revision: z.ZodNumber;
        phase: z.ZodEnum<{
            running: "running";
            failed: "failed";
            queued: "queued";
            checking: "checking";
            blocked: "blocked";
            done: "done";
        }>;
        message: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** An immutable received photo event; missing legacy upload times stay unknown. */
export type WorkbookAsset = z.infer<typeof assetSchema>;
/** A durable phone-facing request for a missing page or a replacement photo. */
export type WorkbookRecapture = z.infer<typeof workbookRecaptureSchema>;
/** Stable identifiers for grouped intake exceptions. */
export type WorkbookIssue = z.infer<typeof workbookIssue>;
/** Low-resolution organization output, not a transcription or student judgment. */
export type WorkbookOrganization = z.infer<typeof organizationSchema>;
/** Midterm or final assessment pages may remain unassigned when no lesson match is reliable. */
export declare function isUnassignedAssessment(organization: WorkbookOrganization): boolean;
/** Review metadata binds to one exact page revision and textbook directory. */
export type WorkbookIntake = z.infer<typeof intakeSchema>;
/** Durable execution state; page readiness is aggregated separately. */
export type WorkbookJob = z.infer<typeof workbookJobSchema>;
/** Source-pixel measurements are warnings, never semantic exclusion decisions. */
export type WorkbookPreflight = z.infer<typeof preflightSchema>;
/** Both model and independent review evidence are retained. */
export type WorkbookReview = z.infer<typeof receiptSchema>;
/** A grouped exception always names its source pages. */
export interface WorkbookProblem {
    kind: z.infer<typeof workbookIssue>;
    pageIds: string[];
    detail: string;
}
/** Plan costs are call counts, not an unsupported currency estimate. */
export interface WorkbookPlan {
    pageIds: string[];
    model: string;
    scanCalls: number;
    minReviewCalls: number;
    maxReviewCalls: number;
    reviewModel: string;
    reviewReserveUsd: number;
    budgetUsd: number;
    configured: boolean;
}
/** Directory data omits review details until a reviewer opens the page. */
export interface WorkbookIntakeSummary extends Pick<WorkbookIntake, 'pageId' | 'revision' | 'pageRevision' | 'indexHash' | 'preflight' | 'organization' | 'approval' | 'transcriptionHash' | 'repairs' | 'acceptedIssues' | 'message'> {
    transcriptionReviewed: boolean;
}
export {};
//# sourceMappingURL=intake-schema.d.ts.map