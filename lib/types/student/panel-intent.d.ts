/** Course selections retained in the original native message source. */
import { z } from 'zod';
/** Selected textbook scope and the native Session that requested generation. */
export declare const panelIntentSchema: z.ZodObject<{
    version: z.ZodLiteral<2>;
    nativeSessionId: z.ZodString;
    generation: z.ZodObject<{
        bookId: z.ZodString;
        indexSha256: z.ZodString;
        target: z.ZodUnion<readonly [z.ZodObject<{
            unit: z.ZodString;
        }, z.core.$strict>, z.ZodObject<{
            lessonId: z.ZodString;
        }, z.core.$strict>]>;
        mode: z.ZodLiteral<"course">;
        requirement: z.ZodOptional<z.ZodString>;
        pageIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
        audioIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
    }, z.core.$strict>;
    request: z.ZodString;
}, z.core.$strict>;
export type PanelIntent = z.infer<typeof panelIntentSchema>;
/** Short visible admission text; selected materials remain in the course record. */
export declare function panelDisplay(_intent: PanelIntent): string;
//# sourceMappingURL=panel-intent.d.ts.map