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
        kind: z.ZodLiteral<"turn">;
        turnId: z.ZodString;
        question: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"listening">;
        requestId: z.ZodString;
        segmentId: z.ZodString;
        transcriptRevision: z.ZodNumber;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"recitation">;
        requestId: z.ZodString;
        segmentId: z.ZodString;
        contentSha256: z.ZodString;
    }, z.core.$strict>], "kind">;
    targetId: z.ZodOptional<z.ZodString>;
    answer: z.ZodString;
    readingReview: z.ZodOptional<z.ZodObject<{
        recognized: z.ZodString;
        text: z.ZodString;
    }, z.core.$strict>>;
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
    workImage: z.ZodOptional<z.ZodObject<{
        mediaType: z.ZodEnum<{
            "image/jpeg": "image/jpeg";
            "image/png": "image/png";
            "image/webp": "image/webp";
        }>;
        data: z.ZodString;
        label: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** One actual attempt submitted from a teaching aid or listening message. */
export type TutoringAnswer = z.infer<typeof tutoringAnswerSchema>;
/** Resolve reviewed listening material from the original authorized message; stale revisions reject.
 * @param agent - Authorized session containing the listening request.
 * @param store - Its workspace recording store.
 * @param source - Submitted listening identity.
 * @returns Original recording and the reviewed segment, when selected.
 */
export declare function listeningSource(agent: Agent, store: StudentRecordStore, source: Extract<TutoringAnswer['source'], {
    kind: 'listening';
}>): {
    audio: {
        id: string;
        bookId: string;
        lessonId: string;
        pageIds: string[];
        title: string;
        description: string;
        filename: string;
        path: string;
        sha256: string;
        mediaType: "audio/mp4" | "audio/mpeg" | "audio/wav";
        byteLength: number;
        duration: number;
        createdAt: number;
    };
    segment: {
        id: string;
        start: number;
        end: number;
        text: string;
        note?: string | undefined;
        words?: {
            start: number;
            end: number;
            text: string;
        }[] | undefined;
    } | undefined;
};
/** Resolve confirmed text-only Chinese recitation material from the original authorized message.
 * @param agent - Authorized session containing the recitation request.
 * @param source - Submitted recitation identity.
 * @returns Recitation metadata and matching segment; rejects missing or stale content digests.
 */
export declare function recitationSource(agent: Agent, source: Extract<TutoringAnswer['source'], {
    kind: 'recitation';
}>): {
    recitation: {
        bookId: string;
        lessonId: string;
        indexSha256: string;
        contentSha256: string;
        title: string;
        subject?: "chinese" | "english";
        segments: import("./recitation.ts").RecitationSegment[];
    };
    segment: {
        id: string;
        text: string;
    };
};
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