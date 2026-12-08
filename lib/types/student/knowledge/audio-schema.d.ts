/** Demonstration recordings belong to textbook lessons, independently of learner evidence. */
import { z } from 'zod';
import type { KnowledgeLesson } from './schema.ts';
/** Maximum original size supported by the workspace material reader. */
export declare const MAX_AUDIO_BYTES: number;
/** Validated immutable recording metadata; text is supplied by the person importing it. */
export declare const lessonAudioSchema: z.ZodObject<{
    id: z.ZodString;
    bookId: z.ZodString;
    lessonId: z.ZodString;
    pageIds: z.ZodArray<z.ZodString>;
    title: z.ZodString;
    description: z.ZodString;
    filename: z.ZodString;
    path: z.ZodString;
    sha256: z.ZodString;
    mediaType: z.ZodEnum<{
        "audio/mp4": "audio/mp4";
        "audio/mpeg": "audio/mpeg";
        "audio/wav": "audio/wav";
    }>;
    byteLength: z.ZodNumber;
    duration: z.ZodNumber;
    createdAt: z.ZodNumber;
}, z.core.$strict>;
/** A retained teacher or textbook recording; it does not certify pronunciation or mastery. */
export type LessonAudio = z.infer<typeof lessonAudioSchema>;
/** Browser upload binds the original to the exact lesson the user selected. */
export declare const audioUploadSchema: z.ZodObject<{
    bookId: z.ZodString;
    lessonId: z.ZodString;
    indexSha256: z.ZodString;
    title: z.ZodString;
    description: z.ZodString;
    filename: z.ZodString;
    data: z.ZodString;
}, z.core.$strict>;
/** JSON upload accepted by the authenticated library. */
export type AudioUpload = z.infer<typeof audioUploadSchema>;
/** Require the original lesson's pages before using a recording after reindexing. */
export declare function audioBelongsToLesson(audio: LessonAudio, lesson: KnowledgeLesson): boolean;
//# sourceMappingURL=audio-schema.d.ts.map