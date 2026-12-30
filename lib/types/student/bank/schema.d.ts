import { z } from 'zod';
declare const decision: z.ZodObject<{
    id: z.ZodString;
    revision: z.ZodInt;
    status: z.ZodEnum<{
        pending: "pending";
        linked: "linked";
        "no-match": "no-match";
    }>;
    pointIds: z.ZodArray<z.ZodString>;
    newPoints: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strict>;
declare const filter: z.ZodObject<{
    subject: z.ZodOptional<z.ZodEnum<{
        chinese: "chinese";
        math: "math";
        english: "english";
    }>>;
    status: z.ZodOptional<z.ZodEnum<{
        pending: "pending";
        linked: "linked";
        "no-match": "no-match";
    }>>;
    pointId: z.ZodOptional<z.ZodString>;
    bookId: z.ZodOptional<z.ZodString>;
    unitId: z.ZodOptional<z.ZodInt>;
    lessonId: z.ZodOptional<z.ZodString>;
    sectionId: z.ZodOptional<z.ZodString>;
    workbookId: z.ZodOptional<z.ZodString>;
    paperId: z.ZodOptional<z.ZodString>;
    mistakeId: z.ZodOptional<z.ZodString>;
    questionIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
    source: z.ZodOptional<z.ZodEnum<{
        manual: "manual";
        mistakes: "mistakes";
        workbook: "workbook";
        school: "school";
        generated: "generated";
        weak: "weak";
        suggested: "suggested";
        unresolved: "unresolved";
    }>>;
    search: z.ZodOptional<z.ZodString>;
    offset: z.ZodOptional<z.ZodInt>;
}, z.core.$strict>;
declare const grade: z.ZodObject<{
    answerId: z.ZodString;
    judgment: z.ZodEnum<{
        blank: "blank";
        pending: "pending";
        correct: "correct";
        wrong: "wrong";
        partial: "partial";
        unreadable: "unreadable";
    }>;
    score: z.ZodOptional<z.ZodNumber>;
    feedback: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Public requests never accept an owner or a learner ID. */
export declare const bankCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"list">;
    filter: z.ZodObject<{
        subject: z.ZodOptional<z.ZodEnum<{
            chinese: "chinese";
            math: "math";
            english: "english";
        }>>;
        status: z.ZodOptional<z.ZodEnum<{
            pending: "pending";
            linked: "linked";
            "no-match": "no-match";
        }>>;
        pointId: z.ZodOptional<z.ZodString>;
        bookId: z.ZodOptional<z.ZodString>;
        unitId: z.ZodOptional<z.ZodInt>;
        lessonId: z.ZodOptional<z.ZodString>;
        sectionId: z.ZodOptional<z.ZodString>;
        workbookId: z.ZodOptional<z.ZodString>;
        paperId: z.ZodOptional<z.ZodString>;
        mistakeId: z.ZodOptional<z.ZodString>;
        questionIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
        source: z.ZodOptional<z.ZodEnum<{
            manual: "manual";
            mistakes: "mistakes";
            workbook: "workbook";
            school: "school";
            generated: "generated";
            weak: "weak";
            suggested: "suggested";
            unresolved: "unresolved";
        }>>;
        search: z.ZodOptional<z.ZodString>;
        offset: z.ZodOptional<z.ZodInt>;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    pointIds: z.ZodArray<z.ZodString>;
    variantOf: z.ZodOptional<z.ZodString>;
    stem: z.ZodString;
    reference: z.ZodString;
    explanation: z.ZodString;
    type: z.ZodString;
    action: z.ZodLiteral<"add">;
    subject: z.ZodEnum<{
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
}, z.core.$strict>, z.ZodObject<{
    stem: z.ZodString;
    reference: z.ZodString;
    explanation: z.ZodString;
    type: z.ZodString;
    action: z.ZodLiteral<"edit">;
    id: z.ZodString;
    revision: z.ZodInt;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"suggest">;
    questionIds: z.ZodArray<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"review">;
    decisions: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        revision: z.ZodInt;
        status: z.ZodEnum<{
            pending: "pending";
            linked: "linked";
            "no-match": "no-match";
        }>;
        pointIds: z.ZodArray<z.ZodString>;
        newPoints: z.ZodOptional<z.ZodArray<z.ZodString>>;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"start">;
    questionIds: z.ZodArray<z.ZodString>;
    requestId: z.ZodString;
    source: z.ZodEnum<{
        correction: "correction";
        redo: "redo";
        variant: "variant";
        targeted: "targeted";
    }>;
    mistakeIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"open">;
    attemptId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    pause: z.ZodBoolean;
    attemptId: z.ZodString;
    revision: z.ZodInt;
    responses: z.ZodArray<z.ZodObject<{
        answerId: z.ZodString;
        response: z.ZodString;
    }, z.core.$strict>>;
    action: z.ZodLiteral<"save">;
}, z.core.$strict>, z.ZodObject<{
    attemptId: z.ZodString;
    revision: z.ZodInt;
    responses: z.ZodArray<z.ZodObject<{
        answerId: z.ZodString;
        response: z.ZodString;
    }, z.core.$strict>>;
    action: z.ZodLiteral<"submit">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"grade">;
    attemptId: z.ZodString;
    revision: z.ZodInt;
    grades: z.ZodArray<z.ZodObject<{
        answerId: z.ZodString;
        judgment: z.ZodEnum<{
            blank: "blank";
            pending: "pending";
            correct: "correct";
            wrong: "wrong";
            partial: "partial";
            unreadable: "unreadable";
        }>;
        score: z.ZodOptional<z.ZodNumber>;
        feedback: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"paper">;
    questionIds: z.ZodArray<z.ZodString>;
    requestId: z.ZodString;
    bookId: z.ZodOptional<z.ZodString>;
    title: z.ZodString;
    mode: z.ZodEnum<{
        online: "online";
        paper: "paper";
    }>;
}, z.core.$strict>], "action">;
/** Command accepted by the question-bank handler. */
export type BankCommand = z.infer<typeof bankCommandSchema>;
export type BankFilter = z.infer<typeof filter>;
export type BankDecision = z.infer<typeof decision>;
export type BankGrade = z.infer<typeof grade>;
export declare const bankQuestionSchema: z.ZodObject<{
    id: z.ZodString;
    revision: z.ZodInt;
    manual: z.ZodBoolean;
    variant: z.ZodBoolean;
    subject: z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    type: z.ZodString;
    stem: z.ZodString;
    reference: z.ZodString;
    explanation: z.ZodString;
    status: z.ZodEnum<{
        pending: "pending";
        linked: "linked";
        "no-match": "no-match";
    }>;
    points: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        subject: z.ZodEnum<{
            chinese: "chinese";
            math: "math";
            english: "english";
        }>;
        name: z.ZodString;
    }, z.core.$strict>>;
    candidates: z.ZodArray<z.ZodObject<{
        id: z.ZodNullable<z.ZodString>;
        name: z.ZodString;
        reason: z.ZodString;
    }, z.core.$strip>>;
    materials: z.ZodArray<z.ZodObject<{
        pageId: z.ZodString;
        number: z.ZodNumber;
        photoId: z.ZodNullable<z.ZodString>;
        primary: z.ZodBoolean;
    }, z.core.$strip>>;
    answers: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        source: z.ZodString;
        judgment: z.ZodString;
        score: z.ZodNullable<z.ZodNumber>;
        response: z.ZodNullable<z.ZodString>;
        at: z.ZodNullable<z.ZodInt>;
        mistakeId: z.ZodNullable<z.ZodString>;
        confirmed: z.ZodBoolean;
        correctedResponse: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    sections: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        title: z.ZodString;
        workbook: z.ZodString;
        number: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type BankQuestion = z.infer<typeof bankQuestionSchema>;
export declare const bankActivitySchema: z.ZodObject<{
    id: z.ZodString;
    revision: z.ZodInt;
    source: z.ZodString;
    status: z.ZodString;
    score: z.ZodNullable<z.ZodNumber>;
    startedAt: z.ZodInt;
    items: z.ZodArray<z.ZodObject<{
        answerId: z.ZodString;
        questionId: z.ZodString;
        materials: z.ZodArray<z.ZodObject<{
            pageId: z.ZodString;
            number: z.ZodNumber;
            photoId: z.ZodNullable<z.ZodString>;
            primary: z.ZodBoolean;
        }, z.core.$strip>>;
        stem: z.ZodString;
        response: z.ZodNullable<z.ZodString>;
        judgment: z.ZodString;
        score: z.ZodNullable<z.ZodNumber>;
        reference: z.ZodNullable<z.ZodString>;
        explanation: z.ZodNullable<z.ZodString>;
        feedback: z.ZodNullable<z.ZodString>;
        mistakeId: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type BankActivity = z.infer<typeof bankActivitySchema>;
export declare const listSchema: z.ZodObject<{
    kind: z.ZodLiteral<"list">;
    total: z.ZodInt;
    offset: z.ZodInt;
    pending: z.ZodInt;
    questions: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        revision: z.ZodInt;
        manual: z.ZodBoolean;
        variant: z.ZodBoolean;
        subject: z.ZodEnum<{
            other: "other";
            chinese: "chinese";
            math: "math";
            english: "english";
        }>;
        type: z.ZodString;
        stem: z.ZodString;
        reference: z.ZodString;
        explanation: z.ZodString;
        status: z.ZodEnum<{
            pending: "pending";
            linked: "linked";
            "no-match": "no-match";
        }>;
        points: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            subject: z.ZodEnum<{
                chinese: "chinese";
                math: "math";
                english: "english";
            }>;
            name: z.ZodString;
        }, z.core.$strict>>;
        candidates: z.ZodArray<z.ZodObject<{
            id: z.ZodNullable<z.ZodString>;
            name: z.ZodString;
            reason: z.ZodString;
        }, z.core.$strip>>;
        materials: z.ZodArray<z.ZodObject<{
            pageId: z.ZodString;
            number: z.ZodNumber;
            photoId: z.ZodNullable<z.ZodString>;
            primary: z.ZodBoolean;
        }, z.core.$strip>>;
        answers: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            source: z.ZodString;
            judgment: z.ZodString;
            score: z.ZodNullable<z.ZodNumber>;
            response: z.ZodNullable<z.ZodString>;
            at: z.ZodNullable<z.ZodInt>;
            mistakeId: z.ZodNullable<z.ZodString>;
            confirmed: z.ZodBoolean;
            correctedResponse: z.ZodNullable<z.ZodString>;
        }, z.core.$strip>>;
        sections: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            title: z.ZodString;
            workbook: z.ZodString;
            number: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
    points: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        subject: z.ZodEnum<{
            chinese: "chinese";
            math: "math";
            english: "english";
        }>;
        name: z.ZodString;
    }, z.core.$strict>>;
    open: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        source: z.ZodString;
        status: z.ZodString;
        startedAt: z.ZodInt;
        count: z.ZodInt;
    }, z.core.$strip>>;
    books: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        title: z.ZodString;
        subject: z.ZodString;
    }, z.core.$strip>>;
    units: z.ZodArray<z.ZodObject<{
        id: z.ZodInt;
        bookId: z.ZodString;
        title: z.ZodString;
    }, z.core.$strip>>;
    lessons: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        bookId: z.ZodString;
        unitId: z.ZodNullable<z.ZodInt>;
        title: z.ZodString;
    }, z.core.$strip>>;
    workbooks: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        bookId: z.ZodString;
        title: z.ZodString;
    }, z.core.$strip>>;
    sections: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        workbookId: z.ZodString;
        title: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type BankList = z.infer<typeof listSchema>;
