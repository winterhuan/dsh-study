/** Client RPC action builders decoupling DSH Remote calls from slot registration and UI components. */
import type { Context } from '@deepseek-ai/cordis';
import type { StudyNavigator } from '../platform/navigation/navigator.ts';
import type { StudyToastController } from '../platform/toast/store.ts';
import type { KnowledgeGeneration, KnowledgeLessonSelection } from '../../knowledge/schema.ts';
import type { TutoringSelection } from '../../tutoring/schema.ts';
import type { TtsRequest } from '../../tts/config.ts';
import type { RenderExplainerMp4Request } from '../../video/schema.ts';
import type { ProfileCommand } from '../../profile/schema.ts';
import type { RewardCommand } from '../../rewards/schema.ts';
import type { BankCommand, CadenceCommand, CadencePaperRequest, GraphCommand, MistakeExamRequest, StudentJsonValue, StudentSessionId, Textbook, WorkbookCommand, WorkbookPaperRequest } from '../../types.ts';
import type { MistakeActions } from '../mistakes-view.tsx';
import type { TextbookActions } from '../textbooks-view.tsx';
import type { AudioActions } from '../knowledge/audio.tsx';
import type { PracticeActions } from '../practice-runner.tsx';
import type { VocabularyActions } from '../vocabulary-actions.ts';
import type { ChineseWordbookActions } from '../chinese-wordbook-actions.ts';
import type { MathNotebookActions } from '../math-notebook-actions.ts';
import type { ExamActions } from '../exams-view.tsx';
import type { ReadingActions } from '../reading-library.tsx';
declare module '@deepseek-ai/dsh-api-session-controller/client' {
    interface SessionReferenceSourceMap {
        studentAssessmentDraft: unknown;
    }
}
export interface SessionNavigationHelpers {
    prepareSession: (id: string) => Promise<StudentSessionId>;
    openSession: (id: string) => Promise<void>;
}
/** Create DSH session unarchive/refresh/open helpers used by both the navigator and RPC actions. */
export declare function createSessionHelpers(scope: Context): SessionNavigationHelpers;
export interface CreateStudyActionsDeps extends SessionNavigationHelpers {
    navigator: StudyNavigator;
    toast: StudyToastController;
    selectKnowledgePanel: () => void;
    openWorkbenchTab: () => void;
}
/** Construct all domain-grouped client RPC action facades bound to a DSH client scope. */
export declare function createStudyActions(scope: Context, deps: CreateStudyActionsDeps): {
    notify: (message: string, success: boolean) => void;
    prepareSession: (id: string) => Promise<StudentSessionId>;
    openSession: (id: string) => Promise<void>;
    openLesson: (sessionId: StudentSessionId, lessonId: string) => Promise<import("../../openmaic/playback.ts").OpenmaicPlaybackResult>;
    synthesizeSpeech: (sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<import("../../types.ts").TtsReply>;
    exportExplainerMp4: (sessionId: StudentSessionId, request: RenderExplainerMp4Request, signal: AbortSignal) => Promise<import("../../types.ts").RenderExplainerMp4Reply>;
    transcript: (sessionId: StudentSessionId, command: Parameters<NonNullable<ExamActions["transcript"]>>[1], signal?: AbortSignal) => Promise<{
        audioId: string;
        sha256: string;
        revision: number;
        duration: number;
        state: "draft" | "stale" | "reviewed";
        segments: {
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
        }[];
        reviewedAt: number | null;
    } | null>;
    workbookImage: (sessionId: StudentSessionId, pageId: string, photoId: string, signal?: AbortSignal) => Promise<{
        data: string;
        mediaType: string;
    }>;
    startTutoring: (sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>;
    startLearning: (sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>;
    draftTutoring: (sessionId: StudentSessionId, prompt: string) => void;
    practice: PracticeActions;
    vocabulary: VocabularyActions;
    chineseWordbook: ChineseWordbookActions;
    mathNotebook: MathNotebookActions;
    mistakeActions: (sessionId: StudentSessionId) => MistakeActions;
    textbookActions: (sessionId: StudentSessionId) => TextbookActions;
    examActions: ExamActions;
    generation: {
        openCourse(sessionId: StudentSessionId, id: string): Promise<void>;
        create(source: StudentSessionId): Promise<import("@deepseek-ai/dsh-session").SessionId>;
        submit(sessionId: StudentSessionId, selection: KnowledgeGeneration, requestId: string): Promise<void>;
    };
    readingActions: ReadingActions;
    audioActions: AudioActions;
    cadenceActions: {
        command: (sessionId: StudentSessionId, command: CadenceCommand) => Promise<{
            checkIn?: import("../../types.ts").CadenceCheckIn;
            englishTouch?: import("../../types.ts").EnglishTouch;
            reading?: import("../../types.ts").ReadingEntry;
            removed?: boolean;
        }>;
        createPaper: (sessionId: StudentSessionId, request: CadencePaperRequest) => Promise<import("../../types.ts").ExamVersionReceipt>;
        createMathVariantPaper: (sessionId: StudentSessionId, request: MistakeExamRequest) => Promise<import("../../types.ts").ExamVersionReceipt>;
        openExamVersion: (sessionId: StudentSessionId, versionId: string) => void;
    };
    profileActions: {
        openSession: (id: string) => Promise<void>;
        recoverAssessment(sessionId: StudentSessionId, prompt: string): Promise<void>;
        update: (sessionId: StudentSessionId, command: ProfileCommand) => Promise<{
            revision: number;
            fields: {
                name: string;
                grade: string;
                progress: string;
                goal: string;
            };
            notes: {
                id: string;
                text: string;
                at: number;
            }[];
            lastCourseId: string | null;
            courseProgress?: Record<string, "done" | "active"> | undefined;
            currentLessons?: Record<string, string> | undefined;
            completedLessons?: Record<string, number> | undefined;
            courseOpenedAt?: Record<string, number> | undefined;
            courseSyncedAt?: Record<string, number> | undefined;
        }>;
    };
    knowledgeGraphAndBank: {
        graph: (id: StudentSessionId, c: GraphCommand) => Promise<StudentJsonValue>;
        bank: (id: StudentSessionId, c: BankCommand) => Promise<StudentJsonValue>;
        notify: (message: string, success: boolean) => void;
        openExamVersion: (sessionId: StudentSessionId, versionId: string) => void;
        workbookImage: (sessionId: StudentSessionId, pageId: string, photoId: string, signal?: AbortSignal) => Promise<{
            data: string;
            mediaType: string;
        }>;
    };
    knowledgeShelfProps: {
        embedded: true;
        workbook: (id: StudentSessionId, command: WorkbookCommand, signal: AbortSignal) => Promise<import("../../types.ts").WorkbookReply>;
        startTutoring: (sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>;
        generation: {
            openCourse(sessionId: StudentSessionId, id: string): Promise<void>;
            create(source: StudentSessionId): Promise<import("@deepseek-ai/dsh-session").SessionId>;
            submit(sessionId: StudentSessionId, selection: KnowledgeGeneration, requestId: string): Promise<void>;
        };
        vocabulary: VocabularyActions;
        chineseWordbook: ChineseWordbookActions;
        mathNotebook: MathNotebookActions;
        synthesizeSpeech: (sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<import("../../types.ts").TtsReply>;
        startLesson: (sessionId: StudentSessionId, selection: KnowledgeLessonSelection, requestId: string) => Promise<void>;
        audioActions: AudioActions;
        setBookEnabled: (id: StudentSessionId, book: Textbook) => Promise<void>;
        pairPhone: (id: StudentSessionId) => Promise<import("../../types.ts").TextbookPairing>;
        openWorkbookPaper: (sessionId: StudentSessionId, request: WorkbookPaperRequest) => Promise<import("../../types.ts").WorkbookPaperReply>;
    };
    deskProps: {
        submitCourse: (sessionId: StudentSessionId, selection: KnowledgeGeneration, requestId: string) => Promise<void>;
        notify: (message: string, success: boolean) => void;
        openExams: () => void;
        openReadingLibrary: () => void;
        openExamAttempt: (sessionId: StudentSessionId, attemptId: string) => void;
        cadenceActions: {
            command: (sessionId: StudentSessionId, command: CadenceCommand) => Promise<{
                checkIn?: import("../../types.ts").CadenceCheckIn;
                englishTouch?: import("../../types.ts").EnglishTouch;
                reading?: import("../../types.ts").ReadingEntry;
                removed?: boolean;
            }>;
            createPaper: (sessionId: StudentSessionId, request: CadencePaperRequest) => Promise<import("../../types.ts").ExamVersionReceipt>;
            createMathVariantPaper: (sessionId: StudentSessionId, request: MistakeExamRequest) => Promise<import("../../types.ts").ExamVersionReceipt>;
            openExamVersion: (sessionId: StudentSessionId, versionId: string) => void;
        };
        synthesizeSpeech: (sessionId: StudentSessionId, request: TtsRequest, signal: AbortSignal) => Promise<import("../../types.ts").TtsReply>;
        exportExplainerMp4: (sessionId: StudentSessionId, request: RenderExplainerMp4Request, signal: AbortSignal) => Promise<import("../../types.ts").RenderExplainerMp4Reply>;
        rewardCommand: (sessionId: StudentSessionId, command: RewardCommand) => Promise<import("../../types.ts").RewardResult>;
        profileActions: {
            openSession: (id: string) => Promise<void>;
            recoverAssessment(sessionId: StudentSessionId, prompt: string): Promise<void>;
            update: (sessionId: StudentSessionId, command: ProfileCommand) => Promise<{
                revision: number;
                fields: {
                    name: string;
                    grade: string;
                    progress: string;
                    goal: string;
                };
                notes: {
                    id: string;
                    text: string;
                    at: number;
                }[];
                lastCourseId: string | null;
                courseProgress?: Record<string, "done" | "active"> | undefined;
                currentLessons?: Record<string, string> | undefined;
                completedLessons?: Record<string, number> | undefined;
                courseOpenedAt?: Record<string, number> | undefined;
                courseSyncedAt?: Record<string, number> | undefined;
            }>;
        };
        openDesk: () => void;
        startTutoring: (sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>;
        practice: PracticeActions;
        openLesson: (sessionId: StudentSessionId, lessonId: string) => Promise<import("../../openmaic/playback.ts").OpenmaicPlaybackResult>;
        openKnowledge: () => void;
        openKnowledgeLesson: (sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string) => void;
        vocabulary: VocabularyActions;
        chineseWordbook: ChineseWordbookActions;
        mathNotebook: MathNotebookActions;
        draftTutoring: (sessionId: StudentSessionId, prompt: string) => void;
        readResult: (sessionId: StudentSessionId, id: string) => Promise<StudentJsonValue>;
        prepareLesson: (sessionId: StudentSessionId, id: string, retry?: boolean) => Promise<void>;
    };
    openKnowledgeLesson: (sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string) => void;
};
export type StudyActions = ReturnType<typeof createStudyActions>;
//# sourceMappingURL=actions.d.ts.map