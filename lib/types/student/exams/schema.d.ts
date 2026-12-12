/** Study-owned paper versions and attempts; official OpenMAIC results stay separate. */
import { z } from 'zod';
declare const conceptSchema: z.ZodObject<{
    bookId: z.ZodString;
    indexSha256: z.ZodString;
    lessonId: z.ZodString;
    conceptId: z.ZodString;
    conceptTitle: z.ZodString;
    pageId: z.ZodOptional<z.ZodString>;
    contentSha256: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type ExamConcept = z.infer<typeof conceptSchema>;
export declare const answerRulesSchema: z.ZodObject<{
    caseSensitive: z.ZodDefault<z.ZodBoolean>;
    ignoreSpaces: z.ZodDefault<z.ZodBoolean>;
    ignorePunctuation: z.ZodDefault<z.ZodBoolean>;
    ignoreHyphen: z.ZodDefault<z.ZodBoolean>;
    contractionInsensitive: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strict>;
export type AnswerRules = z.infer<typeof answerRulesSchema>;
export declare const examAudioPromptSchema: z.ZodObject<{
    kind: z.ZodEnum<{
        recording: "recording";
        tts: "tts";
    }>;
    audioId: z.ZodOptional<z.ZodString>;
    sha256: z.ZodOptional<z.ZodString>;
    startSeconds: z.ZodOptional<z.ZodNumber>;
    endSeconds: z.ZodOptional<z.ZodNumber>;
    text: z.ZodOptional<z.ZodString>;
    showText: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strict>;
export declare const examQuestionAudioSchema: z.ZodObject<{
    bookId: z.ZodString;
    audioId: z.ZodString;
    sha256: z.ZodString;
    title: z.ZodString;
    segmentStart: z.ZodOptional<z.ZodNumber>;
    segmentEnd: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>;
export declare const examQuestionSchema: z.ZodObject<{
    id: z.ZodString;
    kind: z.ZodEnum<{
        fill: "fill";
        "single-choice": "single-choice";
        "true-false": "true-false";
        calculation: "calculation";
    }>;
    prompt: z.ZodString;
    options: z.ZodDefault<z.ZodArray<z.ZodString>>;
    maxPoints: z.ZodNumber;
    acceptedAnswers: z.ZodArray<z.ZodString>;
    hint: z.ZodDefault<z.ZodString>;
    normalizeSpaces: z.ZodDefault<z.ZodBoolean>;
    caseSensitive: z.ZodDefault<z.ZodBoolean>;
    answerRules: z.ZodOptional<z.ZodObject<{
        caseSensitive: z.ZodDefault<z.ZodBoolean>;
        ignoreSpaces: z.ZodDefault<z.ZodBoolean>;
        ignorePunctuation: z.ZodDefault<z.ZodBoolean>;
        ignoreHyphen: z.ZodDefault<z.ZodBoolean>;
        contractionInsensitive: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strict>>;
    audio: z.ZodOptional<z.ZodObject<{
        bookId: z.ZodString;
        audioId: z.ZodString;
        sha256: z.ZodString;
        title: z.ZodString;
        segmentStart: z.ZodOptional<z.ZodNumber>;
        segmentEnd: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>>;
    audioPrompt: z.ZodOptional<z.ZodObject<{
        kind: z.ZodEnum<{
            recording: "recording";
            tts: "tts";
        }>;
        audioId: z.ZodOptional<z.ZodString>;
        sha256: z.ZodOptional<z.ZodString>;
        startSeconds: z.ZodOptional<z.ZodNumber>;
        endSeconds: z.ZodOptional<z.ZodNumber>;
        text: z.ZodOptional<z.ZodString>;
        showText: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strict>>;
    rubric: z.ZodString;
    concepts: z.ZodArray<z.ZodObject<{
        bookId: z.ZodString;
        indexSha256: z.ZodString;
        lessonId: z.ZodString;
        conceptId: z.ZodString;
        conceptTitle: z.ZodString;
        pageId: z.ZodOptional<z.ZodString>;
        contentSha256: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** One paper question with scoring rules and references to reviewed textbook concepts. */
export type ExamQuestion = z.infer<typeof examQuestionSchema>;
export declare const examRulesSchema: z.ZodObject<{
    kind: z.ZodEnum<{
        quiz: "quiz";
        exam: "exam";
    }>;
    feedback: z.ZodEnum<{
        "per-question": "per-question";
        "after-submit": "after-submit";
    }>;
    timeLimitMinutes: z.ZodNullable<z.ZodNumber>;
    hintsAllowed: z.ZodBoolean;
}, z.core.$strict>;
export type ExamRules = z.infer<typeof examRulesSchema>;
export declare const attemptModeSchema: z.ZodEnum<{
    online: "online";
    paper: "paper";
}>;
export declare const examVersionSchema: z.ZodObject<{
    paperId: z.ZodString;
    title: z.ZodString;
    subject: z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    bookId: z.ZodString;
    firstMode: z.ZodDefault<z.ZodEnum<{
        online: "online";
        paper: "paper";
    }>>;
    scopeTitle: z.ZodString;
    rules: z.ZodObject<{
        kind: z.ZodEnum<{
            quiz: "quiz";
            exam: "exam";
        }>;
        feedback: z.ZodEnum<{
            "per-question": "per-question";
            "after-submit": "after-submit";
        }>;
        timeLimitMinutes: z.ZodNullable<z.ZodNumber>;
        hintsAllowed: z.ZodBoolean;
    }, z.core.$strict>;
    questions: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        kind: z.ZodEnum<{
            fill: "fill";
            "single-choice": "single-choice";
            "true-false": "true-false";
            calculation: "calculation";
        }>;
        prompt: z.ZodString;
        options: z.ZodDefault<z.ZodArray<z.ZodString>>;
        maxPoints: z.ZodNumber;
        acceptedAnswers: z.ZodArray<z.ZodString>;
        hint: z.ZodDefault<z.ZodString>;
        normalizeSpaces: z.ZodDefault<z.ZodBoolean>;
        caseSensitive: z.ZodDefault<z.ZodBoolean>;
        answerRules: z.ZodOptional<z.ZodObject<{
            caseSensitive: z.ZodDefault<z.ZodBoolean>;
            ignoreSpaces: z.ZodDefault<z.ZodBoolean>;
            ignorePunctuation: z.ZodDefault<z.ZodBoolean>;
            ignoreHyphen: z.ZodDefault<z.ZodBoolean>;
            contractionInsensitive: z.ZodDefault<z.ZodBoolean>;
        }, z.core.$strict>>;
        audio: z.ZodOptional<z.ZodObject<{
            bookId: z.ZodString;
            audioId: z.ZodString;
            sha256: z.ZodString;
            title: z.ZodString;
            segmentStart: z.ZodOptional<z.ZodNumber>;
            segmentEnd: z.ZodOptional<z.ZodNumber>;
        }, z.core.$strict>>;
        audioPrompt: z.ZodOptional<z.ZodObject<{
            kind: z.ZodEnum<{
                recording: "recording";
                tts: "tts";
            }>;
            audioId: z.ZodOptional<z.ZodString>;
            sha256: z.ZodOptional<z.ZodString>;
            startSeconds: z.ZodOptional<z.ZodNumber>;
            endSeconds: z.ZodOptional<z.ZodNumber>;
            text: z.ZodOptional<z.ZodString>;
            showText: z.ZodDefault<z.ZodBoolean>;
        }, z.core.$strict>>;
        rubric: z.ZodString;
        concepts: z.ZodArray<z.ZodObject<{
            bookId: z.ZodString;
            indexSha256: z.ZodString;
            lessonId: z.ZodString;
            conceptId: z.ZodString;
            conceptTitle: z.ZodString;
            pageId: z.ZodOptional<z.ZodString>;
            contentSha256: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    totalPoints: z.ZodNumber;
}, z.core.$strict>;
/** Complete content snapshot saved as a draft or sealed Study paper version. */
export type ExamVersion = z.infer<typeof examVersionSchema>;
export declare const answerInputSchema: z.ZodObject<{
    questionId: z.ZodString;
    response: z.ZodString;
    hintCount: z.ZodDefault<z.ZodNumber>;
    updatedAt: z.ZodNumber;
}, z.core.$strict>;
export type ExamAnswerInput = z.infer<typeof answerInputSchema>;
export declare const answerStatusSchema: z.ZodEnum<{
    blank: "blank";
    pending: "pending";
    correct: "correct";
    incorrect: "incorrect";
    partial: "partial";
    unreadable: "unreadable";
}>;
export declare const reviewedAnswerSchema: z.ZodObject<{
    questionId: z.ZodString;
    response: z.ZodString;
    status: z.ZodEnum<{
        blank: "blank";
        pending: "pending";
        correct: "correct";
        incorrect: "incorrect";
        partial: "partial";
        unreadable: "unreadable";
    }>;
    score: z.ZodNullable<z.ZodNumber>;
    reason: z.ZodString;
}, z.core.$strict>;
/** One transcribed or online response with its current review status and score. */
export type ReviewedAnswer = z.infer<typeof reviewedAnswerSchema>;
export declare const examPhotoSchema: z.ZodObject<{
    id: z.ZodString;
    attemptId: z.ZodString;
    pageNumber: z.ZodNumber;
    sha256: z.ZodString;
    mediaType: z.ZodEnum<{
        "image/jpeg": "image/jpeg";
        "image/png": "image/png";
        "image/webp": "image/webp";
    }>;
    state: z.ZodEnum<{
        received: "received";
        rejected: "rejected";
        selected: "selected";
    }>;
    createdAt: z.ZodNumber;
}, z.core.$strict>;
/** Retained source image metadata for one page of a paper attempt. */
export type ExamPhoto = z.infer<typeof examPhotoSchema>;
/** Summary of a paper's latest version and most recent attempt. */
export interface ExamPaperCard {
    id: string;
    title: string;
    subject: ExamVersion['subject'];
    bookId: string;
    versionId: string;
    versionNumber: number;
    sealed: boolean;
    state: 'draft' | 'in-progress' | 'awaiting-pages' | 'submitted' | 'review' | 'confirmed';
    questionCount: number;
    totalPoints: number;
    latestAttemptId?: string;
    createdAt: number;
}
/** Current answers, review state, photos and result for one online or paper attempt. */
export interface ExamAttemptView {
    id: string;
    code: string;
    paperId: string;
    versionId: string;
    versionNumber: number;
    title: string;
    subject: ExamVersion['subject'];
    scopeTitle: string;
    mode: z.infer<typeof attemptModeSchema>;
    state: 'in-progress' | 'awaiting-pages' | 'submitted' | 'review' | 'confirmed';
    startedAt: number;
    expectedPageCount: number;
    submittedAt?: number;
    actualDate?: string;
    durationMinutes?: number;
    answers: ExamAnswerInput[];
    review: ReviewedAnswer[];
    photos: ExamPhoto[];
    result?: {
        score: number;
        totalPoints: number;
        confirmedAt: number;
        reviewerSessionId: string;
    };
    feedback?: ReviewedAnswer[];
    rowRevision: number;
}
export declare const examCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"list">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"get-version">;
    versionId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"get-attempt">;
    attemptId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"save-draft">;
    requestId: z.ZodString;
    version: z.ZodObject<{
        paperId: z.ZodString;
        title: z.ZodString;
        subject: z.ZodEnum<{
            other: "other";
            chinese: "chinese";
            math: "math";
            english: "english";
        }>;
        bookId: z.ZodString;
        firstMode: z.ZodDefault<z.ZodEnum<{
            online: "online";
            paper: "paper";
        }>>;
        scopeTitle: z.ZodString;
        rules: z.ZodObject<{
            kind: z.ZodEnum<{
                quiz: "quiz";
                exam: "exam";
            }>;
            feedback: z.ZodEnum<{
                "per-question": "per-question";
                "after-submit": "after-submit";
            }>;
            timeLimitMinutes: z.ZodNullable<z.ZodNumber>;
            hintsAllowed: z.ZodBoolean;
        }, z.core.$strict>;
        questions: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            kind: z.ZodEnum<{
                fill: "fill";
                "single-choice": "single-choice";
                "true-false": "true-false";
                calculation: "calculation";
            }>;
            prompt: z.ZodString;
            options: z.ZodDefault<z.ZodArray<z.ZodString>>;
            maxPoints: z.ZodNumber;
            acceptedAnswers: z.ZodArray<z.ZodString>;
            hint: z.ZodDefault<z.ZodString>;
            normalizeSpaces: z.ZodDefault<z.ZodBoolean>;
            caseSensitive: z.ZodDefault<z.ZodBoolean>;
            answerRules: z.ZodOptional<z.ZodObject<{
                caseSensitive: z.ZodDefault<z.ZodBoolean>;
                ignoreSpaces: z.ZodDefault<z.ZodBoolean>;
                ignorePunctuation: z.ZodDefault<z.ZodBoolean>;
                ignoreHyphen: z.ZodDefault<z.ZodBoolean>;
                contractionInsensitive: z.ZodDefault<z.ZodBoolean>;
            }, z.core.$strict>>;
            audio: z.ZodOptional<z.ZodObject<{
                bookId: z.ZodString;
                audioId: z.ZodString;
                sha256: z.ZodString;
                title: z.ZodString;
                segmentStart: z.ZodOptional<z.ZodNumber>;
                segmentEnd: z.ZodOptional<z.ZodNumber>;
            }, z.core.$strict>>;
            audioPrompt: z.ZodOptional<z.ZodObject<{
                kind: z.ZodEnum<{
                    recording: "recording";
                    tts: "tts";
                }>;
                audioId: z.ZodOptional<z.ZodString>;
                sha256: z.ZodOptional<z.ZodString>;
                startSeconds: z.ZodOptional<z.ZodNumber>;
                endSeconds: z.ZodOptional<z.ZodNumber>;
                text: z.ZodOptional<z.ZodString>;
                showText: z.ZodDefault<z.ZodBoolean>;
            }, z.core.$strict>>;
            rubric: z.ZodString;
            concepts: z.ZodArray<z.ZodObject<{
                bookId: z.ZodString;
                indexSha256: z.ZodString;
                lessonId: z.ZodString;
                conceptId: z.ZodString;
                conceptTitle: z.ZodString;
                pageId: z.ZodOptional<z.ZodString>;
                contentSha256: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        totalPoints: z.ZodNumber;
    }, z.core.$strict>;
    versionId: z.ZodOptional<z.ZodString>;
    revision: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"seal">;
    requestId: z.ZodString;
    paperId: z.ZodString;
    versionId: z.ZodString;
    revision: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"new-version">;
    requestId: z.ZodString;
    paperId: z.ZodString;
    versionId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"start">;
    requestId: z.ZodString;
    paperId: z.ZodString;
    versionId: z.ZodString;
    mode: z.ZodEnum<{
        online: "online";
        paper: "paper";
    }>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"answer">;
    requestId: z.ZodString;
    attemptId: z.ZodString;
    answer: z.ZodObject<{
        questionId: z.ZodString;
        response: z.ZodString;
        hintCount: z.ZodDefault<z.ZodNumber>;
        updatedAt: z.ZodNumber;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"hint">;
    requestId: z.ZodString;
    attemptId: z.ZodString;
    questionId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"submit">;
    requestId: z.ZodString;
    attemptId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"review">;
    requestId: z.ZodString;
    attemptId: z.ZodString;
    revision: z.ZodNumber;
    actualDate: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    durationMinutes: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    answers: z.ZodArray<z.ZodObject<{
        questionId: z.ZodString;
        response: z.ZodString;
        status: z.ZodEnum<{
            blank: "blank";
            pending: "pending";
            correct: "correct";
            incorrect: "incorrect";
            partial: "partial";
            unreadable: "unreadable";
        }>;
        score: z.ZodNullable<z.ZodNumber>;
        reason: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"confirm">;
    requestId: z.ZodString;
    attemptId: z.ZodString;
    revision: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"correct">;
    requestId: z.ZodString;
    attemptId: z.ZodString;
    question: z.ZodObject<{
        questionId: z.ZodString;
        response: z.ZodString;
        status: z.ZodEnum<{
            blank: "blank";
            pending: "pending";
            correct: "correct";
            incorrect: "incorrect";
            partial: "partial";
            unreadable: "unreadable";
        }>;
        score: z.ZodNullable<z.ZodNumber>;
        reason: z.ZodString;
    }, z.core.$strict>;
    revision: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"recognize">;
    requestId: z.ZodString;
    attemptId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"select-photo">;
    requestId: z.ZodString;
    attemptId: z.ZodString;
    pageNumber: z.ZodNumber;
    photoId: z.ZodString;
    revision: z.ZodNumber;
}, z.core.$strict>], "action">;
/** Validated read or mutation request for a paper or attempt in one workspace. */
export type ExamCommand = z.infer<typeof examCommandSchema>;
export declare const examGenerationSchema: z.ZodObject<{
    requestId: z.ZodString;
    paperId: z.ZodString;
    title: z.ZodString;
    subject: z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    bookId: z.ZodString;
    firstMode: z.ZodEnum<{
        online: "online";
        paper: "paper";
    }>;
    scopeTitle: z.ZodString;
    indexSha256: z.ZodString;
    lessonIds: z.ZodArray<z.ZodString>;
    conceptIds: z.ZodArray<z.ZodString>;
    rules: z.ZodObject<{
        kind: z.ZodEnum<{
            quiz: "quiz";
            exam: "exam";
        }>;
        feedback: z.ZodEnum<{
            "per-question": "per-question";
            "after-submit": "after-submit";
        }>;
        timeLimitMinutes: z.ZodNullable<z.ZodNumber>;
        hintsAllowed: z.ZodBoolean;
    }, z.core.$strict>;
    questionKinds: z.ZodArray<z.ZodEnum<{
        fill: "fill";
        "single-choice": "single-choice";
        "true-false": "true-false";
        calculation: "calculation";
    }>>;
    questionCount: z.ZodNumber;
    totalPoints: z.ZodNumber;
}, z.core.$strict>;
/** Generation constraints tied to a confirmed textbook index and selected concepts. */
export type ExamGenerationRequest = z.infer<typeof examGenerationSchema>;
/** Persisted version identity and revision returned after saving or sealing a paper. */
export interface ExamVersionReceipt {
    paperId: string;
    versionId: string;
    versionNumber: number;
    sealed: boolean;
    version: ExamVersion;
    revision: number;
}
export interface ExamHintReceipt {
    attemptId: string;
    questionId: string;
    hintCount: number;
    hint: string;
}
/** Number of questions placed on each printed exam page. */
export declare const QUESTIONS_PER_EXAM_PAGE = 3;
/** Reply from a paper command: list, version, attempt or recorded hint. */
export type ExamCommandResult = {
    papers: ExamPaperCard[];
    attempts: ExamAttemptView[];
    workspaceId?: string;
} | ExamVersionReceipt | ExamAttemptView | ExamHintReceipt;
export {};
//# sourceMappingURL=schema.d.ts.map