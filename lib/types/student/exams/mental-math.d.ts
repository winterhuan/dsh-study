/** Deterministic zero-LLM primary math paper generator (mental math, column arithmetic, fill-box, compare, mixed ops). */
import { z } from 'zod';
import { type ExamConcept, type ExamVersion } from './schema.ts';
/** Twelve grade-covering deterministic primary-math calculation templates. */
export declare const MENTAL_MATH_TEMPLATES: readonly ["add-sub-20", "mul-div-table", "multi-digit-add-sub", "multi-digit-mul-div", "division-remainder", "decimal-fraction", "unit-conversion", "column-add-sub", "column-mul-div", "fill-box", "compare-ops", "mixed-ops"];
/** One deterministic primary-math template identifier. */
export type MentalMathTemplate = (typeof MENTAL_MATH_TEMPLATES)[number];
/** Validated options for building a deterministic primary-math paper draft. */
export declare const mentalMathDraftSchema: z.ZodObject<{
    paperId: z.ZodString;
    title: z.ZodString;
    bookId: z.ZodString;
    scopeTitle: z.ZodString;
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
    template: z.ZodEnum<{
        "fill-box": "fill-box";
        "add-sub-20": "add-sub-20";
        "mul-div-table": "mul-div-table";
        "multi-digit-add-sub": "multi-digit-add-sub";
        "multi-digit-mul-div": "multi-digit-mul-div";
        "division-remainder": "division-remainder";
        "decimal-fraction": "decimal-fraction";
        "unit-conversion": "unit-conversion";
        "column-add-sub": "column-add-sub";
        "column-mul-div": "column-mul-div";
        "compare-ops": "compare-ops";
        "mixed-ops": "mixed-ops";
    }>;
    count: z.ZodDefault<z.ZodNumber>;
    totalPoints: z.ZodDefault<z.ZodNumber>;
    seed: z.ZodDefault<z.ZodNumber>;
}, z.core.$strict>;
/** Input for deterministic primary-math draft generation. */
export type MentalMathDraftInput = z.infer<typeof mentalMathDraftSchema>;
/** Build a deterministic, exact-arithmetic math ExamVersion draft bound to one confirmed concept.
 * @param input - Template, count, scoring rules and paper metadata.
 * @param concept - Confirmed textbook concept reference from the active math book.
 * @returns Validated ExamVersion draft ready for parent review and sealing.
 */
export declare function buildDeterministicMentalMathDraft(input: MentalMathDraftInput, concept: ExamConcept): ExamVersion;
//# sourceMappingURL=mental-math.d.ts.map