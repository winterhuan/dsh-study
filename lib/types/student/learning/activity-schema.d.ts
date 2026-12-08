/** Short learning activities keep source versions, answers and tutoring separate from classrooms. */
import { z } from 'zod';
export declare const ownerSchema: z.ZodObject<{
    learnerId: z.ZodString;
    termId: z.ZodString;
}, z.core.$strict>;
export type LearningOwner = z.infer<typeof ownerSchema>;
export declare const selectionSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    kind: z.ZodLiteral<"passage">;
}, z.core.$strict>, z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    kind: z.ZodLiteral<"audio">;
    audioId: z.ZodString;
    sha256: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"mistake">;
    mistakeId: z.ZodString;
    revision: z.ZodNumber;
}, z.core.$strict>], "kind">;
export type ActivitySelection = z.infer<typeof selectionSchema>;
export declare const segmentSchema: z.ZodObject<{
    id: z.ZodString;
    start: z.ZodNumber;
    end: z.ZodNumber;
    text: z.ZodString;
}, z.core.$strict>;
export declare const transcriptSchema: z.ZodObject<{
    audioId: z.ZodString;
    sha256: z.ZodString;
    revision: z.ZodNumber;
    duration: z.ZodNumber;
    state: z.ZodEnum<{
        stale: "stale";
        draft: "draft";
        reviewed: "reviewed";
    }>;
    segments: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        start: z.ZodNumber;
        end: z.ZodNumber;
        text: z.ZodString;
    }, z.core.$strict>>;
    reviewedAt: z.ZodNullable<z.ZodNumber>;
}, z.core.$strict>;
/** Timestamped audio text with an explicit human review state. */
export type AudioTranscript = z.infer<typeof transcriptSchema>;
export declare const sourceSchema: z.ZodObject<{
    title: z.ZodString;
    subject: z.ZodString;
    hash: z.ZodString;
    selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"passage">;
    }, z.core.$strict>, z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"audio">;
        audioId: z.ZodString;
        sha256: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"mistake">;
        mistakeId: z.ZodString;
        revision: z.ZodNumber;
    }, z.core.$strict>], "kind">;
    text: z.ZodString;
    images: z.ZodArray<z.ZodObject<{
        hash: z.ZodString;
        label: z.ZodString;
    }, z.core.$strict>>;
    audio: z.ZodOptional<z.ZodObject<{
        id: z.ZodString;
        bookId: z.ZodString;
        lessonId: z.ZodString;
        pageIds: z.ZodArray<z.ZodString>;
        title: z.ZodString;
        description: z.ZodString;
        filename: z.ZodString;
        path: z.ZodString;
        sha256: z.ZodString;
        mediaType: z.ZodEnum<{
            "audio/mp4": "audio/mp4";
            "audio/mpeg": "audio/mpeg";
            "audio/wav": "audio/wav";
        }>;
        byteLength: z.ZodNumber;
        duration: z.ZodNumber;
        createdAt: z.ZodNumber;
    }, z.core.$strict>>;
    transcript: z.ZodOptional<z.ZodObject<{
        audioId: z.ZodString;
        sha256: z.ZodString;
        revision: z.ZodNumber;
        duration: z.ZodNumber;
        state: z.ZodEnum<{
            stale: "stale";
            draft: "draft";
            reviewed: "reviewed";
        }>;
        segments: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            start: z.ZodNumber;
            end: z.ZodNumber;
            text: z.ZodString;
        }, z.core.$strict>>;
        reviewedAt: z.ZodNullable<z.ZodNumber>;
    }, z.core.$strict>>;
    original: z.ZodOptional<z.ZodObject<{
        answer: z.ZodString;
        reference: z.ZodString;
        note: z.ZodString;
        grading: z.ZodEnum<{
            teacher: "teacher";
            parent: "parent";
            self: "self";
        }>;
        judgment: z.ZodEnum<{
            unknown: "unknown";
            wrong: "wrong";
            partial: "partial";
        }>;
    }, z.core.$strict>>;
}, z.core.$strict>;
export type ActivitySource = z.infer<typeof sourceSchema>;
export declare const questionInputSchema: z.ZodObject<{
    prompt: z.ZodString;
    type: z.ZodEnum<{
        text: "text";
        single: "single";
        multiple: "multiple";
    }>;
    options: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        text: z.ZodString;
    }, z.core.$strict>>>;
    hints: z.ZodDefault<z.ZodArray<z.ZodString>>;
    presentation: z.ZodDefault<z.ZodEnum<{
        native: "native";
        card: "card";
    }>>;
    relatedQuestionId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type QuestionInput = z.infer<typeof questionInputSchema>;
