/** Pure client-safe metadata schema for the `study_practice_pack` tool. */
import { z } from 'zod';
export declare const PRACTICE_PACK_TOOL_NAME = "study_practice_pack";
/** One structured question inside a multi-step practice pack. */
export declare const practicePackItemSchema: z.ZodObject<{
    id: z.ZodString;
    prompt: z.ZodString;
    kind: z.ZodDefault<z.ZodEnum<{
        fill: "fill";
        choice: "choice";
        calc: "calc";
    }>>;
    checkKind: z.ZodDefault<z.ZodEnum<{
        exact: "exact";
        "english-spell": "english-spell";
        "chinese-dictate": "chinese-dictate";
        "math-expr": "math-expr";
        "self-check": "self-check";
        lab3d: "lab3d";
    }>>;
    options: z.ZodOptional<z.ZodArray<z.ZodString>>;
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
    hints: z.ZodDefault<z.ZodArray<z.ZodString>>;
    explanation: z.ZodOptional<z.ZodString>;
    speakText: z.ZodOptional<z.ZodString>;
    speakLanguage: z.ZodOptional<z.ZodEnum<{
        zh: "zh";
        en: "en";
    }>>;
    targetId: z.ZodOptional<z.ZodString>;
    conceptId: z.ZodOptional<z.ZodString>;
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
}, z.core.$strict>;
/** Persisted meta payload for a rendered practice pack card. */
export declare const practicePackMetaSchema: z.ZodObject<{
    kind: z.ZodLiteral<"study-practice-pack">;
    title: z.ZodString;
    subject: z.ZodDefault<z.ZodEnum<{
        other: "other";
        chinese: "chinese";
        math: "math";
        english: "english";
    }>>;
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        prompt: z.ZodString;
        kind: z.ZodDefault<z.ZodEnum<{
            fill: "fill";
            choice: "choice";
            calc: "calc";
        }>>;
        checkKind: z.ZodDefault<z.ZodEnum<{
            exact: "exact";
            "english-spell": "english-spell";
            "chinese-dictate": "chinese-dictate";
            "math-expr": "math-expr";
            "self-check": "self-check";
            lab3d: "lab3d";
        }>>;
        options: z.ZodOptional<z.ZodArray<z.ZodString>>;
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
        hints: z.ZodDefault<z.ZodArray<z.ZodString>>;
        explanation: z.ZodOptional<z.ZodString>;
        speakText: z.ZodOptional<z.ZodString>;
        speakLanguage: z.ZodOptional<z.ZodEnum<{
            zh: "zh";
            en: "en";
        }>>;
        targetId: z.ZodOptional<z.ZodString>;
        conceptId: z.ZodOptional<z.ZodString>;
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
    }, z.core.$strict>>;
}, z.core.$strict>;
export type PracticePackItem = z.infer<typeof practicePackItemSchema>;
export type PracticePackMeta = z.infer<typeof practicePackMetaSchema>;
/** Extract a validated practice-pack meta block from persisted tool result meta.
 * @param meta - Unknown persisted meta object.
 * @returns Parsed PracticePackMeta or undefined when absent/invalid.
 */
export declare function practicePackMetaFrom(meta: unknown): PracticePackMeta | undefined;
//# sourceMappingURL=practice-pack-meta.d.ts.map