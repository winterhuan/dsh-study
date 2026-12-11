import { z } from 'zod';
/** Stored sentence timing stays bound to the exact demonstration recording. */
export declare const transcriptSchema: z.ZodObject<{
    audioId: z.ZodString;
    sha256: z.ZodString;
    revision: z.ZodNumber;
    duration: z.ZodNumber;
    state: z.ZodEnum<{
        stale: "stale";
        draft: "draft";
        reviewed: "reviewed";
    }>;
    segments: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        start: z.ZodNumber;
        end: z.ZodNumber;
        text: z.ZodString;
        note: z.ZodOptional<z.ZodString>;
        words: z.ZodOptional<z.ZodArray<z.ZodObject<{
            start: z.ZodNumber;
            end: z.ZodNumber;
            text: z.ZodString;
        }, z.core.$strict>>>;
    }, z.core.$strict>>;
    reviewedAt: z.ZodNullable<z.ZodNumber>;
}, z.core.$strict>;
/** The latest draft or reviewed transcript for one original audio digest. */
export type AudioTranscript = z.infer<typeof transcriptSchema>;
/** Reviewed transcripts can be used for listening and supplied as tutoring context. */
export declare const transcriptCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"read">;
    bookId: z.ZodString;
    audioId: z.ZodString;
    sha256: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"generate">;
    revision: z.ZodNumber;
    requestId: z.ZodString;
    bookId: z.ZodString;
    audioId: z.ZodString;
    sha256: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"save">;
    segments: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        start: z.ZodNumber;
        end: z.ZodNumber;
        text: z.ZodString;
        note: z.ZodOptional<z.ZodString>;
        words: z.ZodOptional<z.ZodArray<z.ZodObject<{
            start: z.ZodNumber;
            end: z.ZodNumber;
            text: z.ZodString;
        }, z.core.$strict>>>;
    }, z.core.$strict>>;
    revision: z.ZodNumber;
    requestId: z.ZodString;
    bookId: z.ZodString;
    audioId: z.ZodString;
    sha256: z.ZodString;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"review">;
    revision: z.ZodNumber;
    requestId: z.ZodString;
    bookId: z.ZodString;
    audioId: z.ZodString;
    sha256: z.ZodString;
}, z.core.$strict>], "action">;
/** Library operations read or revise the transcript for a specific recording. */
export type TranscriptCommand = z.infer<typeof transcriptCommandSchema>;
//# sourceMappingURL=transcript.d.ts.map