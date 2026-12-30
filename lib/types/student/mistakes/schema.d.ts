/** Current paper mistakes and temporary intake data, without revision archives. */
import { z } from 'zod';
import { knowledgePointSchema } from '../knowledge/point.ts';
export declare const regionSchema: z.ZodObject<{
    pageId: z.ZodString;
    x: z.ZodNumber;
    y: z.ZodNumber;
    width: z.ZodNumber;
    height: z.ZodNumber;
}, z.core.$strict>;
export declare const mistakeLinkSchema: z.ZodObject<{
    bookId: z.ZodString;
    pageId: z.ZodString;
    lessonId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    indexSha256: z.ZodOptional<z.ZodString>;
    contentSha256: z.ZodString;
    label: z.ZodString;
}, z.core.$strict>;
/** Parent-confirmed English mistake error categories. */
export declare const ENGLISH_ERROR_TAGS: readonly ["spelling", "grammar", "vocabulary", "comprehension", "listening"];
/** Parent-confirmed Chinese mistake error categories. */
export declare const CHINESE_ERROR_TAGS: readonly ["pinyin", "typo", "polyphone", "word-usage", "recitation", "sentence", "reading"];
/** Parent-confirmed Math mistake error categories. */
export declare const MATH_ERROR_TAGS: readonly ["calculation", "concept", "reading-condition", "modeling", "unit-format", "geometry-visual", "verification"];
/** Optional parent-confirmed English, Chinese or Math error categories; never inferred as a grade. */
export declare const errorTagSchema: z.ZodEnum<{
    polyphone: "polyphone";
    sentence: "sentence";
    pinyin: "pinyin";
    reading: "reading";
    recitation: "recitation";
    vocabulary: "vocabulary";
    listening: "listening";
    concept: "concept";
    spelling: "spelling";
    grammar: "grammar";
    comprehension: "comprehension";
    typo: "typo";
    "word-usage": "word-usage";
    calculation: "calculation";
    "reading-condition": "reading-condition";
    modeling: "modeling";
    "unit-format": "unit-format";
    "geometry-visual": "geometry-visual";
    verification: "verification";
}>;
/** Evidence separating the first visible response from a later correction. */
export declare const responseEvidenceSchema: z.ZodObject<{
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
}, z.core.$strict>;
/** Independently reviewed printed blanks and subquestions in reading order. */
export declare const responsePartsSchema: z.ZodArray<z.ZodObject<{
    prompt: z.ZodString;
    answer: z.ZodString;
    reference: z.ZodString;
    judgment: z.ZodEnum<{
        unknown: "unknown";
        blank: "blank";
        correct: "correct";
        wrong: "wrong";
        partial: "partial";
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
}, z.core.$strict>>;
/** One parent-confirmed error category tag. */
export type ErrorTag = z.infer<typeof errorTagSchema>;
/** One parent-confirmed English error category tag. */
export type EnglishErrorTag = (typeof ENGLISH_ERROR_TAGS)[number];
/** One parent-confirmed Chinese error category tag. */
export type ChineseErrorTag = (typeof CHINESE_ERROR_TAGS)[number];
/** One parent-confirmed Math error category tag. */
export type MathErrorTag = (typeof MATH_ERROR_TAGS)[number];
export declare const mistakeSchema: z.ZodObject<{
    id: z.ZodString;
    batchId: z.ZodString;
    number: z.ZodString;
    stem: z.ZodString;
    answer: z.ZodString;
    schoolSource: z.ZodOptional<z.ZodObject<{
        paperId: z.ZodString;
        questionId: z.ZodString;
        pageId: z.ZodString;
    }, z.core.$strict>>;
    workbookSource: z.ZodOptional<z.ZodObject<{
        workbookId: z.ZodString;
        pageId: z.ZodString;
        sourceId: z.ZodString;
        round: z.ZodNumber;
        index: z.ZodNumber;
        points: z.ZodOptional<z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            subject: z.ZodEnum<{
                chinese: "chinese";
                math: "math";
                english: "english";
            }>;
            name: z.ZodString;
        }, z.core.$strict>>>;
        noMatch: z.ZodOptional<z.ZodLiteral<true>>;
    }, z.core.$strict>>;
    parts: z.ZodOptional<z.ZodArray<z.ZodObject<{
        prompt: z.ZodString;
        answer: z.ZodString;
        reference: z.ZodString;
        judgment: z.ZodEnum<{
            unknown: "unknown";
            blank: "blank";
            correct: "correct";
            wrong: "wrong";
            partial: "partial";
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
    }, z.core.$strict>>>;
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
    reference: z.ZodString;
    note: z.ZodString;
    errorReason: z.ZodOptional<z.ZodString>;
    judgment: z.ZodEnum<{
        unknown: "unknown";
        wrong: "wrong";
        partial: "partial";
    }>;
    grading: z.ZodEnum<{
        parent: "parent";
        teacher: "teacher";
        self: "self";
    }>;
    confirmed: z.ZodBoolean;
    errorTags: z.ZodDefault<z.ZodArray<z.ZodEnum<{
        polyphone: "polyphone";
        sentence: "sentence";
        pinyin: "pinyin";
        reading: "reading";
        recitation: "recitation";
        vocabulary: "vocabulary";
        listening: "listening";
        concept: "concept";
        spelling: "spelling";
        grammar: "grammar";
        comprehension: "comprehension";
        typo: "typo";
        "word-usage": "word-usage";
        calculation: "calculation";
        "reading-condition": "reading-condition";
        modeling: "modeling";
        "unit-format": "unit-format";
        "geometry-visual": "geometry-visual";
        verification: "verification";
    }>>>;
    regions: z.ZodDefault<z.ZodArray<z.ZodObject<{
        pageId: z.ZodString;
        x: z.ZodNumber;
        y: z.ZodNumber;
        width: z.ZodNumber;
        height: z.ZodNumber;
    }, z.core.$strict>>>;
    examSource: z.ZodOptional<z.ZodObject<{
        paperId: z.ZodString;
        versionId: z.ZodString;
        attemptId: z.ZodString;
        questionId: z.ZodString;
        photos: z.ZodDefault<z.ZodArray<z.ZodString>>;
    }, z.core.$strict>>;
    links: z.ZodArray<z.ZodObject<{
        bookId: z.ZodString;
        pageId: z.ZodString;
        lessonId: z.ZodOptional<z.ZodString>;
        conceptId: z.ZodOptional<z.ZodString>;
        indexSha256: z.ZodOptional<z.ZodString>;
        contentSha256: z.ZodString;
        label: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** Latest question content; only human-confirmed entries enter the notebook. */
export type Mistake = z.infer<typeof mistakeSchema>;
/** Confirmed textbook destination and source digests used to detect changes. */
export type MistakeLink = z.infer<typeof mistakeLinkSchema>;
export declare const sourcePageSchema: z.ZodObject<{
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
}, z.core.$strict>;
export declare const captureSchema: z.ZodObject<{
    id: z.ZodString;
    title: z.ZodString;
    subject: z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    date: z.ZodString;
    closed: z.ZodBoolean;
    schoolPaper: z.ZodOptional<z.ZodLiteral<true>>;
    pages: z.ZodArray<z.ZodObject<{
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
}, z.core.$strict>;
/** Intake metadata retaining only sources referenced after the intake closes. */
export type Capture = z.infer<typeof captureSchema>;
/** Retained original image and current recognition status. */
export type SourcePage = z.infer<typeof sourcePageSchema>;
/** Current synchronized value; null records a deletion without retaining content. */
export interface MistakeRecord {
    questionId: string;
    answerId: string;
    source: string;
    status: string;
    reviewStatus: string;
    points: Array<z.infer<typeof knowledgePointSchema>>;
}
/** Current synchronized mistake row, including a deletion marker when its value is null. */
export interface MistakeRow {
    record?: MistakeRecord;
    key: string;
    revision: number;
    operationId: string;
    value: Capture | Mistake | null;
}
export declare const mistakeCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"links">;
    after: z.ZodDefault<z.ZodNumber>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"changes">;
    after: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    title: z.ZodString;
    subject: z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    date: z.ZodString;
    operationId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"create">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"record">;
    operationId: z.ZodString;
    subject: z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    date: z.ZodUnion<[z.ZodISODate, z.ZodLiteral<"">]>;
    stem: z.ZodString;
    reference: z.ZodString;
    answer: z.ZodNullable<z.ZodString>;
    correction: z.ZodOptional<z.ZodString>;
    judgment: z.ZodEnum<{
        wrong: "wrong";
        partial: "partial";
    }>;
    note: z.ZodString;
    errorReason: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    question: z.ZodObject<{
        id: z.ZodString;
        batchId: z.ZodString;
        number: z.ZodString;
        stem: z.ZodString;
        answer: z.ZodString;
        schoolSource: z.ZodOptional<z.ZodObject<{
            paperId: z.ZodString;
            questionId: z.ZodString;
            pageId: z.ZodString;
        }, z.core.$strict>>;
        workbookSource: z.ZodOptional<z.ZodObject<{
            workbookId: z.ZodString;
            pageId: z.ZodString;
            sourceId: z.ZodString;
            round: z.ZodNumber;
            index: z.ZodNumber;
            points: z.ZodOptional<z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                subject: z.ZodEnum<{
                    chinese: "chinese";
                    math: "math";
                    english: "english";
                }>;
                name: z.ZodString;
            }, z.core.$strict>>>;
            noMatch: z.ZodOptional<z.ZodLiteral<true>>;
        }, z.core.$strict>>;
        parts: z.ZodOptional<z.ZodArray<z.ZodObject<{
            prompt: z.ZodString;
            answer: z.ZodString;
            reference: z.ZodString;
            judgment: z.ZodEnum<{
                unknown: "unknown";
                blank: "blank";
                correct: "correct";
                wrong: "wrong";
                partial: "partial";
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
        }, z.core.$strict>>>;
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
        reference: z.ZodString;
        note: z.ZodString;
        errorReason: z.ZodOptional<z.ZodString>;
        judgment: z.ZodEnum<{
            unknown: "unknown";
            wrong: "wrong";
            partial: "partial";
        }>;
        grading: z.ZodEnum<{
            parent: "parent";
            teacher: "teacher";
            self: "self";
        }>;
        confirmed: z.ZodBoolean;
        errorTags: z.ZodDefault<z.ZodArray<z.ZodEnum<{
            polyphone: "polyphone";
            sentence: "sentence";
            pinyin: "pinyin";
            reading: "reading";
            recitation: "recitation";
            vocabulary: "vocabulary";
            listening: "listening";
            concept: "concept";
            spelling: "spelling";
            grammar: "grammar";
            comprehension: "comprehension";
            typo: "typo";
            "word-usage": "word-usage";
            calculation: "calculation";
            "reading-condition": "reading-condition";
            modeling: "modeling";
            "unit-format": "unit-format";
            "geometry-visual": "geometry-visual";
            verification: "verification";
        }>>>;
        regions: z.ZodDefault<z.ZodArray<z.ZodObject<{
            pageId: z.ZodString;
            x: z.ZodNumber;
            y: z.ZodNumber;
            width: z.ZodNumber;
            height: z.ZodNumber;
        }, z.core.$strict>>>;
        examSource: z.ZodOptional<z.ZodObject<{
            paperId: z.ZodString;
            versionId: z.ZodString;
            attemptId: z.ZodString;
            questionId: z.ZodString;
            photos: z.ZodDefault<z.ZodArray<z.ZodString>>;
        }, z.core.$strict>>;
        links: z.ZodArray<z.ZodObject<{
            bookId: z.ZodString;
            pageId: z.ZodString;
            lessonId: z.ZodOptional<z.ZodString>;
            conceptId: z.ZodOptional<z.ZodString>;
            indexSha256: z.ZodOptional<z.ZodString>;
            contentSha256: z.ZodString;
            label: z.ZodString;
        }, z.core.$strict>>;
    }, z.core.$strict>;
    operationId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"save">;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    operationId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"delete">;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    operationId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"finish">;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    operationId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"clean-empty">;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    pageId: z.ZodString;
    operationId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"recognize">;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    pageIds: z.ZodArray<z.ZodString>;
    operationId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"recognize-paper">;
}, z.core.$strict>], "action">;
/** Validated read or mutation; writes carry revision and retry identities. */
export type MistakeCommand = z.infer<typeof mistakeCommandSchema>;
/** Workspace-scoped current values and pagination cursors, never revision history. */
export interface MistakeReply {
    workspaceId: string;
    rows: MistakeRow[];
    cursor: number;
    more: boolean;
    saved?: MistakeRow;
    links?: MistakeLink[];
    linksCursor?: number;
    linksMore?: boolean;
}
/** Runtime shape check for the JSON reply from a mistake command. */
export declare const mistakeReplySchema: z.ZodCustom<MistakeReply, MistakeReply>;
/** Reject unknown entity identities with the same transport error contract as textbooks. */
export declare function missing(): never;
export declare const mistakeLinkKey: (link: MistakeLink) => string;
//# sourceMappingURL=schema.d.ts.map