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
    }, z.core.$strict>;
    title: z.ZodString;
    subject: z.ZodEnum<{
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    sourcePath: z.ZodString;
    sourceHash: z.ZodString;
    lessonId: z.ZodOptional<z.ZodString>;
    createdAt: z.ZodNumber;
}, z.core.$strict>;
/** Persisted admission is visible before any model output or external submission. */
export type CourseRequest = z.infer<typeof requestSchema>;
declare const commandSchema: z.ZodObject<{
    language: z.ZodOptional<z.ZodEnum<{
        "zh-CN": "zh-CN";
        "en-US": "en-US";
    }>>;
    enableWebSearch: z.ZodOptional<z.ZodBoolean>;
    enableImageGeneration: z.ZodOptional<z.ZodBoolean>;
    enableVideoGeneration: z.ZodOptional<z.ZodBoolean>;
    enableTTS: z.ZodOptional<z.ZodBoolean>;
    agentMode: z.ZodOptional<z.ZodEnum<{
        default: "default";
        generate: "generate";
    }>>;
    action: z.ZodEnum<{
        list: "list";
        continue: "continue";
        read: "read";
        results: "results";
    }>;
    id: z.ZodOptional<z.ZodString>;
    requirement: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Course generation actions and the UI-only result read. */
export type CourseCommand = z.infer<typeof commandSchema>;
export declare function courseRequests(store: StudentRecordStore | undefined): CourseRequest[];
export declare function admitCourse(exec: Execution, requestId: string, hash: string, selection: KnowledgeGeneration, books: KnowledgeBook[]): Promise<CourseRequest>;
export declare function courseOperation(exec: Execution, raw: CourseCommand): Promise<StudentJsonValue>;
export {};
//# sourceMappingURL=courses.d.ts.map