export declare const bankReplySchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"list">;
    total: z.ZodInt;
    offset: z.ZodInt;
    pending: z.ZodInt;
    questions: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        revision: z.ZodInt;
        manual: z.ZodBoolean;
        variant: z.ZodBoolean;
        subject: z.ZodEnum<{
            other: "other";
            chinese: "chinese";
            math: "math";
            english: "english";
        }>;
        type: z.ZodString;
        stem: z.ZodString;
        reference: z.ZodString;
        explanation: z.ZodString;
        status: z.ZodEnum<{
            pending: "pending";
            linked: "linked";
            "no-match": "no-match";
        }>;
        points: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            subject: z.ZodEnum<{
                chinese: "chinese";
                math: "math";
                english: "english";
            }>;
            name: z.ZodString;
        }, z.core.$strict>>;
        candidates: z.ZodArray<z.ZodObject<{
            id: z.ZodNullable<z.ZodString>;
            name: z.ZodString;
            reason: z.ZodString;
        }, z.core.$strip>>;
        materials: z.ZodArray<z.ZodObject<{
            pageId: z.ZodString;
            number: z.ZodNumber;
            photoId: z.ZodNullable<z.ZodString>;
            primary: z.ZodBoolean;
        }, z.core.$strip>>;
        answers: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            source: z.ZodString;
            judgment: z.ZodString;
            score: z.ZodNullable<z.ZodNumber>;
            response: z.ZodNullable<z.ZodString>;
            at: z.ZodNullable<z.ZodInt>;
            mistakeId: z.ZodNullable<z.ZodString>;
            confirmed: z.ZodBoolean;
            correctedResponse: z.ZodNullable<z.ZodString>;
        }, z.core.$strip>>;
        sections: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            title: z.ZodString;
            workbook: z.ZodString;
            number: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
    points: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        subject: z.ZodEnum<{
            chinese: "chinese";
            math: "math";
            english: "english";
        }>;
        name: z.ZodString;
    }, z.core.$strict>>;
    open: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        source: z.ZodString;
        status: z.ZodString;
        startedAt: z.ZodInt;
        count: z.ZodInt;
    }, z.core.$strip>>;
    books: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        title: z.ZodString;
        subject: z.ZodString;
    }, z.core.$strip>>;
    units: z.ZodArray<z.ZodObject<{
        id: z.ZodInt;
        bookId: z.ZodString;
        title: z.ZodString;
    }, z.core.$strip>>;
    lessons: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        bookId: z.ZodString;
        unitId: z.ZodNullable<z.ZodInt>;
        title: z.ZodString;
    }, z.core.$strip>>;
    workbooks: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        bookId: z.ZodString;
        title: z.ZodString;
    }, z.core.$strip>>;
    sections: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        workbookId: z.ZodString;
        title: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"activity">;
    activity: z.ZodObject<{
        id: z.ZodString;
        revision: z.ZodInt;
        source: z.ZodString;
        status: z.ZodString;
        score: z.ZodNullable<z.ZodNumber>;
        startedAt: z.ZodInt;
        items: z.ZodArray<z.ZodObject<{
            answerId: z.ZodString;
            questionId: z.ZodString;
            materials: z.ZodArray<z.ZodObject<{
                pageId: z.ZodString;
                number: z.ZodNumber;
                photoId: z.ZodNullable<z.ZodString>;
                primary: z.ZodBoolean;
            }, z.core.$strip>>;
            stem: z.ZodString;
            response: z.ZodNullable<z.ZodString>;
            judgment: z.ZodString;
            score: z.ZodNullable<z.ZodNumber>;
            reference: z.ZodNullable<z.ZodString>;
            explanation: z.ZodNullable<z.ZodString>;
            feedback: z.ZodNullable<z.ZodString>;
            mistakeId: z.ZodNullable<z.ZodString>;
        }, z.core.$strip>>;
    }, z.core.$strip>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"saved">;
    questionIds: z.ZodArray<z.ZodString>;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"paper">;
    paperId: z.ZodString;
    versionId: z.ZodString;
}, z.core.$strip>], "kind">;
/** Reply returned by the question-bank handler. */
export type BankReply = z.infer<typeof bankReplySchema>;
export {};
//# sourceMappingURL=schema.d.ts.map