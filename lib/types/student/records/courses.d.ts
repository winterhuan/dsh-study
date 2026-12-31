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
import { classroomAnswersSchema } from './classroom.ts';
export { classroomAnswersSchema };
declare const commandSchema: z.ZodObject<{
    action: z.ZodEnum<{
        review: "review";
        list: "list";
        continue: "continue";
        results: "results";
        read: "read";
        retry: "retry";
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
/** Read all cached results for this owner without fetching external classroom data. */
export declare function courseEvidence(store: StudentRecordStore): {
    request: {
        id: string;
        requestId: string;
        hash: string;
        sessionId: string;
        learnerId: string;
        termId: string;
        selection: {
            bookId: string;
            indexSha256: string;
            target: {
                unit: string;
            } | {
                lessonId: string;
            };
            mode: "course";
            requirement?: string | undefined;
            pageIds?: string[] | undefined;
            audioIds?: string[] | undefined;
        };
        title: string;
        subject: "chinese" | "math" | "english";
        sourcePath: string;
        sourceHash: string;
        createdAt: number;
        audio?: {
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
        }[] | undefined;
        lessonId?: string | undefined;
    };
    answers: {
        id: string;
        question: string;
        answer: string | string[];
        grade: number | null;
        feedback: string;
        correct?: boolean | null | undefined;
        at?: number | undefined;
    }[];
}[];
export declare function admitCourse(exec: Execution, requestId: string, hash: string, selection: KnowledgeGeneration, books: KnowledgeBook[]): Promise<CourseRequest>;
/**
 * Wait for explicit human approval when a `continue` command introduces an unapproved course requirement.
 * @param exec - Authorized Study agent and caller cancellation signal, unbounded by OpenMAIC wait timeout.
 * @param raw - Course command; only `continue` may require confirmation.
 * @returns Newly approved requirement text, or `undefined` when already approved, submitted, or ready.
 */
export declare function confirmCourseRequirement(exec: Execution, raw: CourseCommand): Promise<string | undefined>;
/**
 * Ask the learner to confirm a model-initiated retry before the Host restarts a paused generation step.
 * @param exec - Authorized Study agent and caller cancellation signal.
 * @param raw - Course command; only `retry` needs confirmation.
 */
export declare function confirmCourseRetry(exec: Execution, raw: CourseCommand): Promise<void>;
/**
 * Execute one authorized course command, requesting user confirmation first when a `continue` draft is unapproved.
 * @param exec - Authorized Study agent and cancellation signal.
 * @param raw - Validated course command.
 * @param approved - Optional requirement already confirmed by {@link confirmCourseRequirement}.
 * @returns Persisted course record or read projection.
 */
export declare function courseOperation(exec: Execution, raw: CourseCommand, approved?: string): Promise<StudentJsonValue>;
//# sourceMappingURL=courses.d.ts.map