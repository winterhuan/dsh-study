import { z } from 'zod';
/** The observed source identity for a request to start conversational tutoring. */
export declare const tutoringSelectionSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    kind: z.ZodLiteral<"passage">;
    practice: z.ZodOptional<z.ZodObject<{
        conceptId: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
}, z.core.$strict>, z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    kind: z.ZodLiteral<"roleplay">;
    mode: z.ZodDefault<z.ZodEnum<{
        script: "script";
        blind: "blind";
    }>>;
}, z.core.$strict>, z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    kind: z.ZodLiteral<"recitation">;
    resumeContentSha256: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    kind: z.ZodLiteral<"writing">;
}, z.core.$strict>, z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    kind: z.ZodLiteral<"math-example">;
}, z.core.$strict>, z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    kind: z.ZodLiteral<"math-variant">;
}, z.core.$strict>, z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    kind: z.ZodLiteral<"lesson-explainer">;
}, z.core.$strict>, z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    kind: z.ZodLiteral<"audio">;
    audioId: z.ZodString;
    sha256: z.ZodString;
    resumeRevision: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"mistakes">;
    questions: z.ZodArray<z.ZodObject<{
        mistakeId: z.ZodString;
        revision: z.ZodNumber;
        priorAttempt: z.ZodOptional<z.ZodObject<{
            answer: z.ZodString;
            usedHint: z.ZodOptional<z.ZodBoolean>;
            note: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    group: z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        conceptId: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"vocabulary">;
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    entryIds: z.ZodArray<z.ZodString>;
    mode: z.ZodDefault<z.ZodEnum<{
        "listen-phonics": "listen-phonics";
        spell: "spell";
        context: "context";
    }>>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"chinese-wordbook">;
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    entryIds: z.ZodArray<z.ZodString>;
    mode: z.ZodDefault<z.ZodEnum<{
        sentence: "sentence";
        recognize: "recognize";
        dictate: "dictate";
    }>>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"math-notebook">;
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    entryIds: z.ZodArray<z.ZodString>;
    mode: z.ZodDefault<z.ZodEnum<{
        recall: "recall";
        flaw: "flaw";
        apply: "apply";
    }>>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"mistake">;
    mistakeId: z.ZodString;
    revision: z.ZodNumber;
    priorAttempt: z.ZodOptional<z.ZodObject<{
        answer: z.ZodString;
        usedHint: z.ZodOptional<z.ZodBoolean>;
        note: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    explainMode: z.ZodOptional<z.ZodEnum<{
        standard: "standard";
        explainer: "explainer";
    }>>;
}, z.core.$strict>], "kind">;
/** The Host reads the material only if it still matches this selection. */
export type TutoringSelection = z.infer<typeof tutoringSelectionSchema>;
/** Recording selected for playback inside a native tutoring turn. */
export type TutoringAudioSelection = Extract<TutoringSelection, {
    kind: 'audio';
}>;
//# sourceMappingURL=schema.d.ts.map