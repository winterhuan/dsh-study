import { z } from 'zod';
/** Default OpenMAIC origin when the parent has not saved one and OPENMAIC_BASE is unset. */
export declare const DEFAULT_OPENMAIC_BASE = "https://open.maic.chat";
/**
 * Accept an http(s) origin or origin-plus-path. Credentials, queries and hashes are rejected
 * so a saved address cannot smuggle a secret.
 * @param value - parent input or environment value.
 * @returns the normalized base, an empty string when the input is blank, or undefined when it is unsafe.
 */
export declare function normalizeOpenmaicBase(value: string): string | undefined;
/**
 * Parent setting wins, then OPENMAIC_BASE, then the default origin.
 * An invalid saved or environment value is skipped rather than failing a status read.
 * @param saved - the parent's saved base, when present.
 * @param env - the OPENMAIC_BASE environment value, when present.
 * @returns the first valid base or the default origin.
 */
export declare function effectiveOpenmaicBase(saved: string | undefined, env: string | undefined): string;
/**
 * Validate a lesson URL before opening it in the browser.
 * @param value - the recorded lesson address.
 * @returns an http(s) URL with no embedded credentials, or undefined when it is unsafe or invalid.
 */
export declare function lessonHttpUrl(value: string): string | undefined;
/** Maximum UTF-16 length of the complete outbound classroom requirement. */
export declare const COURSE_REQUIREMENT_LIMIT = 8000;
/** Official generation flags, sent only when explicitly supplied. */
export declare const courseGenerationOptionsSchema: z.ZodObject<{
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
}, z.core.$strict>;
/** Validated interactive course saved in the protected database. */
export declare const lessonSchema: z.ZodObject<{
    id: z.ZodString;
    status: z.ZodEnum<{
        unknown: "unknown";
        failed: "failed";
        generating: "generating";
        ready: "ready";
        planned: "planned";
    }>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    title: z.ZodString;
    requirement: z.ZodString;
    generationOptions: z.ZodOptional<z.ZodObject<{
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
    }, z.core.$strict>>;
    subject: z.ZodOptional<z.ZodEnum<{
        chinese: "chinese";
        math: "math";
        english: "english";
    }>>;
    objectiveId: z.ZodOptional<z.ZodString>;
    base: z.ZodString;
    learnerId: z.ZodOptional<z.ZodString>;
    termId: z.ZodOptional<z.ZodString>;
    blockId: z.ZodOptional<z.ZodString>;
    learnerKey: z.ZodOptional<z.ZodString>;
    jobId: z.ZodOptional<z.ZodString>;
    pollUrl: z.ZodOptional<z.ZodString>;
    runId: z.ZodOptional<z.ZodString>;
    commandId: z.ZodOptional<z.ZodString>;
    retryable: z.ZodOptional<z.ZodBoolean>;
    classroomId: z.ZodOptional<z.ZodString>;
    url: z.ZodOptional<z.ZodString>;
    warning: z.ZodOptional<z.ZodString>;
    error: z.ZodOptional<z.ZodString>;
    feedback: z.ZodOptional<z.ZodObject<{
        bindingId: z.ZodString;
        learnerId: z.ZodString;
        termId: z.ZodString;
        blockId: z.ZodString;
        goalId: z.ZodString;
        familyId: z.ZodString;
        scope: z.ZodObject<{
            id: z.ZodString;
            description: z.ZodString;
            modality: z.ZodEnum<{
                written: "written";
                oral: "oral";
                listening: "listening";
                audiovisual: "audiovisual";
                performed: "performed";
            }>;
            numberMax: z.ZodOptional<z.ZodNumber>;
            vocabulary: z.ZodOptional<z.ZodArray<z.ZodString>>;
        }, z.core.$strict>;
    }, z.core.$strict>>;
    checkpoint: z.ZodOptional<z.ZodObject<{
        bindingId: z.ZodString;
        attempts: z.ZodArray<z.ZodObject<{
            attemptId: z.ZodString;
            seq: z.ZodNumber;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
    summary: z.ZodOptional<z.ZodObject<{
        fetchedAt: z.ZodString;
        outline: z.ZodString;
        scenes: z.ZodArray<z.ZodObject<{
            title: z.ZodString;
            summary: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>>;
}, z.core.$strict>;
/** One interactive course stored in the protected database. */
export type InteractiveLesson = z.infer<typeof lessonSchema>;
/** Lesson log projection served with the workbench payload. */
export interface InteractiveLessons {
    baseUrl: string;
    lessons: InteractiveLesson[];
    /** Set when the file exists but some or all of it cannot be shown. The rest of the desk still loads. */
    error?: string;
}
/** Retained learning content for the current learner and term, independent of daily arrangements. */
/**
 * Build the settings half of the projection before a file read.
 * @param savedBase - the parent's saved base, when present.
 * @param lessons - the lesson rows to display; defaults to an empty list.
 * @param error - a read failure to display alongside the remaining workbench.
 * @returns the lesson rows and resolved service address.
 */
export declare function interactiveLessonsView(savedBase: string | undefined, lessons?: InteractiveLesson[], error?: string): InteractiveLessons;
/** Courses retained for the current learner and term. */
export interface LearningContent {
    learnerId: string | null;
    termId: string;
    catalog: InteractiveLessons;
}
//# sourceMappingURL=openmaic.d.ts.map