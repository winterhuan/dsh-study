/** Schemas for zero-wait local deterministic practice, direct evidence recording, and background variant prefetching. */
import { z } from 'zod';
import { answerRulesSchema, mathDiagramSchema } from '../exams/schema.ts';
import { type TutoringSelection } from '../tutoring/schema.ts';
import type { RecitationSegment } from '../tutoring/recitation.ts';
import type { AudioTranscript } from '../knowledge/transcript.ts';
import type { Mistake } from '../mistakes/schema.ts';
/** Normalized evaluation mode for a prepared local practice item. */
export declare const practiceCheckKindSchema: z.ZodEnum<{
    exact: "exact";
    "english-spell": "english-spell";
    "chinese-dictate": "chinese-dictate";
    "math-expr": "math-expr";
    "self-check": "self-check";
    lab3d: "lab3d";
}>;
/** Deterministic evaluation category for a local practice item. */
export type PracticeCheckKind = z.infer<typeof practiceCheckKindSchema>;
/** One prepared deterministic item rendered directly by the client without waiting for a model. */
export interface PracticePreparedItem {
    id: string;
    targetId?: string;
    conceptId?: string;
    prompt: string;
    subtitle?: string;
    contextSentence?: string;
    speakText?: string;
    speakLanguage?: 'en' | 'zh';
    checkKind: PracticeCheckKind;
    acceptedAnswers?: string[];
    answerRules?: z.infer<typeof answerRulesSchema>;
    displayAnswer?: string;
    hints: string[];
    phonicsHint?: string[];
    typingNotice?: boolean;
    errorTags?: string[];
    mistakeSource?: {
        batchId: string;
        mistakeId: string;
        revision: number;
        regions: Mistake['regions'];
        linkedSummary: string;
    };
    mathDiagram?: z.infer<typeof mathDiagramSchema>;
    options?: string[];
    escalationSelection?: TutoringSelection;
}
/** Prepared local practice session returned by `student.practice({ action: 'prepare' })`. */
export interface PracticePrepared {
    kind: 'items' | 'audio' | 'recitation';
    title: string;
    subject: 'chinese' | 'math' | 'english' | 'other';
    selection: TutoringSelection;
    learnerGrade?: string;
    items?: PracticePreparedItem[];
    audio?: {
        bookId: string;
        lessonId: string;
        indexSha256: string;
        audioId: string;
        sha256: string;
        data: string;
        mediaType: string;
        transcript: AudioTranscript | null;
        lessonPageId?: string;
        lessonPageContentSha256?: string;
    };
    recitation?: {
        bookId: string;
        lessonId: string;
        indexSha256: string;
        contentSha256: string;
        title: string;
        subject: 'chinese' | 'english';
        segments: RecitationSegment[];
    };
}
/** One prefetched transfer variant generated in the background while the learner redoes the original mistake. */
export declare const prefetchedVariantSchema: z.ZodObject<{
    id: z.ZodString;
    sourceMistakeId: z.ZodString;
    sourceRevision: z.ZodNumber;
    prompt: z.ZodString;
    checkKind: z.ZodEnum<{
        exact: "exact";
        "english-spell": "english-spell";
        "chinese-dictate": "chinese-dictate";
        "math-expr": "math-expr";
        "self-check": "self-check";
        lab3d: "lab3d";
    }>;
    acceptedAnswers: z.ZodOptional<z.ZodArray<z.ZodString>>;
    answerRules: z.ZodOptional<z.ZodObject<{
        caseSensitive: z.ZodDefault<z.ZodBoolean>;
        ignoreSpaces: z.ZodDefault<z.ZodBoolean>;
        ignorePunctuation: z.ZodDefault<z.ZodBoolean>;
        ignoreHyphen: z.ZodDefault<z.ZodBoolean>;
        contractionInsensitive: z.ZodDefault<z.ZodBoolean>;
        normalizeMathOperators: z.ZodOptional<z.ZodBoolean>;
        normalizeTrailingZeros: z.ZodOptional<z.ZodBoolean>;
        normalizeRemainder: z.ZodOptional<z.ZodBoolean>;
        equivalentFractionDecimal: z.ZodOptional<z.ZodBoolean>;
        normalizeUnitAlias: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strict>>;
    displayAnswer: z.ZodOptional<z.ZodString>;
    hints: z.ZodArray<z.ZodString>;
    explanation: z.ZodOptional<z.ZodString>;
    mathDiagram: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"clock">;
        hour: z.ZodNumber;
        minute: z.ZodNumber;
        showNumbers: z.ZodDefault<z.ZodBoolean>;
        caption: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"number-line">;
        min: z.ZodNumber;
        max: z.ZodNumber;
        step: z.ZodNumber;
        marks: z.ZodDefault<z.ZodArray<z.ZodNumber>>;
        hops: z.ZodDefault<z.ZodArray<z.ZodObject<{
            from: z.ZodNumber;
            to: z.ZodNumber;
            label: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>>;
        caption: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"grid-shape">;
        rows: z.ZodNumber;
        cols: z.ZodNumber;
        cells: z.ZodArray<z.ZodTuple<[z.ZodNumber, z.ZodNumber], null>>;
        unitLabel: z.ZodDefault<z.ZodString>;
        caption: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"labeled-shape">;
        shape: z.ZodEnum<{
            rect: "rect";
            square: "square";
            triangle: "triangle";
            trapezoid: "trapezoid";
            parallelogram: "parallelogram";
        }>;
        labels: z.ZodObject<{
            top: z.ZodOptional<z.ZodString>;
            right: z.ZodOptional<z.ZodString>;
            bottom: z.ZodOptional<z.ZodString>;
            left: z.ZodOptional<z.ZodString>;
            height: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>;
        caption: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"bar-model">;
        rows: z.ZodArray<z.ZodObject<{
            label: z.ZodString;
            segments: z.ZodArray<z.ZodObject<{
                value: z.ZodDefault<z.ZodNumber>;
                text: z.ZodDefault<z.ZodString>;
                unknown: z.ZodDefault<z.ZodBoolean>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        totalLabel: z.ZodOptional<z.ZodString>;
        caption: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"bar-chart">;
        title: z.ZodOptional<z.ZodString>;
        yLabel: z.ZodOptional<z.ZodString>;
        items: z.ZodArray<z.ZodObject<{
            label: z.ZodString;
            value: z.ZodNumber;
        }, z.core.$strict>>;
        caption: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>], "kind">>;
    options: z.ZodOptional<z.ZodArray<z.ZodString>>;
}, z.core.$strict>;
/** One prefetched transfer variant item cached in memory for zero-wait follow-up. */
export type PrefetchedVariant = z.infer<typeof prefetchedVariantSchema>;
/** Source identity that the Host resolves before recording learner evidence. */
export declare const practiceRecordSourceSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"prepared-item">;
    selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
    itemId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"variant">;
    selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
    mistakeId: z.ZodString;
    revision: z.ZodNumber;
    variantId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"reading">;
    selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
    segmentId: z.ZodString;
    contentSha256: z.ZodOptional<z.ZodString>;
    transcriptRevision: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"pack">;
    callId: z.ZodString;
    itemId: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    kind: z.ZodLiteral<"lab3d">;
    callId: z.ZodString;
}, z.core.$strict>], "kind">;
/** Learner-controlled data accepted by the `student.practice` record RPC. */
export declare const practiceRecordInputSchema: z.ZodObject<{
    requestId: z.ZodString;
    source: z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"prepared-item">;
        selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
        itemId: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"variant">;
        selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
        mistakeId: z.ZodString;
        revision: z.ZodNumber;
        variantId: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"reading">;
        selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
        segmentId: z.ZodString;
        contentSha256: z.ZodOptional<z.ZodString>;
        transcriptRevision: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"pack">;
        callId: z.ZodString;
        itemId: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"lab3d">;
        callId: z.ZodString;
    }, z.core.$strict>], "kind">;
    answer: z.ZodString;
    recording: z.ZodDefault<z.ZodBoolean>;
    usedHint: z.ZodDefault<z.ZodBoolean>;
    selfOutcome: z.ZodOptional<z.ZodEnum<{
        unknown: "unknown";
        correct: "correct";
        incorrect: "incorrect";
    }>>;
}, z.core.$strict>;
/** Narrow source identity and learner submission sent by the Client. */
export type PracticeRecordInput = z.infer<typeof practiceRecordInputSchema>;
/** Host-resolved record data; question and evaluation rules must come from current source material. */
export declare const verifiedPracticeRecordInputSchema: z.ZodObject<{
    requestId: z.ZodString;
    source: z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"prepared-item">;
        selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
        itemId: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"variant">;
        selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
        mistakeId: z.ZodString;
        revision: z.ZodNumber;
        variantId: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"reading">;
        selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
        segmentId: z.ZodString;
        contentSha256: z.ZodOptional<z.ZodString>;
        transcriptRevision: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"pack">;
        callId: z.ZodString;
        itemId: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"lab3d">;
        callId: z.ZodString;
    }, z.core.$strict>], "kind">;
    selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
    title: z.ZodString;
    question: z.ZodString;
    answer: z.ZodString;
    recording: z.ZodBoolean;
    usedHint: z.ZodBoolean;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    checkKind: z.ZodEnum<{
        exact: "exact";
        "english-spell": "english-spell";
        "chinese-dictate": "chinese-dictate";
        "math-expr": "math-expr";
        "self-check": "self-check";
        lab3d: "lab3d";
    }>;
    acceptedAnswers: z.ZodOptional<z.ZodArray<z.ZodString>>;
    answerRules: z.ZodOptional<z.ZodObject<{
        caseSensitive: z.ZodDefault<z.ZodBoolean>;
        ignoreSpaces: z.ZodDefault<z.ZodBoolean>;
        ignorePunctuation: z.ZodDefault<z.ZodBoolean>;
        ignoreHyphen: z.ZodDefault<z.ZodBoolean>;
        contractionInsensitive: z.ZodDefault<z.ZodBoolean>;
        normalizeMathOperators: z.ZodOptional<z.ZodBoolean>;
        normalizeTrailingZeros: z.ZodOptional<z.ZodBoolean>;
        normalizeRemainder: z.ZodOptional<z.ZodBoolean>;
        equivalentFractionDecimal: z.ZodOptional<z.ZodBoolean>;
        normalizeUnitAlias: z.ZodOptional<z.ZodBoolean>;
    }, z.core.$strict>>;
    selfOutcome: z.ZodOptional<z.ZodEnum<{
        unknown: "unknown";
        correct: "correct";
        incorrect: "incorrect";
    }>>;
    feedback: z.ZodOptional<z.ZodString>;
    resolvedEvaluation: z.ZodOptional<z.ZodObject<{
        outcome: z.ZodEnum<{
            correct: "correct";
            incorrect: "incorrect";
        }>;
        feedback: z.ZodString;
        summaryAnswer: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** Source-bound input consumed by the persistence layer after Host verification. */
export type VerifiedPracticeRecordInput = z.infer<typeof verifiedPracticeRecordInputSchema>;
/** A practice submission projected from the activity, answer and selected material. */
export declare const persistedPracticeAttemptSchema: z.ZodObject<{
    id: z.ZodString;
    requestHash: z.ZodOptional<z.ZodString>;
    sessionId: z.ZodString;
    at: z.ZodNumber;
    title: z.ZodString;
    question: z.ZodString;
    answer: z.ZodString;
    recording: z.ZodBoolean;
    outcome: z.ZodEnum<{
        unknown: "unknown";
        correct: "correct";
        incorrect: "incorrect";
    }>;
    hint: z.ZodEnum<{
        unknown: "unknown";
        independent: "independent";
        assisted: "assisted";
    }>;
    feedback: z.ZodString;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
    selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
}, z.core.$strict>;
/** Validated persisted local practice attempt stored in SQLite. */
export type PersistedPracticeAttempt = z.infer<typeof persistedPracticeAttemptSchema>;
/** Validated RPC commands accepted by `student.practice`. */
export declare const practiceCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"prepare">;
    selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"record">;
    input: z.ZodObject<{
        requestId: z.ZodString;
        source: z.ZodDiscriminatedUnion<[z.ZodObject<{
            kind: z.ZodLiteral<"prepared-item">;
            selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
            itemId: z.ZodString;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"variant">;
            selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
            mistakeId: z.ZodString;
            revision: z.ZodNumber;
            variantId: z.ZodString;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"reading">;
            selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
            segmentId: z.ZodString;
            contentSha256: z.ZodOptional<z.ZodString>;
            transcriptRevision: z.ZodOptional<z.ZodNumber>;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"pack">;
            callId: z.ZodString;
            itemId: z.ZodString;
        }, z.core.$strict>, z.ZodObject<{
            kind: z.ZodLiteral<"lab3d">;
            callId: z.ZodString;
        }, z.core.$strict>], "kind">;
        answer: z.ZodString;
        recording: z.ZodDefault<z.ZodBoolean>;
        usedHint: z.ZodDefault<z.ZodBoolean>;
        selfOutcome: z.ZodOptional<z.ZodEnum<{
            unknown: "unknown";
            correct: "correct";
            incorrect: "incorrect";
        }>>;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"prefetch-variant">;
    mistakeId: z.ZodString;
    revision: z.ZodNumber;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"check-reading">;
    selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
    segmentId: z.ZodString;
    contentSha256: z.ZodOptional<z.ZodString>;
    transcriptRevision: z.ZodOptional<z.ZodNumber>;
    recording: z.ZodObject<{
        mediaType: z.ZodEnum<{
            "audio/mp4": "audio/mp4";
            "audio/mpeg": "audio/mpeg";
            "audio/wav": "audio/wav";
            "audio/webm": "audio/webm";
            "audio/ogg": "audio/ogg";
        }>;
        data: z.ZodString;
    }, z.core.$strict>;
}, z.core.$strict>], "action">;
/** Discriminated command union accepted by `student.practice`. */
export type PracticeCommand = z.infer<typeof practiceCommandSchema>;
/** Result returned by `student.practice`. */
export type PracticeReply = {
    kind: 'prepared';
    prepared: PracticePrepared;
} | {
    kind: 'recorded';
    attempt: PersistedPracticeAttempt;
    duplicated: boolean;
} | {
    kind: 'variant';
    variant: PrefetchedVariant | null;
    cached: boolean;
} | {
    kind: 'reading';
    reference: string;
    text: string;
};
export { supportsLocalPractice } from './eligibility.ts';
//# sourceMappingURL=schema.d.ts.map