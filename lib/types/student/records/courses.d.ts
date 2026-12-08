/** Generate the classroom for a selection and retain the provider's own results. */
import { z } from 'zod';
import type { ToolExecution } from '@deepseek-ai/dsh-tools';
import { type KnowledgeGeneration, type KnowledgeBook } from '../knowledge/schema.ts';
import { type StudentRecordStore } from './store.ts';
import type { StudentJsonValue } from '../types.ts';
type Execution = Pick<ToolExecution, 'agent' | 'signal'>;
declare const requestSchema: z.ZodObject<{
    id: z.ZodString;
    requestId: z.ZodString;
    hash: z.ZodString;
    sessionId: z.ZodString;
    learnerId: z.ZodString;
    termId: z.ZodString;
    selection: z.ZodObject<{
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
    title: z.ZodString;
    subject: z.ZodEnum<{
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    sourcePath: z.ZodString;
    sourceHash: z.ZodString;
    audio: z.ZodOptional<z.ZodArray<z.ZodObject<{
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
    }, z.core.$strict>>>;
    lessonId: z.ZodOptional<z.ZodString>;
    createdAt: z.ZodNumber;
}, z.core.$strict>;
/** Persisted admission is visible before any model output or external submission. */
export type CourseRequest = z.infer<typeof requestSchema>;
declare const commandSchema: z.ZodObject<{
    action: z.ZodEnum<{
        review: "review";
        list: "list";
        continue: "continue";
        retry: "retry";
        read: "read";
        results: "results";
        media: "media";
        capabilities: "capabilities";
    }>;
    id: z.ZodOptional<z.ZodString>;
    requirement: z.ZodOptional<z.ZodString>;
    elementId: z.ZodOptional<z.ZodString>;
    offset: z.ZodOptional<z.ZodNumber>;
}, z.core.$strict>;
/** Course generation actions and the UI-only result read. */
export type CourseCommand = z.infer<typeof commandSchema>;
export declare function courseRequests(store: StudentRecordStore | undefined): CourseRequest[];
export declare function admitCourse(exec: Execution, requestId: string, hash: string, selection: KnowledgeGeneration, books: KnowledgeBook[]): Promise<CourseRequest>;
export declare function courseOperation(exec: Execution, raw: CourseCommand): Promise<StudentJsonValue>;
export {};
//# sourceMappingURL=courses.d.ts.map