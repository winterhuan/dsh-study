/** Browser-local text only; native admission remains the authority for submitted answers. */
import { z } from 'zod';
declare const scope: z.ZodDiscriminatedUnion<[z.ZodObject<{
    kind: z.ZodLiteral<"whole">;
}, z.core.$strip>, z.ZodObject<{
    kind: z.ZodLiteral<"sentence">;
    segmentId: z.ZodString;
}, z.core.$strip>], "kind">;
export type ListeningScope = z.infer<typeof scope>;
declare const schema: z.ZodObject<{
    scope: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"whole">;
    }, z.core.$strip>, z.ZodObject<{
        kind: z.ZodLiteral<"sentence">;
        segmentId: z.ZodString;
    }, z.core.$strip>], "kind">>;
    wholeCount: z.ZodDefault<z.ZodNumber>;
    countedReceipt: z.ZodOptional<z.ZodString>;
    revision: z.ZodNumber;
    index: z.ZodNumber;
    answer: z.ZodString;
    request: z.ZodOptional<z.ZodObject<{
        id: z.ZodString;
        payload: z.ZodString;
    }, z.core.$strip>>;
    receipt: z.ZodOptional<z.ZodString>;
    hadRecording: z.ZodBoolean;
    completed: z.ZodDefault<z.ZodArray<z.ZodString>>;
}, z.core.$strip>;
export type ListeningDraft = z.infer<typeof schema>;
/** Read a validated draft without allowing unavailable storage to prevent practice.
 * @param key - Session and source-scoped browser key.
 * @returns Saved draft, or undefined when absent; invalid storage throws to the UI.
 */
export declare function readListeningDraft(key: string): ListeningDraft | undefined;
/** Persist only text and request metadata.
 * @param key - Session and source-scoped browser key.
 * @param value - Bounded draft; recordings must stay in native attachments.
 */
export declare function saveListeningDraft(key: string, value: ListeningDraft): void;
export {};
//# sourceMappingURL=listening-draft.d.ts.map