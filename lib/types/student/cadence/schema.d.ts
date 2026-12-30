/** Daily, weekly and monthly spaced-review cadence models with discipline-specific tracking (Math depth, English daily streak, Chinese reading volume). */
import { z } from 'zod';
import type { TutoringSelection } from '../tutoring/schema.ts';
import type { LearningStatus } from '../profile/schema.ts';
import type { ReadingGenre, ShelfBook } from '../reading/schema.ts';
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
/** Four-step math mastery progression: uncorrected -> redone original -> variant mastered -> spaced rechecked. */
export declare const mathMasteryStageSchema: z.ZodEnum<{
    uncorrected: "uncorrected";
    redone: "redone";
    mastered: "mastered";
    rechecked: "rechecked";
}>;
/** Four-step math mistake mastery stage. */
export type MathMasteryStage = z.infer<typeof mathMasteryStageSchema>;
/** Category of a logged Chinese reading item. */
export declare const readingCategorySchema: z.ZodEnum<{
    book: "book";
    workbook: "workbook";
    story: "story";
    science: "science";
    poem: "poem";
}>;
/** Chinese reading material category. */
export type ReadingCategory = z.infer<typeof readingCategorySchema>;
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
/** One persisted Chinese reading accumulation entry (from workbook passages, pasted passages, or extracurricular books). */
export declare const readingEntrySchema: z.ZodObject<{
    id: z.ZodString;
    date: z.ZodString;
    title: z.ZodString;
    category: z.ZodEnum<{
        book: "book";
        workbook: "workbook";
        story: "story";
        science: "science";
        poem: "poem";
    }>;
    chars: z.ZodNumber;
    pages: z.ZodNumber;
    sourceKey: z.ZodOptional<z.ZodString>;
    content: z.ZodOptional<z.ZodString>;
    note: z.ZodDefault<z.ZodString>;
    at: z.ZodNumber;
}, z.core.$strict>;
/** Persisted Chinese reading entry. */
export type ReadingEntry = z.infer<typeof readingEntrySchema>;
/** One persisted daily English touch record (e.g. casual listening/playlist check-in). */
export declare const englishTouchSchema: z.ZodObject<{
    date: z.ZodString;
    kind: z.ZodEnum<{
        reading: "reading";
        listening: "listening";
        vocab: "vocab";
    }>;
    note: z.ZodDefault<z.ZodString>;
    at: z.ZodNumber;
}, z.core.$strict>;
/** Persisted daily English continuity touch record. */
export type EnglishTouch = z.infer<typeof englishTouchSchema>;
/** Validated mutations for cadence review completion, English daily continuity, and Chinese reading accumulation. */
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
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"english-touch">;
    date: z.ZodString;
    kind: z.ZodDefault<z.ZodEnum<{
        reading: "reading";
        listening: "listening";
        vocab: "vocab";
    }>>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"log-reading">;
    date: z.ZodString;
    title: z.ZodString;
    category: z.ZodEnum<{
        book: "book";
        workbook: "workbook";
        story: "story";
        science: "science";
        poem: "poem";
    }>;
    chars: z.ZodOptional<z.ZodNumber>;
    pages: z.ZodOptional<z.ZodNumber>;
    sourceKey: z.ZodOptional<z.ZodString>;
    content: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"remove-reading">;
    id: z.ZodString;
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
    mathStage?: MathMasteryStage;
}
/** One math mistake tracked through the four-step mastery funnel (redo -> transfer variant -> recheck). */
export interface MathMasteryItem {
    mistakeId: string;
    revision: number;
    sourceTitle: string;
    number: string;
    stemExcerpt: string;
    stage: MathMasteryStage;
    originalPassed: boolean;
    variantPassed: boolean;
}
/** Math depth summary ("透"): distinguishes original redo from genuine transfer-variant mastery. */
export interface MathMasterySummary {
    totalMistakes: number;
    uncorrected: number;
    redoneAwaitingVariant: number;
    mastered: number;
    rechecked: number;
    focusItems: MathMasteryItem[];
}
/** One day dot in the 7-day English daily continuity strip. */
export interface EnglishDayDot {
    date: string;
    done: boolean;
}
/** English daily continuity summary ("勤"): tracks streak, today's floor, and gap warning. */
export interface EnglishStreakSummary {
    todayDone: boolean;
    streakDays: number;
    gapDays: number | null;
    lastActiveDate: string | null;
    recentDays: EnglishDayDot[];
    dueVocabCount: number;
    recommendedLesson?: {
        bookId: string;
        lessonId: string;
        title: string;
    };
}
/** One unread reading passage surfaced from companion Chinese workbooks for daily reading expansion. */
export interface ChineseReadingPassage {
    sourceKey: string;
    title: string;
    lessonTitle: string;
    pageNumber: number;
    chars: number;
    excerpt: string;
    content: string;
}
/** Chinese reading volume summary ("堆"): tracks daily/weekly/monthly/total reading accumulation, bookshelf progress, genre balance, and unread passages. */
export interface ChineseReadingSummary {
    todayCount: number;
    weekCount: number;
    weekChars: number;
    monthCount: number;
    monthChars: number;
    totalCount: number;
    totalChars: number;
    totalPages: number;
    workbookPassageTotal: number;
    workbookPassageRead: number;
    booksReading: number;
    booksFinished: number;
    libraryPassageCount: number;
    genreCounts: Record<ReadingGenre, number>;
    leastReadGenre: ReadingGenre;
    activeBooks: ShelfBook[];
    recommendedPassages: ChineseReadingPassage[];
    recentReadings: ReadingEntry[];
}
/** Three-subject discipline trackers aligned with Math depth, English daily continuity, and Chinese reading volume. */
export interface CadenceDisciplines {
    math: MathMasterySummary;
    english: EnglishStreakSummary;
    chinese: ChineseReadingSummary;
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
    /** Ordered eligible mistakes, including those beyond the visible list. */
    paperMistakeIds?: string[];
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
    disciplines: CadenceDisciplines;
}
//# sourceMappingURL=schema.d.ts.map