import type { ProfileActions } from './learning-profile.tsx';
import type { KnowledgeGeneration } from '../knowledge/schema.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
/** Interactive courses generated from the knowledge library, with no daily-plan state. */
import { z } from 'zod';
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { LearningContent } from '../openmaic.ts';
import type { LearningProfileView } from '../profile/schema.ts';
import type { StudentJsonValue, StudentSessionId } from '../types.ts';
import type { OpenmaicPlaybackResult } from '../openmaic/playback.ts';
import type { Translate } from './locales.ts';
import type { StudyActions } from './knowledge/study-tools.tsx';
import type { VocabularyActions } from './vocabulary-actions.ts';
import type { ChineseWordbookActions } from './chinese-wordbook-actions.ts';
import type { MathNotebookActions } from './math-notebook-actions.ts';
import type { PracticeActions } from './practice-runner.tsx';
/** Classroom playback and sidebar tutoring actions wired by the host slot. */
export type Playback = {
    profileActions: ProfileActions;
    submitCourse: (sessionId: StudentSessionId, selection: KnowledgeGeneration, requestId: string) => Promise<void>;
    notify: (message: string, success: boolean) => void;
    startTutoring?: (sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>;
    practice?: PracticeActions;
    openLesson: (sessionId: StudentSessionId, id: string) => Promise<OpenmaicPlaybackResult>;
    prepareLesson: (sessionId: StudentSessionId, id: string, retry?: boolean) => Promise<void>;
    readResult?: (sessionId: StudentSessionId, id: string) => Promise<StudentJsonValue>;
    openKnowledge: () => void;
    openKnowledgeLesson?: (sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string) => void;
    vocabulary?: VocabularyActions;
    chineseWordbook?: ChineseWordbookActions;
    mathNotebook?: MathNotebookActions;
    draftTutoring: (sessionId: StudentSessionId, prompt: string) => void;
};
/** Localized copy keys for OpenMAIC course generation statuses. */
export declare const COURSE_STATUS_KEYS: {
    readonly planned: "courseDraft";
    readonly unknown: "openmaicUnknown";
    readonly generating: "openmaicGenerating";
    readonly ready: "openmaicReady";
    readonly failed: "openmaicFailed";
};
/** Validation schema for official classroom quiz answer snapshots returned by the host. */
export declare const classroomAnswersSchema: z.ZodObject<{
    cached: z.ZodOptional<z.ZodBoolean>;
    answers: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        question: z.ZodString;
        answer: z.ZodUnion<readonly [z.ZodString, z.ZodArray<z.ZodString>]>;
        grade: z.ZodNullable<z.ZodNumber>;
        feedback: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
/** Parsed classroom quiz answer entries shared by the workbench and course catalog views. */
export type ClassroomAnswers = z.infer<typeof classroomAnswersSchema>['answers'];
/** Open a ready course in the classroom viewer or trigger generation/retry; returns true when opened. */
export declare function openOrPrepareCourse(course: {
    id: string;
    status: string;
    retryable?: boolean | undefined;
}, actions: Pick<Playback, 'openLesson' | 'prepareLesson' | 'notify'>, sessionId: StudentSessionId, t: Translate): Promise<boolean>;
/** Interactive course catalog list with subject filtering, playback launch and answer inspection. */
export declare function LearningContentView({ sessionId, profile, onProgress, onOpened, data, available, working, t, openLesson, prepareLesson, readResult, draftTutoring, notify, showEvidence }: Playback & {
    sessionId: StudentSessionId;
    data: LearningContent | undefined;
    available: boolean;
    working: boolean;
    t: Translate;
    profile?: LearningProfileView['profile'] | undefined;
    onOpened?: () => void;
    onProgress?: (id: string, state: 'done' | 'clear') => Promise<void>;
    showEvidence?: (courseId: string) => void;
}): import("react").JSX.Element;
/** Browse textbooks, subject notebooks, extracurricular reading and textbook management in the knowledge library. */
export declare function KnowledgeHome({ t, useSessions, useResource, renderSlot, study }: {
    t: Translate;
    study?: StudyActions;
} & PropsRuntime<'main'> & PropsRenderSlots<'student.knowledge.textbooks' | 'student.knowledge.mistakes' | 'student.knowledge.reading'>): import("react").JSX.Element;
export { LearningSidebar } from './workbench.tsx';
//# sourceMappingURL=learning-content.d.ts.map