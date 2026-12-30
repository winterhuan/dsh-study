/** Validated textbook files and commands shared by the desktop and phone. */
import { z } from 'zod';
export declare const textbookId: z.ZodString;
export declare const modelSchema: z.ZodObject<{
    provider: z.ZodString;
    model: z.ZodString;
}, z.core.$strict>;
export declare const assetSchema: z.ZodObject<{
    path: z.ZodString;
    left: z.ZodNumber;
    top: z.ZodNumber;
    width: z.ZodNumber;
    height: z.ZodNumber;
}, z.core.$strict>;
export declare const contentSchema: z.ZodObject<{
    path: z.ZodString;
    assets: z.ZodArray<z.ZodObject<{
        path: z.ZodString;
        left: z.ZodNumber;
        top: z.ZodNumber;
        width: z.ZodNumber;
        height: z.ZodNumber;
    }, z.core.$strict>>;
    issues: z.ZodArray<z.ZodString>;
    source: z.ZodEnum<{
        agent: "agent";
        manual: "manual";
    }>;
}, z.core.$strict>;
export declare const organizationSchema: z.ZodObject<{
    key: z.ZodString;
    state: z.ZodEnum<{
        running: "running";
        ready: "ready";
        "needs-correction": "needs-correction";
        failed: "failed";
    }>;
    attempts: z.ZodNumber;
    sessionId: z.ZodString;
    message: z.ZodString;
    retryAt: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>;
export declare const bookSchema: z.ZodObject<{
    format: z.ZodLiteral<1>;
    id: z.ZodString;
    title: z.ZodString;
    subject: z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    expectedPages: z.ZodNullable<z.ZodNumber>;
    revision: z.ZodNumber;
    enabled: z.ZodOptional<z.ZodBoolean>;
    confirmedAt: z.ZodOptional<z.ZodNumber>;
    organization: z.ZodOptional<z.ZodObject<{
        key: z.ZodString;
        state: z.ZodEnum<{
            running: "running";
            ready: "ready";
            "needs-correction": "needs-correction";
            failed: "failed";
        }>;
        attempts: z.ZodNumber;
        sessionId: z.ZodString;
        message: z.ZodString;
        retryAt: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>>;
    grade: z.ZodOptional<z.ZodInt>;
    semester: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export declare const pageSchema: z.ZodObject<{
    format: z.ZodLiteral<1>;
    id: z.ZodString;
    bookId: z.ZodString;
    position: z.ZodNumber;
    printedPage: z.ZodString;
    sha256: z.ZodUnion<[z.ZodString, z.ZodLiteral<"">]>;
    mediaType: z.ZodEnum<{
        "": "";
        "image/jpeg": "image/jpeg";
        "image/png": "image/png";
        "image/webp": "image/webp";
    }>;
    width: z.ZodNumber;
    height: z.ZodNumber;
    original: z.ZodString;
    revision: z.ZodNumber;
    status: z.ZodEnum<{
        failed: "failed";
        received: "received";
        queued: "queued";
        parsing: "parsing";
        review: "review";
        confirmed: "confirmed";
    }>;
    updatedAt: z.ZodNumber;
    excluded: z.ZodOptional<z.ZodBoolean>;
    duplicateOf: z.ZodOptional<z.ZodString>;
    selection: z.ZodOptional<z.ZodObject<{
        source: z.ZodEnum<{
            manual: "manual";
            automatic: "automatic";
        }>;
        reason: z.ZodString;
        replacementId: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    content: z.ZodOptional<z.ZodObject<{
        path: z.ZodString;
        assets: z.ZodArray<z.ZodObject<{
            path: z.ZodString;
            left: z.ZodNumber;
            top: z.ZodNumber;
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, z.core.$strict>>;
        issues: z.ZodArray<z.ZodString>;
        source: z.ZodEnum<{
            agent: "agent";
            manual: "manual";
        }>;
    }, z.core.$strict>>;
    candidate: z.ZodOptional<z.ZodObject<{
        path: z.ZodString;
        assets: z.ZodArray<z.ZodObject<{
            path: z.ZodString;
            left: z.ZodNumber;
            top: z.ZodNumber;
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, z.core.$strict>>;
        issues: z.ZodArray<z.ZodString>;
        source: z.ZodEnum<{
            agent: "agent";
            manual: "manual";
        }>;
    }, z.core.$strict>>;
    job: z.ZodOptional<z.ZodObject<{
        id: z.ZodString;
        model: z.ZodObject<{
            provider: z.ZodString;
            model: z.ZodString;
        }, z.core.$strict>;
        sessionId: z.ZodOptional<z.ZodString>;
        startedAt: z.ZodOptional<z.ZodNumber>;
        attempts: z.ZodOptional<z.ZodNumber>;
        retryAt: z.ZodOptional<z.ZodNumber>;
        correction: z.ZodOptional<z.ZodObject<{
            attempt: z.ZodNumber;
            feedback: z.ZodString;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    error: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Persistent book identity; importing it never confirms a school curriculum. */
export type Textbook = z.infer<typeof bookSchema>;
/** Page state is committed only after its immutable files exist. */
export type TextbookPage = z.infer<typeof pageSchema>;
/** One immutable Markdown revision and the pictures it references. */
export type TextbookContent = z.infer<typeof contentSchema>;
/** Model route captured from an authorized desktop Session. */
export type TextbookModel = z.infer<typeof modelSchema>;
export declare const adjudicationSchema: z.ZodObject<{
    checks: z.ZodArray<z.ZodObject<{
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
/** Independent findings retain the rejected scores and exact source fingerprints. */
export declare const adjudicationReceiptSchema: z.ZodObject<{
    id: z.ZodString;
    requestId: z.ZodString;
    pageId: z.ZodString;
    photoSha256: z.ZodString;
    contentSha256: z.ZodString;
    revision: z.ZodNumber;
    model: z.ZodObject<{
        provider: z.ZodString;
        model: z.ZodString;
    }, z.core.$strict>;
    sessionId: z.ZodString;
    at: z.ZodString;
    rejectedScores: z.ZodRecord<z.ZodString, z.ZodNumber>;
    result: z.ZodObject<{
        checks: z.ZodArray<z.ZodObject<{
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
}, z.core.$strict>;
export declare const processingSchema: z.ZodObject<{
    format: z.ZodLiteral<1>;
    id: z.ZodString;
    bookId: z.ZodString;
    model: z.ZodObject<{
        provider: z.ZodString;
        model: z.ZodString;
    }, z.core.$strict>;
    state: z.ZodEnum<{
        ready: "ready";
        "needs-correction": "needs-correction";
        failed: "failed";
        queued: "queued";
        uncertain: "uncertain";
        reviewing: "reviewing";
        generating: "generating";
        checking: "checking";
        budget: "budget";
        stale: "stale";
    }>;
    updatedAt: z.ZodNumber;
    completedPages: z.ZodNumber;
    totalPages: z.ZodNumber;
    sessionId: z.ZodOptional<z.ZodString>;
    pagePosition: z.ZodOptional<z.ZodNumber>;
    sourceKey: z.ZodOptional<z.ZodString>;
    message: z.ZodOptional<z.ZodString>;
    retryUncertain: z.ZodBoolean;
    automatic: z.ZodOptional<z.ZodBoolean>;
    attempts: z.ZodOptional<z.ZodNumber>;
    retryAt: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>;
/** Durable progress and bounded automatic recovery; reservations survive retries. */
export type TextbookProcessing = z.infer<typeof processingSchema>;
export declare const textbookCommand: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"list">;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    title: z.ZodString;
    subject: z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    expectedPages: z.ZodNullable<z.ZodNumber>;
    grade: z.ZodOptional<z.ZodInt>;
    semester: z.ZodOptional<z.ZodString>;
    action: z.ZodLiteral<"create">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"book">;
    bookId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"set-enabled">;
    bookId: z.ZodString;
    revision: z.ZodNumber;
    enabled: z.ZodBoolean;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"configure">;
    grade: z.ZodNullable<z.ZodOptional<z.ZodInt>>;
    semester: z.ZodNullable<z.ZodOptional<z.ZodString>>;
    bookId: z.ZodString;
    revision: z.ZodNumber;
    title: z.ZodString;
    expectedPages: z.ZodNullable<z.ZodNumber>;
    subject: z.ZodOptional<z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"page">;
    bookId: z.ZodString;
    pageId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"queue">;
    bookId: z.ZodString;
    pageId: z.ZodString;
    revision: z.ZodNumber;
    requestId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"exclude">;
    bookId: z.ZodString;
    pageId: z.ZodString;
    revision: z.ZodNumber;
    excluded: z.ZodBoolean;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"duplicate">;
    bookId: z.ZodString;
    pageId: z.ZodString;
    revision: z.ZodNumber;
    duplicateOf: z.ZodNullable<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"process">;
    bookId: z.ZodString;
    requestId: z.ZodString;
    retryUncertain: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"edit">;
    bookId: z.ZodString;
    pageId: z.ZodString;
    revision: z.ZodNumber;
    markdown: z.ZodString;
    printedPage: z.ZodString;
    position: z.ZodNumber;
    confirm: z.ZodBoolean;
    useCandidate: z.ZodBoolean;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"complete">;
    bookId: z.ZodString;
    revision: z.ZodNumber;
}, z.core.$strict>], "action">;
/** Bounded wire command; upload carries a binary body on a separate route. */
export type TextbookCommand = z.infer<typeof textbookCommand>;
export declare const uploadSchema: z.ZodObject<{
    bookId: z.ZodString;
    pageId: z.ZodString;
    requestId: z.ZodOptional<z.ZodString>;
    position: z.ZodCoercedNumber<unknown>;
    printedPage: z.ZodString;
}, z.core.$strict>;
/** Upload identity is stable across retries and independent of printed page numbering. */
export type TextbookUpload = z.infer<typeof uploadSchema>;
/** Same response format for the authenticated desktop and scoped mobile transport. */
export interface TextbookReply {
    workspaceId?: string;
    books?: Textbook[];
    book?: Textbook;
    pages?: TextbookPage[];
    page?: TextbookPage;
    markdown?: string;
    candidateMarkdown?: string;
    processing?: TextbookProcessing;
}
/** Expected failures safe to show without leaking filesystem or provider credentials. */
export declare class TextbookError extends Error {
    readonly code: 'invalid' | 'missing' | 'conflict' | 'unauthorized' | 'unavailable';
    constructor(code: 'invalid' | 'missing' | 'conflict' | 'unauthorized' | 'unavailable', message: string);
}
//# sourceMappingURL=schema.d.ts.map