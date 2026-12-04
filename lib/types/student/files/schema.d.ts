/** Existing optional learner profile retained with imported textbooks. */
import { z } from 'zod';
import type { Branded } from '@deepseek-ai/dsh-brand';
/** Stable learner identity, independent of the OpenMAIC account. */
export type LearnerId = Branded<'StudentLearnerId'>;
/** Stable term identity for retained courses. */
export type TermId = Branded<'StudentTermId'>;
/** Validate active profile fields without interpreting retired settings. */
export declare const termSettingsSchema: z.ZodObject<{
    format: z.ZodLiteral<2>;
    kind: z.ZodLiteral<"term-settings">;
    learnerId: z.ZodOptional<z.ZodPipe<z.ZodString, z.ZodTransform<LearnerId, string>>>;
    termId: z.ZodPipe<z.ZodString, z.ZodTransform<TermId, string>>;
    revision: z.ZodNumber;
    updatedAt: z.ZodNumber;
    profile: z.ZodObject<{
        region: z.ZodString;
        grade: z.ZodNumber;
        term: z.ZodEnum<{
            first: "first";
            second: "second";
        }>;
        schoolYear: z.ZodString;
        schoolSystem: z.ZodEnum<{
            "five-four": "five-four";
            "six-three": "six-three";
        }>;
        nickname: z.ZodString;
        schoolAlias: z.ZodString;
        parentConfirmation: z.ZodDefault<z.ZodString>;
    }, z.core.$strict>;
}, z.core.$catchall<z.ZodJSONSchema>>;
export type TermSettings = z.infer<typeof termSettingsSchema>;
//# sourceMappingURL=schema.d.ts.map