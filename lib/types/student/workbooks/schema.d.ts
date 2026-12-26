/** The host stores original photos separately from editable transcription and confirmed work. */
import { z } from 'zod';
import { type WorkbookIntakeSummary, type WorkbookJob, type WorkbookPlan, type WorkbookProblem, type WorkbookRecapture } from './intake-schema.ts';
declare const question: z.ZodObject<{
    number: z.ZodString;
    prompt: z.ZodString;
    reference: z.ZodString;
    response: z.ZodString;
    teacher: z.ZodEnum<{
        none: "none";
        unclear: "unclear";
        correct: "correct";
        wrong: "wrong";
    }>;
    responseEvidence: z.ZodOptional<z.ZodObject<{
        firstResponseStatus: z.ZodEnum<{
            visible: "visible";
            "not-recorded": "not-recorded";
            unclear: "unclear";
        }>;
        firstResponse: z.ZodNullable<z.ZodString>;
        correctedResponse: z.ZodNullable<z.ZodString>;
        marking: z.ZodOptional<z.ZodEnum<{
            none: "none";
            unclear: "unclear";
            correct: "correct";
            wrong: "wrong";
        }>>;
    }, z.core.$strict>>;
    status: z.ZodEnum<{
        blank: "blank";
        pending: "pending";
        unclear: "unclear";
        correct: "correct";
        wrong: "wrong";
    }>;
}, z.core.$strict>;
export declare const pageSchema: z.ZodObject<{
    id: z.ZodString;
    workbookId: z.ZodString;
    number: z.ZodNumber;
    revision: z.ZodNumber;
    photos: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        sha256: z.ZodString;
        mediaType: z.ZodEnum<{
            "image/jpeg": "image/jpeg";
            "image/png": "image/png";
            "image/webp": "image/webp";
        }>;
        width: z.ZodNumber;
        height: z.ZodNumber;
        state: z.ZodEnum<{
            running: "running";
            ready: "ready";
            failed: "failed";
            received: "received";
        }>;
        error: z.ZodString;
        requestId: z.ZodString;
        sessionId: z.ZodOptional<z.ZodString>;
        startedAt: z.ZodOptional<z.ZodNumber>;
        model: z.ZodOptional<z.ZodObject<{
            provider: z.ZodString;
            model: z.ZodString;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    sourceId: z.ZodString;
    answerKey: z.ZodOptional<z.ZodString>;
    lessons: z.ZodArray<z.ZodString>;
    indexHash: z.ZodString;
    title: z.ZodString;
    state: z.ZodEnum<{
        ready: "ready";
        review: "review";
        edit: "edit";
        complete: "complete";
        draft: "draft";
        photo: "photo";
    }>;
    questions: z.ZodArray<z.ZodObject<{
        number: z.ZodString;
        prompt: z.ZodString;
        reference: z.ZodString;
        response: z.ZodString;
        teacher: z.ZodEnum<{
            none: "none";
            unclear: "unclear";
            correct: "correct";
            wrong: "wrong";
        }>;
        responseEvidence: z.ZodOptional<z.ZodObject<{
            firstResponseStatus: z.ZodEnum<{
                visible: "visible";
                "not-recorded": "not-recorded";
                unclear: "unclear";
            }>;
            firstResponse: z.ZodNullable<z.ZodString>;
            correctedResponse: z.ZodNullable<z.ZodString>;
            marking: z.ZodOptional<z.ZodEnum<{
                none: "none";
                unclear: "unclear";
                correct: "correct";
                wrong: "wrong";
            }>>;
        }, z.core.$strict>>;
        status: z.ZodEnum<{
            blank: "blank";
            pending: "pending";
            unclear: "unclear";
            correct: "correct";
            wrong: "wrong";
        }>;
    }, z.core.$strict>>;
    results: z.ZodArray<z.ZodObject<{
        index: z.ZodNumber;
        round: z.ZodNumber;
        question: z.ZodObject<{
            number: z.ZodString;
            prompt: z.ZodString;
            reference: z.ZodString;
            response: z.ZodString;
            teacher: z.ZodEnum<{
                none: "none";
                unclear: "unclear";
                correct: "correct";
                wrong: "wrong";
            }>;
            responseEvidence: z.ZodOptional<z.ZodObject<{
                firstResponseStatus: z.ZodEnum<{
                    visible: "visible";
                    "not-recorded": "not-recorded";
                    unclear: "unclear";
                }>;
                firstResponse: z.ZodNullable<z.ZodString>;
                correctedResponse: z.ZodNullable<z.ZodString>;
                marking: z.ZodOptional<z.ZodEnum<{
                    none: "none";
                    unclear: "unclear";
                    correct: "correct";
                    wrong: "wrong";
                }>>;
            }, z.core.$strict>>;
            status: z.ZodEnum<{
                blank: "blank";
                pending: "pending";
                unclear: "unclear";
                correct: "correct";
                wrong: "wrong";
            }>;
        }, z.core.$strict>;
        at: z.ZodNullable<z.ZodNumber>;
        sessionId: z.ZodString;
        links: z.ZodArray<z.ZodObject<{
            bookId: z.ZodString;
            pageId: z.ZodString;
            lessonId: z.ZodOptional<z.ZodString>;
            conceptId: z.ZodOptional<z.ZodString>;
            indexSha256: z.ZodOptional<z.ZodString>;
            contentSha256: z.ZodString;
            label: z.ZodString;
        }, z.core.$strict>>;
        sourceId: z.ZodString;
        online: z.ZodBoolean;
    }, z.core.$strict>>;
    round: z.ZodNumber;
    date: z.ZodUnion<[z.ZodString, z.ZodLiteral<"">]>;
    submitted: z.ZodNullable<z.ZodNumber>;
    archived: z.ZodBoolean;
}, z.core.$strict>;
export declare const commandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"list">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"create">;
    bookId: z.ZodString;
    title: z.ZodString;
    id: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"upload">;
    workbookId: z.ZodString;
    number: z.ZodNumber;
    data: z.ZodString;
    batchId: z.ZodOptional<z.ZodString>;
    requestId: z.ZodOptional<z.ZodString>;
    captureSeq: z.ZodOptional<z.ZodNumber>;
    recaptureId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    role: z.ZodEnum<{
        key: "key";
        work: "work";
    }>;
    data: z.ZodString;
    batchId: z.ZodOptional<z.ZodString>;
    requestId: z.ZodOptional<z.ZodString>;
    captureSeq: z.ZodOptional<z.ZodNumber>;
    recaptureId: z.ZodOptional<z.ZodString>;
    pageId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"append">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"image">;
    pageId: z.ZodString;
    photoId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"page">;
    pageId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    pageId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"recognize">;
}, z.core.$strict>, z.ZodObject<{
    lessons: z.ZodArray<z.ZodString>;
    number: z.ZodNumber;
    indexHash: z.ZodString;
    questions: z.ZodArray<z.ZodObject<{
        number: z.ZodString;
        prompt: z.ZodString;
        reference: z.ZodString;
        response: z.ZodString;
        teacher: z.ZodEnum<{
            none: "none";
            unclear: "unclear";
            correct: "correct";
            wrong: "wrong";
        }>;
        responseEvidence: z.ZodOptional<z.ZodObject<{
            firstResponseStatus: z.ZodEnum<{
                visible: "visible";
                "not-recorded": "not-recorded";
                unclear: "unclear";
            }>;
            firstResponse: z.ZodNullable<z.ZodString>;
            correctedResponse: z.ZodNullable<z.ZodString>;
            marking: z.ZodOptional<z.ZodEnum<{
                none: "none";
                unclear: "unclear";
                correct: "correct";
                wrong: "wrong";
            }>>;
        }, z.core.$strict>>;
        status: z.ZodEnum<{
            blank: "blank";
            pending: "pending";
            unclear: "unclear";
            correct: "correct";
            wrong: "wrong";
        }>;
    }, z.core.$strict>>;
    date: z.ZodUnion<[z.ZodString, z.ZodLiteral<"">]>;
    title: z.ZodString;
    confirm: z.ZodBoolean;
    pageId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"save">;
}, z.core.$strict>, z.ZodObject<{
    answers: z.ZodArray<z.ZodString>;
    submit: z.ZodBoolean;
    pageId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"answer">;
}, z.core.$strict>, z.ZodObject<{
    pageId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"retake">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"archive">;
    workbookId: z.ZodString;
    archived: z.ZodBoolean;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"preflight">;
    workbookId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"plan">;
    workbookId: z.ZodString;
    kind: z.ZodEnum<{
        organize: "organize";
        transcribe: "transcribe";
    }>;
    pageIds: z.ZodArray<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"queue">;
    workbookId: z.ZodString;
    kind: z.ZodEnum<{
        organize: "organize";
        transcribe: "transcribe";
    }>;
    pageIds: z.ZodArray<z.ZodString>;
    requestId: z.ZodString;
    indexHash: z.ZodString;
    retryUncertain: z.ZodBoolean;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"pause">;
    workbookId: z.ZodString;
    jobId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"resume">;
    workbookId: z.ZodString;
    jobId: z.ZodString;
    retryUncertain: z.ZodBoolean;
}, z.core.$strict>, z.ZodObject<{
    intakeRevision: z.ZodNumber;
    organization: z.ZodObject<{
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
            lesson: "lesson";
            spread: "spread";
            gap: "gap";
            order: "order";
            handwriting: "handwriting";
        }>>;
        evidence: z.ZodString;
    }, z.core.$strict>;
    acceptIssues: z.ZodArray<z.ZodEnum<{
        number: "number";
        review: "review";
        duplicate: "duplicate";
        quality: "quality";
        lesson: "lesson";
        spread: "spread";
        gap: "gap";
        order: "order";
        handwriting: "handwriting";
    }>>;
    pageId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"intake-save">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"recapture-create">;
    workbookId: z.ZodString;
    kind: z.ZodEnum<{
        number: "number";
        review: "review";
        quality: "quality";
        spread: "spread";
        gap: "gap";
        order: "order";
    }>;
    pageIds: z.ZodArray<z.ZodString>;
    detail: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    intakeRevision: z.ZodNumber;
    axis: z.ZodEnum<{
        vertical: "vertical";
        horizontal: "horizontal";
    }>;
    pageId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"split-spread">;
}, z.core.$strict>], "action">;
export declare const workbookSchema: z.ZodObject<{
    id: z.ZodString;
    title: z.ZodString;
    bookId: z.ZodString;
    subject: z.ZodEnum<{
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    archived: z.ZodBoolean;
}, z.core.$strict>;
/** A textbook-bound collection for one learner and term. */
export type Workbook = z.infer<typeof workbookSchema>;
/** A versioned page with past attempts and the current editable round. */
export type WorkbookPage = z.infer<typeof pageSchema>;
/** A printed prompt, an optional key, and independent handwriting and teacher annotations. */
export type WorkbookQuestion = z.infer<typeof question>;
/** An authorized single-workspace read or revision-checked mutation. */
export type WorkbookCommand = z.infer<typeof commandSchema>;
/** Metadata for navigation, without image bytes, keys or learner responses. */
export type WorkbookSummary = Pick<WorkbookPage, 'id' | 'number' | 'title' | 'workbookId' | 'state' | 'revision' | 'lessons' | 'indexHash'> & {
    total: number;
    done: number;
    wrong: number;
    written: number;
    marked: boolean;
};
/** Images are loaded only for the selected page. */
export interface WorkbookReply {
    books?: Workbook[];
    pages?: WorkbookSummary[];
    page?: WorkbookPage;
    splitPages?: WorkbookSummary[];
    image?: {
        data: string;
        mediaType: string;
    };
    intake?: WorkbookIntakeSummary[];
    jobs?: WorkbookJob[];
    problems?: Record<string, WorkbookProblem[]>;
    recaptures?: WorkbookRecapture[];
    plan?: WorkbookPlan;
}
/** Confirmed questions cannot be overwritten by a later continuation. */
export declare function settled(page: WorkbookPage): Set<number>;
export {};
//# sourceMappingURL=schema.d.ts.map