export declare const questionSchema: z.ZodObject<{
    prompt: z.ZodString;
    type: z.ZodEnum<{
        text: "text";
        single: "single";
        multiple: "multiple";
    }>;
    options: z.ZodDefault<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        text: z.ZodString;
    }, z.core.$strict>>>;
    hints: z.ZodDefault<z.ZodArray<z.ZodString>>;
    presentation: z.ZodDefault<z.ZodEnum<{
        native: "native";
        card: "card";
    }>>;
    relatedQuestionId: z.ZodOptional<z.ZodString>;
    id: z.ZodString;
    revision: z.ZodLiteral<1>;
    instance: z.ZodString;
    nonce: z.ZodString;
    originId: z.ZodString;
    accepting: z.ZodBoolean;
    createdAt: z.ZodNumber;
}, z.core.$strict>;
export type ActivityQuestion = z.infer<typeof questionSchema>;
export declare const checkpointSchema: z.ZodObject<{
    questionId: z.ZodOptional<z.ZodString>;
    draft: z.ZodDefault<z.ZodString>;
    choices: z.ZodDefault<z.ZodArray<z.ZodString>>;
    hints: z.ZodDefault<z.ZodArray<z.ZodNumber>>;
    audioPosition: z.ZodDefault<z.ZodNumber>;
    segmentId: z.ZodOptional<z.ZodString>;
    speed: z.ZodDefault<z.ZodNumber>;
    loop: z.ZodDefault<z.ZodBoolean>;
    hideText: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strict>;
export type ActivityCheckpoint = z.infer<typeof checkpointSchema>;
export declare const feedbackSchema: z.ZodObject<{
    id: z.ZodString;
    source: z.ZodEnum<{
        parent: "parent";
        tutor: "tutor";
    }>;
    judgment: z.ZodEnum<{
        unknown: "unknown";
        resolved: "resolved";
        "needs-help": "needs-help";
    }>;
    text: z.ZodString;
    at: z.ZodNumber;
}, z.core.$strict>;
export declare const attemptSchema: z.ZodObject<{
    id: z.ZodString;
    questionId: z.ZodString;
    questionRevision: z.ZodLiteral<1>;
    answer: z.ZodUnion<readonly [z.ZodString, z.ZodArray<z.ZodString>]>;
    skipped: z.ZodBoolean;
    hints: z.ZodArray<z.ZodNumber>;
    at: z.ZodNumber;
    feedback: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        source: z.ZodEnum<{
            parent: "parent";
            tutor: "tutor";
        }>;
        judgment: z.ZodEnum<{
            unknown: "unknown";
            resolved: "resolved";
            "needs-help": "needs-help";
        }>;
        text: z.ZodString;
        at: z.ZodNumber;
    }, z.core.$strict>>;
    deliveryId: z.ZodString;
}, z.core.$strict>;
export type ActivityAttempt = z.infer<typeof attemptSchema>;
export declare const activitySchema: z.ZodObject<{
    id: z.ZodString;
    owner: z.ZodObject<{
        learnerId: z.ZodString;
        termId: z.ZodString;
    }, z.core.$strict>;
    sessionId: z.ZodString;
    source: z.ZodObject<{
        title: z.ZodString;
        subject: z.ZodString;
        hash: z.ZodString;
        selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            kind: z.ZodLiteral<"passage">;
        }, z.core.$strict>, z.ZodObject<{
            bookId: z.ZodString;
            lessonId: z.ZodString;
            indexSha256: z.ZodString;
            kind: z.ZodLiteral<"audio">;
            audioId: z.ZodString;
            sha256: z.ZodString;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"mistake">;
            mistakeId: z.ZodString;
            revision: z.ZodNumber;
        }, z.core.$strict>], "kind">;
        text: z.ZodString;
        images: z.ZodArray<z.ZodObject<{
            hash: z.ZodString;
            label: z.ZodString;
        }, z.core.$strict>>;
        audio: z.ZodOptional<z.ZodObject<{
            id: z.ZodString;
            bookId: z.ZodString;
            lessonId: z.ZodString;
            pageIds: z.ZodArray<z.ZodString>;
            title: z.ZodString;
            description: z.ZodString;
            filename: z.ZodString;
            path: z.ZodString;
            sha256: z.ZodString;
            mediaType: z.ZodEnum<{
                "audio/mp4": "audio/mp4";
                "audio/mpeg": "audio/mpeg";
                "audio/wav": "audio/wav";
            }>;
            byteLength: z.ZodNumber;
            duration: z.ZodNumber;
            createdAt: z.ZodNumber;
        }, z.core.$strict>>;
        transcript: z.ZodOptional<z.ZodObject<{
            audioId: z.ZodString;
            sha256: z.ZodString;
            revision: z.ZodNumber;
            duration: z.ZodNumber;
            state: z.ZodEnum<{
                stale: "stale";
                draft: "draft";
                reviewed: "reviewed";
            }>;
            segments: z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                start: z.ZodNumber;
                end: z.ZodNumber;
                text: z.ZodString;
            }, z.core.$strict>>;
            reviewedAt: z.ZodNullable<z.ZodNumber>;
        }, z.core.$strict>>;
        original: z.ZodOptional<z.ZodObject<{
            answer: z.ZodString;
            reference: z.ZodString;
            note: z.ZodString;
            grading: z.ZodEnum<{
                teacher: "teacher";
                parent: "parent";
                self: "self";
            }>;
            judgment: z.ZodEnum<{
                unknown: "unknown";
                wrong: "wrong";
                partial: "partial";
            }>;
        }, z.core.$strict>>;
    }, z.core.$strict>;
    state: z.ZodEnum<{
        active: "active";
        paused: "paused";
        ended: "ended";
    }>;
    revision: z.ZodNumber;
    createdAt: z.ZodNumber;
    updatedAt: z.ZodNumber;
    checkpoint: z.ZodObject<{
        questionId: z.ZodOptional<z.ZodString>;
        draft: z.ZodDefault<z.ZodString>;
        choices: z.ZodDefault<z.ZodArray<z.ZodString>>;
        hints: z.ZodDefault<z.ZodArray<z.ZodNumber>>;
        audioPosition: z.ZodDefault<z.ZodNumber>;
        segmentId: z.ZodOptional<z.ZodString>;
        speed: z.ZodDefault<z.ZodNumber>;
        loop: z.ZodDefault<z.ZodBoolean>;
        hideText: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strict>;
    questions: z.ZodArray<z.ZodObject<{
        prompt: z.ZodString;
        type: z.ZodEnum<{
            text: "text";
            single: "single";
            multiple: "multiple";
        }>;
        options: z.ZodDefault<z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            text: z.ZodString;
        }, z.core.$strict>>>;
        hints: z.ZodDefault<z.ZodArray<z.ZodString>>;
        presentation: z.ZodDefault<z.ZodEnum<{
            native: "native";
            card: "card";
        }>>;
        relatedQuestionId: z.ZodOptional<z.ZodString>;
        id: z.ZodString;
        revision: z.ZodLiteral<1>;
        instance: z.ZodString;
        nonce: z.ZodString;
        originId: z.ZodString;
        accepting: z.ZodBoolean;
        createdAt: z.ZodNumber;
    }, z.core.$strict>>;
    attempts: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        questionId: z.ZodString;
        questionRevision: z.ZodLiteral<1>;
        answer: z.ZodUnion<readonly [z.ZodString, z.ZodArray<z.ZodString>]>;
        skipped: z.ZodBoolean;
        hints: z.ZodArray<z.ZodNumber>;
        at: z.ZodNumber;
        feedback: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            source: z.ZodEnum<{
                parent: "parent";
                tutor: "tutor";
            }>;
            judgment: z.ZodEnum<{
                unknown: "unknown";
                resolved: "resolved";
                "needs-help": "needs-help";
            }>;
            text: z.ZodString;
            at: z.ZodNumber;
        }, z.core.$strict>>;
        deliveryId: z.ZodString;
    }, z.core.$strict>>;
    events: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        kind: z.ZodEnum<{
            played: "played";
            "read-aloud": "read-aloud";
            "not-heard": "not-heard";
            heard: "heard";
        }>;
        segmentId: z.ZodOptional<z.ZodString>;
        at: z.ZodNumber;
    }, z.core.$strict>>;
    relatedActivityId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
