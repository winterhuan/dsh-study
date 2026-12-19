import type { ProfileActions } from './learning-profile.tsx';
import type { KnowledgeGeneration } from '../knowledge/schema.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { LearningContent } from '../openmaic.ts';
import type { StudentJsonValue, StudentSessionId } from '../types.ts';
import type { OpenmaicPlaybackResult } from '../openmaic/playback.ts';
import type { Translate } from './locales.ts';
import type { VocabularyActions } from './vocabulary-actions.ts';
import type { ChineseWordbookActions } from './chinese-wordbook-actions.ts';
import type { MathNotebookActions } from './math-notebook-actions.ts';
import type { PracticeActions } from './practice-runner.tsx';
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
export declare function LearningContentView({ sessionId, data, available, working, t, openLesson, prepareLesson, readResult, draftTutoring, notify, showEvidence }: Playback & {
    sessionId: StudentSessionId;
    data: LearningContent | undefined;
    available: boolean;
    working: boolean;
    t: Translate;
    showEvidence?: (courseId: string) => void;
}): import("react").JSX.Element;
/** Browse textbooks, subject notebooks, extracurricular reading and textbook management in the knowledge library. */
export declare function KnowledgeHome({ t, useSessions, useResource, renderSlot }: {
    t: Translate;
} & PropsRuntime<'main'> & PropsRenderSlots<'student.knowledge.textbooks' | 'student.knowledge.mistakes' | 'student.knowledge.reading'>): import("react").JSX.Element;
export { LearningSidebar } from './workbench.tsx';
//# sourceMappingURL=learning-content.d.ts.map