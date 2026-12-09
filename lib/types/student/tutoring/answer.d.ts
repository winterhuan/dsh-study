import { z } from 'zod';
import type { Agent } from '@deepseek-ai/dsh-agent';
import type { AttachmentAdmissionPart, AttachmentStore } from '@deepseek-ai/dsh-attachment';
import type { StudentRecordStore } from '../records/store.ts';
/** Bounded learner input; the source is resolved from the authorized session. */
export declare const tutoringAnswerSchema: z.ZodObject<{
    source: z.ZodDiscriminatedUnion<[z.ZodObject<{
        kind: z.ZodLiteral<"aid">;
        callId: z.ZodString;
        question: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"listening">;
        requestId: z.ZodString;
        segmentId: z.ZodString;
        transcriptRevision: z.ZodNumber;
    }, z.core.$strict>], "kind">;
    answer: z.ZodString;
    recording: z.ZodOptional<z.ZodObject<{
        mediaType: z.ZodEnum<{
            "audio/mp4": "audio/mp4";
            "audio/mpeg": "audio/mpeg";
            "audio/wav": "audio/wav";
            "audio/webm": "audio/webm";
            "audio/ogg": "audio/ogg";
        }>;
        data: z.ZodString;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** One actual attempt submitted from a teaching aid or listening message. */
export type TutoringAnswer = z.infer<typeof tutoringAnswerSchema>;
/** Resolve the source in native history and retain the actual attempt as message content.
 * @param agent - Authorized main conversation.
 * @param store - Workspace records for reviewed sentence timing.
 * @param attachments - Native attachment storage.
 * @param input - Parsed learner response.
 * @returns Source context, display question, text and optional recording; rejects missing or stale source material.
 */
export declare function tutoringAnswerContent(agent: Agent, store: StudentRecordStore, attachments: AttachmentStore, input: TutoringAnswer): Promise<{
    context: string;
    question: string;
    parts: AttachmentAdmissionPart[];
}>;
//# sourceMappingURL=answer.d.ts.map