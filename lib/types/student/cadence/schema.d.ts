/** Daily, weekly and monthly spaced-review cadence models derived from Study learning records. */
import { z } from 'zod';
import type { TutoringSelection } from '../tutoring/schema.ts';
import type { LearningStatus } from '../profile/schema.ts';
/** Review cycle tier: same-evening daily, weekend weekly, or month-end monthly. */
export declare const cadencePeriodSchema: z.ZodEnum<{
    daily: "daily";
    weekly: "weekly";
    monthly: "monthly";
}>;
/** Review cycle tier identifier. */
export type CadencePeriod = z.infer<typeof cadencePeriodSchema>;
/** Three-tier retention ladder corresponding to 1-day, 7-day and 30-day review intervals. */
export declare const retentionStageSchema: z.ZodEnum<{
    daily: "daily";
    weekly: "weekly";
    monthly: "monthly";
    new: "new";
}>;
/** Three-tier retention ladder stage. */
export type RetentionStage = z.infer<typeof retentionStageSchema>;
/** Persisted per-window review check-in state and generated review paper references. */
export declare const cadenceCheckInSchema: z.ZodObject<{
    period: z.ZodEnum<{
        daily: "daily";
        weekly: "weekly";
        monthly: "monthly";
    }>;
    windowKey: z.ZodString;
    completedLessonKeys: z.ZodArray<z.ZodString>;
    completedMistakeIds: z.ZodArray<z.ZodString>;
    examVersionIds: z.ZodArray<z.ZodString>;
    updatedAt: z.ZodNumber;
}, z.core.$strict>;
/** Persisted per-window review check-in record. */
export type CadenceCheckIn = z.infer<typeof cadenceCheckInSchema>;
/** Validated mutations for marking review items done inside a daily/weekly/monthly window. */
export declare const cadenceCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"complete-item">;
    period: z.ZodEnum<{
        daily: "daily";
        weekly: "weekly";
        monthly: "monthly";
    }>;
    windowKey: z.ZodString;
    itemKind: z.ZodEnum<{
        mistake: "mistake";
        lesson: "lesson";
    }>;
    itemKey: z.ZodString;
    done: z.ZodBoolean;
}, z.core.$strict>], "action">;
/** Authorized cadence mutation command. */
export type CadenceCommand = z.infer<typeof cadenceCommandSchema>;
/** Request to deterministically build a zero-LLM review paper for one period and subject. */
export declare const cadencePaperRequestSchema: z.ZodObject<{
    period: z.ZodEnum<{
        daily: "daily";
        weekly: "weekly";
        monthly: "monthly";
    }>;
    windowKey: z.ZodString;
    subject: z.ZodEnum<{
        chinese: "chinese";
        math: "math";
        english: "english";
    }>;
    requestId: z.ZodString;
    paperId: z.ZodString;
    title: z.ZodOptional<z.ZodString>;
    firstMode: z.ZodDefault<z.ZodEnum<{
        online: "online";
        paper: "paper";
    }>>;
    maxQuestions: z.ZodDefault<z.ZodNumber>;
}, z.core.$strict>;
/** Validated request to generate a period review paper. */
export type CadencePaperRequest = z.infer<typeof cadencePaperRequestSchema>;
/** Reason a lesson appears in a daily, weekly or monthly review list. */
export type CadenceLessonSource = 'evidence' | 'due';
/** One lesson scheduled for review inside a specific cadence period. */
export interface CadenceLessonItem {
    key: string;
    bookId: string;
    bookTitle: string;
    lessonId: string;
    lessonTitle: string;
    subject: string;
    sources: CadenceLessonSource[];
    status: LearningStatus;
    retentionStage: RetentionStage;
    due: boolean;
    evidenceCount: number;
    workbookReadyPages: number;
    reviewedInWindow: boolean;
    manualDone: boolean;
    selection: TutoringSelection | null;
}
/** One confirmed mistake scheduled for review inside a specific cadence period. */
export interface CadenceMistakeItem {
    mistakeId: string;
    revision: number;
    subject: string;
    sourceTitle: string;
    number: string;
    stemExcerpt: string;
    status: LearningStatus;
    retentionStage: RetentionStage;
    reviewedInWindow: boolean;
    manualDone: boolean;
}
/** Aggregated review summary for one cadence period (daily, weekly or monthly). */
export interface CadencePeriodSummary {
    period: CadencePeriod;
    windowKey: string;
    fromDate: string;
    toDate: string;
    lessons: CadenceLessonItem[];
    mistakes: CadenceMistakeItem[];
    notebookDue: {
        english: number;
        chinese: number;
        math: number;
    };
    totalItems: number;
    doneItems: number;
    examVersionIds: string[];
    availablePaperQuestions: {
        math: number;
        chinese: number;
        english: number;
    };
}
/** Complete read-only cadence projection returned inside LearningProfileView. */
export interface CadenceView {
    todayKey: string;
    weekKey: string;
    monthKey: string;
    recommendedPeriod: CadencePeriod;
    periods: Record<CadencePeriod, CadencePeriodSummary>;
}
//# sourceMappingURL=schema.d.ts.map