import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import { type OpenmaicInputObservation } from '../openmaic/feedback-schema.ts';
export declare const classroomAnswersSchema: z.ZodArray<z.ZodObject<{
    id: z.ZodString;
    question: z.ZodString;
    answer: z.ZodUnion<readonly [z.ZodString, z.ZodArray<z.ZodString>]>;
    grade: z.ZodNullable<z.ZodNumber>;
    feedback: z.ZodString;
    correct: z.ZodOptional<z.ZodNullable<z.ZodBoolean>>;
    at: z.ZodOptional<z.ZodNumber>;
}, z.core.$strip>>;
/** Return the exact provider DTO, including extension fields and empty option lists. */
export declare function courseCapture(db: DatabaseSync, key: string, raw?: unknown): {
    binding: {
        bindingId: string;
        learnerId: string;
        termId: string;
        blockId: string;
        goalId: string;
        familyId: string;
        scope: {
            id: string;
            description: string;
            modality: "listening" | "written" | "oral" | "audiovisual" | "performed";
            numberMax?: number | undefined;
            vocabulary?: string[] | undefined;
        };
    };
    stageId: string;
    base: string;
    learnerKey: string;
    heads: {
        attemptId: string;
        seq: number;
    }[];
    questions: {
        bindingId: string;
        sceneId: string;
        questionId: string;
        snapshot: z.core.util.JSONType;
        snapshotHash: string;
        revision: {
            kind: "manifest";
            stageRev: number;
            sceneRev: number;
        } | {
            kind: "unavailable";
        };
    }[];
} | undefined;
export declare function courseResults(db: DatabaseSync, id: string): {
    id: string;
    question: string;
    answer: string | string[];
    grade: number | null;
    feedback: string;
    correct?: boolean | null | undefined;
    at?: number | undefined;
}[];
/** Old caches contain the complete rendering and submission time, but no provider attempt key. */
export declare function saveCourseResults(db: DatabaseSync, id: string, raw: unknown, observations?: OpenmaicInputObservation[]): void;
/** Create the relational course tables and migrate legacy single-table or v5 course rows in place. */
export declare function ensureCourses(db: DatabaseSync, workspace?: string): void;
/** Relational course storage used by the record store's legacy interactive methods. */
export declare class CourseStore {
    private readonly db;
    readonly workspace: string;
    constructor(db: DatabaseSync, workspace: string);
    admit(id: string, admission: unknown, source: string, lesson: unknown, images?: {
        filename: string;
        data: string;
    }[]): void;
    interactive(id: string): Record<string, unknown> | undefined;
    cards(owner: {
        learnerId: string;
        termId: string;
    }): Record<string, unknown>[];
    /** All cached classroom evidence for the active learner; card limits do not discard history. */
    evidence(owner: {
        learnerId: string;
        termId: string;
    }): {
        admission: string;
        answers: z.infer<typeof classroomAnswersSchema>;
    }[];
    save(id: string, column: 'lesson' | 'result', value: unknown, observations?: OpenmaicInputObservation[]): void;
    /** Drop cached upload image payloads once a course has reached ready state. */
    clearImages(id: string): void;
    /** Read or save bounded provider job metadata for the admitted course. */
    job(id: string, payload?: unknown): unknown;
    /** Claim the original question capture once for its course. */
    questionCapture(key: string, payload?: unknown): unknown;
}
//# sourceMappingURL=classroom.d.ts.map