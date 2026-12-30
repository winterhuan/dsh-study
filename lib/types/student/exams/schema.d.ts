/** Study-owned paper versions and attempts; official OpenMAIC results stay separate. */
import type { WorkbookMaterial } from '../workbooks/schema.ts';
import { z } from 'zod';
import { mathDiagramSchema, type MathDiagram } from './math-diagram.ts';
export { mathDiagramSchema, type MathDiagram };
declare const conceptSchema: z.ZodObject<{
    bookId: z.ZodString;
    indexSha256: z.ZodString;
    lessonId: z.ZodString;
    conceptId: z.ZodString;
    conceptTitle: z.ZodString;
    pageId: z.ZodOptional<z.ZodString>;
    contentSha256: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Verified textbook concept bound to an exam question. */
export type ExamConcept = z.infer<typeof conceptSchema>;
/** Normalization rules schema for objective exam and practice answers. */
export declare const answerRulesSchema: z.ZodObject<{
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
}, z.core.$strict>;
/** Normalization rules sealed onto an exam or practice question. */
export type AnswerRules = z.infer<typeof answerRulesSchema>;
/** Baseline answer-matching rules with all optional normalizations disabled. */
export declare const DEFAULT_ANSWER_RULES: Readonly<Required<AnswerRules>>;
/** Build a complete `AnswerRules` object from `DEFAULT_ANSWER_RULES` plus explicit overrides. */
export declare function makeAnswerRules(overrides?: Partial<AnswerRules>): Required<AnswerRules>;
/** Subject-tuned `AnswerRules` presets shared by exams, dictation sheets, cadence papers, and practice. */
export declare const SUBJECT_ANSWER_RULES: {
    readonly chinese: Required<{
        caseSensitive: boolean;
        ignoreSpaces: boolean;
        ignorePunctuation: boolean;
        ignoreHyphen: boolean;
        contractionInsensitive: boolean;
        normalizeMathOperators?: boolean | undefined;
        normalizeTrailingZeros?: boolean | undefined;
        normalizeRemainder?: boolean | undefined;
        equivalentFractionDecimal?: boolean | undefined;
        normalizeUnitAlias?: boolean | undefined;
    }>;
    readonly english: Required<{
        caseSensitive: boolean;
        ignoreSpaces: boolean;
        ignorePunctuation: boolean;
        ignoreHyphen: boolean;
        contractionInsensitive: boolean;
        normalizeMathOperators?: boolean | undefined;
        normalizeTrailingZeros?: boolean | undefined;
        normalizeRemainder?: boolean | undefined;
        equivalentFractionDecimal?: boolean | undefined;
        normalizeUnitAlias?: boolean | undefined;
    }>;
    readonly math: Required<{
        caseSensitive: boolean;
        ignoreSpaces: boolean;
        ignorePunctuation: boolean;
        ignoreHyphen: boolean;
        contractionInsensitive: boolean;
        normalizeMathOperators?: boolean | undefined;
        normalizeTrailingZeros?: boolean | undefined;
        normalizeRemainder?: boolean | undefined;
        equivalentFractionDecimal?: boolean | undefined;
        normalizeUnitAlias?: boolean | undefined;
    }>;
};
/** Deterministically infer an exam question kind from subject, prompt text, and reference answer. */
export declare function inferExamQuestionKind(subject: 'math' | 'chinese' | 'english', prompt: string, reference?: string): ExamQuestion['kind'];
/** Optional recording or TTS audio prompt attached to an exam question. */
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
/** Textbook audio recording segment bound to an exam listening question. */
export declare const examQuestionAudioSchema: z.ZodObject<{
    bookId: z.ZodString;
    audioId: z.ZodString;
    sha256: z.ZodString;
    title: z.ZodString;
    segmentStart: z.ZodOptional<z.ZodNumber>;
    segmentEnd: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>;
/** Supported question kinds, including math-specific and Chinese dictation/recitation/short-answer layouts. */
export declare const examQuestionKindSchema: z.ZodEnum<{
    fill: "fill";
    recitation: "recitation";
    calculation: "calculation";
    "single-choice": "single-choice";
    "true-false": "true-false";
    "mental-math": "mental-math";
    "written-calculation": "written-calculation";
    "word-problem": "word-problem";
    dictation: "dictation";
    "short-answer": "short-answer";
}>;
/** Shared reading passage bound to one or more sub-questions in a paper version. */
export declare const examPassageSchema: z.ZodObject<{
    id: z.ZodString;
    title: z.ZodString;
    content: z.ZodString;
    sourceLessonId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** One shared reading passage inside an ExamVersion. */
export type ExamPassage = z.infer<typeof examPassageSchema>;
/** Printable Chinese grid or recitation-line answer style sealed with the paper version. */
export declare const chineseSheetStyleSchema: z.ZodEnum<{
    tianzi: "tianzi";
    "pinyin-tianzi": "pinyin-tianzi";
    "recitation-lines": "recitation-lines";
}>;
/** Printable Chinese sheet style identifier. */
export type ChineseSheetStyle = z.infer<typeof chineseSheetStyleSchema>;
/** Optional Chinese dictation/recitation print and wordbook linkage metadata. */
export declare const chineseSheetMetaSchema: z.ZodObject<{
    style: z.ZodEnum<{
        tianzi: "tianzi";
        "pinyin-tianzi": "pinyin-tianzi";
        "recitation-lines": "recitation-lines";
    }>;
    pinyin: z.ZodOptional<z.ZodString>;
    cue: z.ZodOptional<z.ZodString>;
    gridCount: z.ZodOptional<z.ZodNumber>;
    wordbookEntryId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Chinese sheet metadata sealed on one dictation or recitation question. */
export type ChineseSheetMeta = z.infer<typeof chineseSheetMetaSchema>;
/** Printable English four-line handwriting or lined answer style sealed with the paper version. */
export declare const englishSheetStyleSchema: z.ZodEnum<{
    "four-line": "four-line";
    lined: "lined";
}>;
/** Printable English sheet style identifier. */
export type EnglishSheetStyle = z.infer<typeof englishSheetStyleSchema>;
/** Mode of a deterministic English dictation or spelling sheet question. */
export declare const englishDictationModeSchema: z.ZodEnum<{
    "listen-spell": "listen-spell";
    "meaning-spell": "meaning-spell";
    "context-cloze": "context-cloze";
}>;
/** English dictation mode identifier. */
export type EnglishDictationMode = z.infer<typeof englishDictationModeSchema>;
/** Optional English dictation/spelling print and vocabulary linkage metadata. */
export declare const englishSheetMetaSchema: z.ZodObject<{
    style: z.ZodEnum<{
        "four-line": "four-line";
        lined: "lined";
    }>;
    mode: z.ZodEnum<{
        "listen-spell": "listen-spell";
        "meaning-spell": "meaning-spell";
        "context-cloze": "context-cloze";
    }>;
    cue: z.ZodOptional<z.ZodString>;
    lineCount: z.ZodOptional<z.ZodNumber>;
    wordbookEntryId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** English sheet metadata sealed on one dictation or recitation question. */
export type EnglishSheetMeta = z.infer<typeof englishSheetMetaSchema>;
/** One compact sub-item inside a mental-math question group. */
export declare const mentalMathSubItemSchema: z.ZodObject<{
    id: z.ZodString;
    prompt: z.ZodString;
    acceptedAnswers: z.ZodArray<z.ZodString>;
}, z.core.$strict>;
/** One structured partial-credit rubric checkpoint for word problems. */
export declare const rubricStepSchema: z.ZodObject<{
    label: z.ZodString;
    points: z.ZodNumber;
}, z.core.$strict>;
/** Reference to a verified cropped illustration from an enabled textbook page. */
export declare const examTextbookAssetSchema: z.ZodObject<{
    bookId: z.ZodString;
    pageId: z.ZodString;
    assetPath: z.ZodString;
    caption: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Verified textbook illustration reference attached to an exam question. */
export type ExamTextbookAsset = z.infer<typeof examTextbookAssetSchema>;
/** Practice mode a workbook question was classified into when bridged into an exam paper. */
export declare const examWorkbookModeSchema: z.ZodEnum<{
    written: "written";
    oral: "oral";
    visual: "visual";
}>;
/** Practice mode type for a workbook-bridged exam question. */
export type ExamWorkbookMode = z.infer<typeof examWorkbookModeSchema>;
/** Optional workbook page source reference attached to an exam question bridged from a workbook page. */
export declare const examWorkbookRefSchema: z.ZodObject<{
    questionIndex: z.ZodOptional<z.ZodNumber>;
    workbookId: z.ZodString;
    pageId: z.ZodString;
    photoId: z.ZodOptional<z.ZodString>;
    knowledgePointIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
    pageNumber: z.ZodNumber;
    printedPage: z.ZodOptional<z.ZodString>;
    mode: z.ZodEnum<{
        written: "written";
        oral: "oral";
        visual: "visual";
    }>;
}, z.core.$strict>;
/** Source reference of a question bridged from a workbook page, including its oral/visual mode. */
export type ExamWorkbookRef = z.infer<typeof examWorkbookRefSchema>;
/** Validated exam question schema with cross-field invariants. */
export declare const examQuestionSchema: z.ZodObject<{
    bankQuestionId: z.ZodOptional<z.ZodString>;
    id: z.ZodString;
    kind: z.ZodEnum<{
        fill: "fill";
        recitation: "recitation";
        calculation: "calculation";
        "single-choice": "single-choice";
        "true-false": "true-false";
        "mental-math": "mental-math";
        "written-calculation": "written-calculation";
        "word-problem": "word-problem";
        dictation: "dictation";
        "short-answer": "short-answer";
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
        normalizeMathOperators: z.ZodOptional<z.ZodBoolean>;
        normalizeTrailingZeros: z.ZodOptional<z.ZodBoolean>;
        normalizeRemainder: z.ZodOptional<z.ZodBoolean>;
        equivalentFractionDecimal: z.ZodOptional<z.ZodBoolean>;
        normalizeUnitAlias: z.ZodOptional<z.ZodBoolean>;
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
    chineseSheet: z.ZodOptional<z.ZodObject<{
        style: z.ZodEnum<{
            tianzi: "tianzi";
            "pinyin-tianzi": "pinyin-tianzi";
            "recitation-lines": "recitation-lines";
        }>;
        pinyin: z.ZodOptional<z.ZodString>;
        cue: z.ZodOptional<z.ZodString>;
        gridCount: z.ZodOptional<z.ZodNumber>;
        wordbookEntryId: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    englishSheet: z.ZodOptional<z.ZodObject<{
        style: z.ZodEnum<{
            "four-line": "four-line";
            lined: "lined";
        }>;
        mode: z.ZodEnum<{
            "listen-spell": "listen-spell";
            "meaning-spell": "meaning-spell";
            "context-cloze": "context-cloze";
        }>;
        cue: z.ZodOptional<z.ZodString>;
        lineCount: z.ZodOptional<z.ZodNumber>;
        wordbookEntryId: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    passageId: z.ZodOptional<z.ZodString>;
    mistakeRef: z.ZodOptional<z.ZodObject<{
        mistakeId: z.ZodString;
        revision: z.ZodNumber;
        mode: z.ZodEnum<{
            redo: "redo";
            variant: "variant";
        }>;
    }, z.core.$strict>>;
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
    textbookAsset: z.ZodOptional<z.ZodObject<{
        bookId: z.ZodString;
        pageId: z.ZodString;
        assetPath: z.ZodString;
        caption: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
    workbookRef: z.ZodOptional<z.ZodObject<{
        questionIndex: z.ZodOptional<z.ZodNumber>;
        workbookId: z.ZodString;
        pageId: z.ZodString;
        photoId: z.ZodOptional<z.ZodString>;
        knowledgePointIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
        pageNumber: z.ZodNumber;
        printedPage: z.ZodOptional<z.ZodString>;
        mode: z.ZodEnum<{
            written: "written";
            oral: "oral";
            visual: "visual";
        }>;
    }, z.core.$strict>>;
    subItems: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        prompt: z.ZodString;
        acceptedAnswers: z.ZodArray<z.ZodString>;
    }, z.core.$strict>>>;
    rubricSteps: z.ZodOptional<z.ZodArray<z.ZodObject<{
        label: z.ZodString;
        points: z.ZodNumber;
    }, z.core.$strict>>>;
    rubric: z.ZodString;
    concepts: z.ZodDefault<z.ZodArray<z.ZodObject<{
        bookId: z.ZodString;
        indexSha256: z.ZodString;
        lessonId: z.ZodString;
        conceptId: z.ZodString;
        conceptTitle: z.ZodString;
        pageId: z.ZodOptional<z.ZodString>;
        contentSha256: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>>;
}, z.core.$strict>;
/** One paper question with scoring rules and references to reviewed textbook concepts. */
export type ExamQuestion = z.infer<typeof examQuestionSchema>;
/** Quiz or exam feedback, timing, and hint rules schema. */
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
/** Sealed quiz or exam rules configuration. */
export type ExamRules = z.infer<typeof examRulesSchema>;
/** Delivery mode for an exam attempt (`online` or printable `paper`). */
export declare const attemptModeSchema: z.ZodEnum<{
    online: "online";
    paper: "paper";
}>;
/** Explicit inclusive-start, exclusive-end question index slice carried on one printed A4 page. */
export declare const examPageRangeSchema: z.ZodObject<{
    start: z.ZodNumber;
    end: z.ZodNumber;
}, z.core.$strict>;
/** Complete paper version schema validated before saving or sealing. */
export declare const examVersionSchema: z.ZodObject<{
    paperId: z.ZodString;
    title: z.ZodString;
    subject: z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    bookId: z.ZodUnion<[z.ZodString, z.ZodLiteral<"">]>;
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
    passages: z.ZodOptional<z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        title: z.ZodString;
        content: z.ZodString;
        sourceLessonId: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>>;
    questions: z.ZodArray<z.ZodObject<{
        bankQuestionId: z.ZodOptional<z.ZodString>;
        id: z.ZodString;
        kind: z.ZodEnum<{
            fill: "fill";
            recitation: "recitation";
            calculation: "calculation";
            "single-choice": "single-choice";
            "true-false": "true-false";
            "mental-math": "mental-math";
            "written-calculation": "written-calculation";
            "word-problem": "word-problem";
            dictation: "dictation";
            "short-answer": "short-answer";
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
            normalizeMathOperators: z.ZodOptional<z.ZodBoolean>;
            normalizeTrailingZeros: z.ZodOptional<z.ZodBoolean>;
            normalizeRemainder: z.ZodOptional<z.ZodBoolean>;
            equivalentFractionDecimal: z.ZodOptional<z.ZodBoolean>;
            normalizeUnitAlias: z.ZodOptional<z.ZodBoolean>;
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
        chineseSheet: z.ZodOptional<z.ZodObject<{
            style: z.ZodEnum<{
                tianzi: "tianzi";
                "pinyin-tianzi": "pinyin-tianzi";
                "recitation-lines": "recitation-lines";
            }>;
            pinyin: z.ZodOptional<z.ZodString>;
            cue: z.ZodOptional<z.ZodString>;
            gridCount: z.ZodOptional<z.ZodNumber>;
            wordbookEntryId: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
        englishSheet: z.ZodOptional<z.ZodObject<{
            style: z.ZodEnum<{
                "four-line": "four-line";
                lined: "lined";
            }>;
            mode: z.ZodEnum<{
                "listen-spell": "listen-spell";
                "meaning-spell": "meaning-spell";
                "context-cloze": "context-cloze";
            }>;
            cue: z.ZodOptional<z.ZodString>;
            lineCount: z.ZodOptional<z.ZodNumber>;
            wordbookEntryId: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
        passageId: z.ZodOptional<z.ZodString>;
        mistakeRef: z.ZodOptional<z.ZodObject<{
            mistakeId: z.ZodString;
            revision: z.ZodNumber;
            mode: z.ZodEnum<{
                redo: "redo";
                variant: "variant";
            }>;
        }, z.core.$strict>>;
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
        textbookAsset: z.ZodOptional<z.ZodObject<{
            bookId: z.ZodString;
            pageId: z.ZodString;
            assetPath: z.ZodString;
            caption: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
        workbookRef: z.ZodOptional<z.ZodObject<{
            questionIndex: z.ZodOptional<z.ZodNumber>;
            workbookId: z.ZodString;
            pageId: z.ZodString;
            photoId: z.ZodOptional<z.ZodString>;
            knowledgePointIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
            pageNumber: z.ZodNumber;
            printedPage: z.ZodOptional<z.ZodString>;
            mode: z.ZodEnum<{
                written: "written";
                oral: "oral";
                visual: "visual";
            }>;
        }, z.core.$strict>>;
        subItems: z.ZodOptional<z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            prompt: z.ZodString;
            acceptedAnswers: z.ZodArray<z.ZodString>;
        }, z.core.$strict>>>;
        rubricSteps: z.ZodOptional<z.ZodArray<z.ZodObject<{
            label: z.ZodString;
            points: z.ZodNumber;
        }, z.core.$strict>>>;
        rubric: z.ZodString;
        concepts: z.ZodDefault<z.ZodArray<z.ZodObject<{
            bookId: z.ZodString;
            indexSha256: z.ZodString;
            lessonId: z.ZodString;
            conceptId: z.ZodString;
            conceptTitle: z.ZodString;
            pageId: z.ZodOptional<z.ZodString>;
            contentSha256: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>>;
    }, z.core.$strict>>;
    pageRanges: z.ZodOptional<z.ZodArray<z.ZodObject<{
        start: z.ZodNumber;
        end: z.ZodNumber;
    }, z.core.$strict>>>;
    totalPoints: z.ZodNumber;
}, z.core.$strict>;
/** Complete content snapshot saved as a draft or sealed Study paper version. */
export type ExamVersion = z.infer<typeof examVersionSchema>;
/** Online answer submission schema for one question. */
export declare const answerInputSchema: z.ZodObject<{
    questionId: z.ZodString;
    response: z.ZodString;
    hintCount: z.ZodDefault<z.ZodNumber>;
    updatedAt: z.ZodNumber;
}, z.core.$strict>;
/** One online learner answer entry. */
export type ExamAnswerInput = z.infer<typeof answerInputSchema>;
/** Review status enum for one exam answer. */
export declare const answerStatusSchema: z.ZodEnum<{
    blank: "blank";
    pending: "pending";
    correct: "correct";
    partial: "partial";
    unreadable: "unreadable";
    incorrect: "incorrect";
}>;
/** Reviewed answer entry schema with score and reason. */
export declare const reviewedAnswerSchema: z.ZodObject<{
    questionId: z.ZodString;
    response: z.ZodString;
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
        correct: "correct";
        partial: "partial";
        unreadable: "unreadable";
        incorrect: "incorrect";
    }>;
    score: z.ZodNullable<z.ZodNumber>;
    reason: z.ZodString;
}, z.core.$strict>;
/** One transcribed or online response with its current review status and score. */
export type ReviewedAnswer = z.infer<typeof reviewedAnswerSchema>;
/** Retained source photo metadata schema for one page of a paper attempt. */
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
    workspaceId?: string;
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
    hintedQuestionIds: string[];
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
/** Discriminated command schema accepted by `ExamStore.command`. */
export declare const examCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"list">;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"get-version">;
    versionId: z.ZodString;
    attemptId: z.ZodOptional<z.ZodString>;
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
        bookId: z.ZodUnion<[z.ZodString, z.ZodLiteral<"">]>;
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
        passages: z.ZodOptional<z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            title: z.ZodString;
            content: z.ZodString;
            sourceLessonId: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>>;
        questions: z.ZodArray<z.ZodObject<{
            bankQuestionId: z.ZodOptional<z.ZodString>;
            id: z.ZodString;
            kind: z.ZodEnum<{
                fill: "fill";
                recitation: "recitation";
                calculation: "calculation";
                "single-choice": "single-choice";
                "true-false": "true-false";
                "mental-math": "mental-math";
                "written-calculation": "written-calculation";
                "word-problem": "word-problem";
                dictation: "dictation";
                "short-answer": "short-answer";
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
                normalizeMathOperators: z.ZodOptional<z.ZodBoolean>;
                normalizeTrailingZeros: z.ZodOptional<z.ZodBoolean>;
                normalizeRemainder: z.ZodOptional<z.ZodBoolean>;
                equivalentFractionDecimal: z.ZodOptional<z.ZodBoolean>;
                normalizeUnitAlias: z.ZodOptional<z.ZodBoolean>;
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
            chineseSheet: z.ZodOptional<z.ZodObject<{
                style: z.ZodEnum<{
                    tianzi: "tianzi";
                    "pinyin-tianzi": "pinyin-tianzi";
                    "recitation-lines": "recitation-lines";
                }>;
                pinyin: z.ZodOptional<z.ZodString>;
                cue: z.ZodOptional<z.ZodString>;
                gridCount: z.ZodOptional<z.ZodNumber>;
                wordbookEntryId: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>;
            englishSheet: z.ZodOptional<z.ZodObject<{
                style: z.ZodEnum<{
                    "four-line": "four-line";
                    lined: "lined";
                }>;
                mode: z.ZodEnum<{
                    "listen-spell": "listen-spell";
                    "meaning-spell": "meaning-spell";
                    "context-cloze": "context-cloze";
                }>;
                cue: z.ZodOptional<z.ZodString>;
                lineCount: z.ZodOptional<z.ZodNumber>;
                wordbookEntryId: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>;
            passageId: z.ZodOptional<z.ZodString>;
            mistakeRef: z.ZodOptional<z.ZodObject<{
                mistakeId: z.ZodString;
                revision: z.ZodNumber;
                mode: z.ZodEnum<{
                    redo: "redo";
                    variant: "variant";
                }>;
            }, z.core.$strict>>;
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
            textbookAsset: z.ZodOptional<z.ZodObject<{
                bookId: z.ZodString;
                pageId: z.ZodString;
                assetPath: z.ZodString;
                caption: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>;
            workbookRef: z.ZodOptional<z.ZodObject<{
                questionIndex: z.ZodOptional<z.ZodNumber>;
                workbookId: z.ZodString;
                pageId: z.ZodString;
                photoId: z.ZodOptional<z.ZodString>;
                knowledgePointIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
                pageNumber: z.ZodNumber;
                printedPage: z.ZodOptional<z.ZodString>;
                mode: z.ZodEnum<{
                    written: "written";
                    oral: "oral";
                    visual: "visual";
                }>;
            }, z.core.$strict>>;
            subItems: z.ZodOptional<z.ZodArray<z.ZodObject<{
                id: z.ZodString;
                prompt: z.ZodString;
                acceptedAnswers: z.ZodArray<z.ZodString>;
            }, z.core.$strict>>>;
            rubricSteps: z.ZodOptional<z.ZodArray<z.ZodObject<{
                label: z.ZodString;
                points: z.ZodNumber;
            }, z.core.$strict>>>;
            rubric: z.ZodString;
            concepts: z.ZodDefault<z.ZodArray<z.ZodObject<{
                bookId: z.ZodString;
                indexSha256: z.ZodString;
                lessonId: z.ZodString;
                conceptId: z.ZodString;
                conceptTitle: z.ZodString;
                pageId: z.ZodOptional<z.ZodString>;
                contentSha256: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>>;
        }, z.core.$strict>>;
        pageRanges: z.ZodOptional<z.ZodArray<z.ZodObject<{
            start: z.ZodNumber;
            end: z.ZodNumber;
        }, z.core.$strict>>>;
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
            correct: "correct";
            partial: "partial";
            unreadable: "unreadable";
            incorrect: "incorrect";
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
            correct: "correct";
            partial: "partial";
            unreadable: "unreadable";
            incorrect: "incorrect";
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
/** Model-backed exam generation request schema. */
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
        recitation: "recitation";
        calculation: "calculation";
        "single-choice": "single-choice";
        "true-false": "true-false";
        "mental-math": "mental-math";
        "written-calculation": "written-calculation";
        "word-problem": "word-problem";
        dictation: "dictation";
        "short-answer": "short-answer";
    }>>;
    questionCount: z.ZodNumber;
    totalPoints: z.ZodNumber;
}, z.core.$strict>;
/** Deterministic request to build a Chinese dictation or recitation paper draft without model calls. */
export declare const chineseDictationPaperRequestSchema: z.ZodObject<{
    requestId: z.ZodString;
    paperId: z.ZodString;
    title: z.ZodString;
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    source: z.ZodEnum<{
        mistakes: "mistakes";
        lesson: "lesson";
        wordbook: "wordbook";
    }>;
    style: z.ZodEnum<{
        tianzi: "tianzi";
        "pinyin-tianzi": "pinyin-tianzi";
        "recitation-lines": "recitation-lines";
    }>;
    firstMode: z.ZodDefault<z.ZodEnum<{
        online: "online";
        paper: "paper";
    }>>;
    includeAudioPrompt: z.ZodDefault<z.ZodBoolean>;
    maskMode: z.ZodDefault<z.ZodEnum<{
        blind: "blind";
        clue: "clue";
    }>>;
    entryIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
    segmentIndexes: z.ZodOptional<z.ZodArray<z.ZodNumber>>;
    mistakeIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
    pointsPerQuestion: z.ZodDefault<z.ZodNumber>;
}, z.core.$strict>;
/** Validated request to create a deterministic Chinese dictation or recitation paper draft. */
export type ChineseDictationPaperRequest = z.infer<typeof chineseDictationPaperRequestSchema>;
/** Deterministic request to build an English dictation or spelling paper draft without model calls. */
export declare const englishDictationPaperRequestSchema: z.ZodObject<{
    requestId: z.ZodString;
    paperId: z.ZodString;
    title: z.ZodString;
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    source: z.ZodEnum<{
        mistakes: "mistakes";
        wordbook: "wordbook";
    }>;
    mode: z.ZodDefault<z.ZodEnum<{
        "listen-spell": "listen-spell";
        "meaning-spell": "meaning-spell";
        "context-cloze": "context-cloze";
    }>>;
    style: z.ZodDefault<z.ZodEnum<{
        "four-line": "four-line";
        lined: "lined";
    }>>;
    firstMode: z.ZodDefault<z.ZodEnum<{
        online: "online";
        paper: "paper";
    }>>;
    includeAudioPrompt: z.ZodDefault<z.ZodBoolean>;
    includeMeaningPrompt: z.ZodDefault<z.ZodBoolean>;
    entryIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
    mistakeIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
    pointsPerQuestion: z.ZodDefault<z.ZodNumber>;
}, z.core.$strict>;
/** Validated request to create a deterministic English dictation or spelling paper draft. */
export type EnglishDictationPaperRequest = z.infer<typeof englishDictationPaperRequestSchema>;
/** Request to create a math mistake redo (zero-LLM) or variant consolidation paper draft. */
export declare const mistakeExamRequestSchema: z.ZodObject<{
    requestId: z.ZodString;
    paperId: z.ZodString;
    title: z.ZodString;
    mode: z.ZodEnum<{
        redo: "redo";
        variant: "variant";
    }>;
    firstMode: z.ZodDefault<z.ZodEnum<{
        online: "online";
        paper: "paper";
    }>>;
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
    mistakeIds: z.ZodArray<z.ZodString>;
    pointsPerQuestion: z.ZodDefault<z.ZodNumber>;
}, z.core.$strict>;
/** Validated request to create a math mistake redo or variant paper draft. */
export type MistakeExamRequest = z.infer<typeof mistakeExamRequestSchema>;
/** Deterministic request to bridge workbook practice pages into the structured Exams paper engine. */
export declare const workbookPaperRequestSchema: z.ZodObject<{
    requestId: z.ZodString;
    paperId: z.ZodString;
    bookId: z.ZodString;
    workbookId: z.ZodString;
    lessonId: z.ZodOptional<z.ZodString>;
    pageIds: z.ZodArray<z.ZodString>;
    firstMode: z.ZodDefault<z.ZodEnum<{
        online: "online";
        paper: "paper";
    }>>;
    startNow: z.ZodDefault<z.ZodBoolean>;
    onlyUnfinished: z.ZodDefault<z.ZodBoolean>;
    title: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Validated request to bridge workbook practice pages into the structured Exams paper engine. */
export type WorkbookPaperRequest = z.infer<typeof workbookPaperRequestSchema>;
/** Reply after creating and optionally starting a workbook practice paper. */
export interface WorkbookPaperReply {
    versionId: string;
    attemptId?: string;
    receipt: ExamVersionReceipt;
}
/** Generation constraints tied to a confirmed textbook index and selected concepts. */
export type ExamGenerationRequest = z.infer<typeof examGenerationSchema>;
/** Persisted version identity and revision returned after saving or sealing a paper. */
export interface ExamVersionReceipt {
    materials?: Record<string, WorkbookMaterial[]>;
    source?: 'school' | 'generated';
    paperId: string;
    versionId: string;
    versionNumber: number;
    sealed: boolean;
    version: ExamVersion;
    revision: number;
}
/** Persisted hint acknowledgement returned when a learner requests a hint during an online quiz. */
export interface ExamHintReceipt {
    attemptId: string;
    questionId: string;
    hintCount: number;
    hint: string;
}
/** Default number of standard questions placed on each printed exam page when explicit pageRanges are absent. */
export declare const QUESTIONS_PER_EXAM_PAGE = 3;
/** Resolve explicit or default question index ranges per printed A4 page. */
export declare function examPageRanges(version: Pick<ExamVersion, 'questions' | 'pageRanges'>): Array<{
    start: number;
    end: number;
}>;
/** Return the 1-based printed page number carrying the given 0-based question index. */
export declare function examQuestionPage(version: Pick<ExamVersion, 'questions' | 'pageRanges'>, questionIndex: number): number;
/** Reply from a paper command: list, version, attempt or recorded hint. */
export type ExamCommandResult = {
    papers: ExamPaperCard[];
    attempts: ExamAttemptView[];
    workspaceId?: string;
} | ExamVersionReceipt | ExamAttemptView | ExamHintReceipt;
/** Runtime check for the JSON result variants returned by the Exam command endpoint. */
export declare const examCommandResultSchema: z.ZodCustom<ExamCommandResult, ExamCommandResult>;
//# sourceMappingURL=schema.d.ts.map