export type LearningActivity = z.infer<typeof activitySchema>;
export declare const learningCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"start">;
    requestId: z.ZodString;
    selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"passage">;
    }, z.core.$strict>, z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"audio">;
        audioId: z.ZodString;
        sha256: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"mistake">;
        mistakeId: z.ZodString;
        revision: z.ZodNumber;
    }, z.core.$strict>], "kind">;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    requestId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"checkpoint">;
    checkpoint: z.ZodObject<{
        questionId: z.ZodOptional<z.ZodString>;
        draft: z.ZodDefault<z.ZodString>;
        choices: z.ZodDefault<z.ZodArray<z.ZodString>>;
        hints: z.ZodDefault<z.ZodArray<z.ZodNumber>>;
        audioPosition: z.ZodDefault<z.ZodNumber>;
        segmentId: z.ZodOptional<z.ZodString>;
        speed: z.ZodDefault<z.ZodNumber>;
        loop: z.ZodDefault<z.ZodBoolean>;
        hideText: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strict>;
    state: z.ZodOptional<z.ZodEnum<{
        active: "active";
        paused: "paused";
        ended: "ended";
    }>>;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    requestId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"answer">;
    questionId: z.ZodString;
    questionRevision: z.ZodLiteral<1>;
    instance: z.ZodString;
    nonce: z.ZodString;
    answer: z.ZodUnion<readonly [z.ZodString, z.ZodArray<z.ZodString>]>;
    skipped: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    requestId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"hint">;
    questionId: z.ZodString;
    hint: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    requestId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"resume">;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    requestId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"retry">;
    questionId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    requestId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"event">;
    kind: z.ZodEnum<{
        played: "played";
        "read-aloud": "read-aloud";
        "not-heard": "not-heard";
        heard: "heard";
    }>;
    segmentId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    id: z.ZodString;
    requestId: z.ZodString;
    revision: z.ZodNumber;
    action: z.ZodLiteral<"confirm">;
    attemptId: z.ZodString;
    judgment: z.ZodEnum<{
        resolved: "resolved";
        "needs-help": "needs-help";
    }>;
    text: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"deliver">;
    id: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"dismiss">;
    evidenceId: z.ZodString;
    requestId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"recommendation">;
    evidenceId: z.ZodString;
    requestId: z.ZodString;
}, z.core.$strict>], "action">;
/** Learner operations authenticated by the owning session. */
export type LearningCommand = z.infer<typeof learningCommandSchema>;
export declare const transcriptCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"read">;
    bookId: z.ZodString;
    audioId: z.ZodString;
    sha256: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"save">;
    bookId: z.ZodString;
    audioId: z.ZodString;
    sha256: z.ZodString;
    revision: z.ZodNumber;
    requestId: z.ZodString;
    segments: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        start: z.ZodNumber;
        end: z.ZodNumber;
        text: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"review">;
    bookId: z.ZodString;
    audioId: z.ZodString;
    sha256: z.ZodString;
    revision: z.ZodNumber;
    requestId: z.ZodString;
}, z.core.$strict>], "action">;
/** Read, revise or explicitly confirm a transcript for exact audio bytes. */
export type TranscriptCommand = z.infer<typeof transcriptCommandSchema>;
/** A bounded sidebar projection points to retained evidence in its original conversation. */
export interface LearningOverview {
    owner: LearningOwner;
    activities: (Pick<LearningActivity, 'id' | 'sessionId' | 'state' | 'revision' | 'updatedAt'> & {
        title: string;
    })[];
    recommendations: LearningRecommendation[];
}
export interface LearningRecommendation {
    id: string;
    activityId: string;
    sessionId: string;
    title: string;
    reason: 'error' | 'hint' | 'listening';
    questionId?: string | undefined;
    attemptId?: string | undefined;
    segmentId?: string | undefined;
    source: 'parent' | 'teacher' | 'self';
    at: number;
}
export type LearningResourceRequest = {
    kind: 'overview';
} | {
    kind: 'activity';
    id: string;
} | {
    kind: 'asset';
    id: string;
    hash: string;
};
/** Saved activity, source availability and pending conversation deliveries. */
export interface LearningActivityView {
    activity: LearningActivity;
    sourceState: 'current' | 'changed' | 'missing';
    delivery: {
        id: string;
        state: 'pending' | 'delivered';
    }[];
}
//# sourceMappingURL=activity-schema.d.ts.map