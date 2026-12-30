/** Personal observations remain separate from source-backed learning evidence. */
import { z } from 'zod';
import type { KnowledgePoint } from '../knowledge/point.ts';
import { type TutoringSelection } from '../tutoring/schema.ts';
import type { RewardView } from '../rewards/schema.ts';
import type { StudentSessionId } from '../types.ts';
export declare const profileFieldsSchema: z.ZodObject<{
    name: z.ZodString;
    grade: z.ZodString;
    progress: z.ZodString;
    goal: z.ZodString;
}, z.core.$strict>;
export declare const personalProfileSchema: z.ZodObject<{
    revision: z.ZodNumber;
    fields: z.ZodObject<{
        name: z.ZodString;
        grade: z.ZodString;
        progress: z.ZodString;
        goal: z.ZodString;
    }, z.core.$strict>;
    notes: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        text: z.ZodString;
        at: z.ZodNumber;
    }, z.core.$strip>>;
    lastCourseId: z.ZodNullable<z.ZodString>;
    courseProgress: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodEnum<{
        done: "done";
        active: "active";
    }>>>;
    currentLessons: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodString>>;
    completedLessons: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodNumber>>;
    courseOpenedAt: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodNumber>>;
    courseSyncedAt: z.ZodOptional<z.ZodRecord<z.ZodString, z.ZodNumber>>;
}, z.core.$strip>;
/** Explicit learner details and observations, isolated by workspace owner. */
export type PersonalProfile = z.infer<typeof personalProfileSchema>;
export declare const profileCommandSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
    action: z.ZodLiteral<"course-progress">;
    revision: z.ZodNumber;
    id: z.ZodString;
    state: z.ZodEnum<{
        clear: "clear";
        done: "done";
        active: "active";
    }>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"lesson-progress">;
    revision: z.ZodNumber;
    id: z.ZodString;
    subject: z.ZodString;
    state: z.ZodEnum<{
        clear: "clear";
        done: "done";
        active: "active";
    }>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"save">;
    revision: z.ZodNumber;
    fields: z.ZodObject<{
        name: z.ZodString;
        grade: z.ZodString;
        progress: z.ZodString;
        goal: z.ZodString;
    }, z.core.$strict>;
}, z.core.$strict>, z.ZodObject<{
    action: z.ZodLiteral<"note">;
    id: z.ZodString;
    text: z.ZodString;
}, z.core.$strict>], "action">;
/** Revision-checked fields or an idempotent parent observation. */
export type ProfileCommand = z.infer<typeof profileCommandSchema>;
export declare const learningOwnerSchema: z.ZodObject<{
    learnerId: z.ZodString;
    termId: z.ZodString;
}, z.core.$strip>;
export declare const attemptMaterialSchema: z.ZodObject<{
    owner: z.ZodObject<{
        learnerId: z.ZodString;
        termId: z.ZodString;
    }, z.core.$strip>;
    title: z.ZodOptional<z.ZodString>;
    selection: z.ZodDiscriminatedUnion<[z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"passage">;
        practice: z.ZodOptional<z.ZodObject<{
            conceptId: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
    }, z.core.$strict>, z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"roleplay">;
        mode: z.ZodDefault<z.ZodEnum<{
            script: "script";
            blind: "blind";
        }>>;
    }, z.core.$strict>, z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"recitation">;
        resumeContentSha256: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>, z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"writing">;
    }, z.core.$strict>, z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"math-example">;
    }, z.core.$strict>, z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"math-variant">;
    }, z.core.$strict>, z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"lesson-explainer">;
    }, z.core.$strict>, z.ZodObject<{
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        kind: z.ZodLiteral<"audio">;
        audioId: z.ZodString;
        sha256: z.ZodString;
        resumeRevision: z.ZodOptional<z.ZodNumber>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"mistakes">;
        questions: z.ZodArray<z.ZodObject<{
            mistakeId: z.ZodString;
            revision: z.ZodNumber;
            priorAttempt: z.ZodOptional<z.ZodObject<{
                answer: z.ZodString;
                usedHint: z.ZodOptional<z.ZodBoolean>;
                note: z.ZodOptional<z.ZodString>;
            }, z.core.$strict>>;
        }, z.core.$strict>>;
        group: z.ZodObject<{
            bookId: z.ZodString;
            lessonId: z.ZodString;
            conceptId: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"vocabulary">;
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        entryIds: z.ZodArray<z.ZodString>;
        mode: z.ZodDefault<z.ZodEnum<{
            "listen-phonics": "listen-phonics";
            spell: "spell";
            context: "context";
        }>>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"chinese-wordbook">;
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        entryIds: z.ZodArray<z.ZodString>;
        mode: z.ZodDefault<z.ZodEnum<{
            sentence: "sentence";
            recognize: "recognize";
            dictate: "dictate";
        }>>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"math-notebook">;
        bookId: z.ZodString;
        lessonId: z.ZodString;
        indexSha256: z.ZodString;
        entryIds: z.ZodArray<z.ZodString>;
        mode: z.ZodDefault<z.ZodEnum<{
            recall: "recall";
            flaw: "flaw";
            apply: "apply";
        }>>;
    }, z.core.$strict>, z.ZodObject<{
        kind: z.ZodLiteral<"mistake">;
        mistakeId: z.ZodString;
        revision: z.ZodNumber;
        priorAttempt: z.ZodOptional<z.ZodObject<{
            answer: z.ZodString;
            usedHint: z.ZodOptional<z.ZodBoolean>;
            note: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>>;
        explainMode: z.ZodOptional<z.ZodEnum<{
            standard: "standard";
            explainer: "explainer";
        }>>;
    }, z.core.$strict>], "kind">;
}, z.core.$strip>;
export declare const assessmentSchema: z.ZodObject<{
    attemptId: z.ZodString;
    outcome: z.ZodEnum<{
        unknown: "unknown";
        correct: "correct";
        incorrect: "incorrect";
    }>;
    hint: z.ZodEnum<{
        unknown: "unknown";
        independent: "independent";
        assisted: "assisted";
    }>;
    reason: z.ZodString;
    conceptId: z.ZodOptional<z.ZodString>;
    targetId: z.ZodOptional<z.ZodString>;
}, z.core.$strict>;
/** Immutable tutor judgment bound to an existing native answer. */
export type LearningAssessment = z.infer<typeof assessmentSchema>;
/** Original submission and its known assessment; missing times and help stay unknown. */
export interface LearningEvidence {
    answerId?: string;
    questionId?: string;
    attemptId?: string;
    activity?: string;
    subject?: string;
    workspaceRecord?: boolean;
    judgment?: string;
    correction?: string;
    consolidation?: string;
    knowledgePoints?: KnowledgePoint[];
    knowledgePointIds?: string[];
    mistakeRef?: {
        mistakeId: string;
        revision: number;
        mode: 'redo' | 'variant';
    };
    id: string;
    at: number | null;
    sessionId: StudentSessionId;
    title: string;
    question: string;
    answer: string;
    feedback: string;
    recording: boolean;
    source: 'conversation' | 'classroom' | 'exam' | 'school' | 'standalone' | 'workbook' | 'practice';
    outcome: LearningAssessment['outcome'];
    hint: LearningAssessment['hint'];
    assessed?: boolean;
    targetId?: string;
    selection?: TutoringSelection;
    conceptId?: string;
    courseMaterial?: {
        bookId: string;
        unit: string;
    };
    courseId?: string;
    grade?: number | null;
    examAttempt?: {
        attemptId: string;
        questionId: string;
        versionId: string;
        paperId: string;
        code: string;
        maxPoints: number;
    };
    exam?: {
        attemptId: string;
        questionId: string;
        versionId: string;
        paperId: string;
        bookId: string;
        pageId?: string;
        contentSha256?: string;
        wordbookEntryId?: string;
        code: string;
        maxPoints: number;
        conceptId: string;
        lessonId: string;
        indexSha256: string;
        conceptTitle: string;
    };
}
/** Specialized conversational activity stream distinct from generic lesson Q&A. */
export type LearningActivityKind = 'listening' | 'recitation' | 'roleplay' | 'writing' | 'vocabulary' | 'chinese-wordbook' | 'math-notebook';
/** Descriptive evidence state rather than a mastery percentage. */
export type LearningStatus = 'unknown' | 'weak' | 'assisted' | 'uncertain' | 'progress' | 'stable' | 'review';
/** One related prerequisite concept from the reviewed textbook graph and its descriptive status. */
export interface LearningPrerequisite {
    topicId: string;
    title: string;
    lessonTitle: string;
    status: LearningStatus;
    selectable: boolean;
}
/** A lesson, activity or knowledge point and its practice source. */
export interface LearningTopic {
    knowledgePoint?: KnowledgePoint;
    id: string;
    title: string;
    lessonTitle: string;
    subject: string;
    status: LearningStatus;
    evidenceCount: number;
    latestAt: number | null;
    selection: TutoringSelection | null;
    conceptId?: string;
    activityKind?: LearningActivityKind;
    audioOnlyUnknown?: boolean;
    textbook?: {
        unit?: string;
        title: string;
        order: number;
        remaining: number;
        courses: string[];
    };
    prerequisites?: LearningPrerequisite[];
}
/** One recent authorized conversational learning entry for cross-session continuity. */
export interface RecentLearningActivity {
    id: string;
    sessionId: StudentSessionId;
    at: number;
    title: string;
    hasAttempt: boolean;
    assessed?: boolean;
    selection?: TutoringSelection;
}
/** One pending Study exam attempt surfaced on the workbench or parent overview. */
export interface ExamPendingSummary {
    attemptId: string;
    code: string;
    title: string;
    subject: string;
    mode: 'online' | 'paper';
    state: 'in-progress' | 'awaiting-pages' | 'submitted' | 'review';
    sourceSessionId: StudentSessionId;
    startedAt: number;
}
/** Read-only summary of active and awaiting-review Study exams. */
export interface ExamOverviewSummary {
    inProgress: ExamPendingSummary[];
    awaitingReview: ExamPendingSummary[];
}
/** One demonstration recording missing a reviewed sentence transcript. */
export interface PendingAudioSummary {
    bookId: string;
    bookTitle: string;
    lessonId: string;
    lessonTitle: string;
    audioId: string;
    title: string;
    state: 'none' | 'draft' | 'stale';
}
/** Consolidated deterministic read-only parent todo counts and jump targets. */
export interface ParentOverviewSummary {
    awaitingExams: number;
    openMistakeBatches: number;
    unconfirmedMistakes: number;
    pendingTextbookPages: number;
    pendingAudioTranscripts: number;
    unassessedAttempts: number;
    pendingAudio: PendingAudioSummary[];
}
import type { ChineseWordCategory } from '../chinese-wordbook/schema.ts';
import type { MathNotebookCategory } from '../math-notebook/schema.ts';
import type { ChineseErrorTag, EnglishErrorTag, MathErrorTag } from '../mistakes/schema.ts';
import type { WritingPortfolioEntry } from '../tutoring/writing-archive.ts';
/** Descriptive English totals; they never represent mastery or study time. */
export interface EnglishLearningSummary {
    listeningAttempts: number;
    listeningLessons: number;
    vocabulary: number;
    vocabularyStates?: Record<string, LearningStatus>;
    practiceAttempts?: number;
    practiceLessons?: number;
    roleplayAttempts?: number;
    vocabularyAttempts?: number;
    mistakeTags?: Partial<Record<EnglishErrorTag, number>>;
    writingPortfolio?: WritingPortfolioEntry[];
}
/** Descriptive Chinese totals; they never represent mastery, recitation grades or essay scores. */
export interface ChineseLearningSummary {
    readingAttempts: number;
    readingLessons: number;
    wordbook: number;
    wordbookByCategory: Record<ChineseWordCategory, number>;
    wordbookStates?: Record<string, LearningStatus>;
    mistakeTags: Partial<Record<ChineseErrorTag, number>>;
    writingPortfolio?: WritingPortfolioEntry[];
}
/** Descriptive Math totals; they never represent mastery, calculation speed or aptitude scores. */
export interface MathLearningSummary {
    practiceAttempts: number;
    practiceLessons: number;
    notebook: number;
    notebookByCategory: Record<MathNotebookCategory, number>;
    notebookStates?: Record<string, LearningStatus>;
    mistakeTags: Partial<Record<MathErrorTag, number>>;
}
/** Authorized topic summary and one page of original answer evidence. */
export interface LearningProfileView {
    history?: {
        total: number;
        correct: number;
        wrong: number;
        partial: number;
        corrected: number;
        consolidated: number;
        recent: number;
        recentCorrect: number;
        previous: number;
        previousCorrect: number;
        latestAt: number | null;
    };
    profile: PersonalProfile;
    topics: LearningTopic[];
    evidence: LearningEvidence[];
    total: number;
    offset: number;
    partial: boolean;
    rewards: RewardView;
    weekly?: import('./review.ts').WeeklyReview;
    english?: EnglishLearningSummary;
    chinese?: ChineseLearningSummary;
    math?: MathLearningSummary;
    recentActivities?: RecentLearningActivity[];
    examSummary?: ExamOverviewSummary;
    mistakeStates?: Record<string, LearningStatus>;
    parentOverview?: ParentOverviewSummary;
    unassessedCount?: number;
    allEvidenceTotal?: number;
    sessionSummary?: {
        total: number;
        independent: number;
        assisted: number;
        incorrect: number;
        pending: number;
    };
    cadence?: import('../cadence/schema.ts').CadenceView;
}
//# sourceMappingURL=schema.d.ts.map