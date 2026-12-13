/** Deterministic zero-LLM primary mental-math paper generator bound to confirmed textbook concepts. */
import { z } from 'zod';
import { type ExamConcept, type ExamVersion } from './schema.ts';
/** Seven grade-covering deterministic mental-math calculation templates. */
export declare const MENTAL_MATH_TEMPLATES: readonly ["add-sub-20", "mul-div-table", "multi-digit-add-sub", "multi-digit-mul-div", "division-remainder", "decimal-fraction", "unit-conversion"];
/** One deterministic mental-math template identifier. */
export type MentalMathTemplate = (typeof MENTAL_MATH_TEMPLATES)[number];
/** Validated options for building a deterministic mental-math paper draft. */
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
        "add-sub-20": "add-sub-20";
        "mul-div-table": "mul-div-table";
        "multi-digit-add-sub": "multi-digit-add-sub";
        "multi-digit-mul-div": "multi-digit-mul-div";
        "division-remainder": "division-remainder";
        "decimal-fraction": "decimal-fraction";
        "unit-conversion": "unit-conversion";
    }>;
    count: z.ZodDefault<z.ZodNumber>;
    totalPoints: z.ZodDefault<z.ZodNumber>;
    seed: z.ZodDefault<z.ZodNumber>;
}, z.core.$strict>;
/** Input for deterministic mental-math draft generation. */
export type MentalMathDraftInput = z.infer<typeof mentalMathDraftSchema>;
/** Build a deterministic, exact-arithmetic mental-math ExamVersion draft bound to one confirmed concept.
 * @param input - Template, count, scoring rules and paper metadata.
 * @param concept - Confirmed textbook concept reference from the active math book.
 * @returns Validated ExamVersion draft ready for parent review and sealing.
 */
export declare function buildDeterministicMentalMathDraft(input: MentalMathDraftInput, concept: ExamConcept): ExamVersion;
//# sourceMappingURL=mental-math.d.ts.map