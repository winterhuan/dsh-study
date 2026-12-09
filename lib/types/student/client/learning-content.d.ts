import { type RecentActions } from './recent-learning.tsx';
import type { TutoringSelection } from '../tutoring/schema.ts';
import type { PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentJsonValue, StudentSessionId } from '../types.ts';
import type { OpenmaicPlaybackResult } from '../openmaic/playback.ts';
import type { Translate } from './locales.ts';
type Playback = {
    recentActions?: RecentActions;
    startTutoring?: (sessionId: StudentSessionId, selection: TutoringSelection, requestId: string) => Promise<void>;
    openLesson: (sessionId: StudentSessionId, id: string) => Promise<OpenmaicPlaybackResult>;
    prepareLesson: (sessionId: StudentSessionId, id: string, retry?: boolean) => Promise<void>;
    readResult?: (sessionId: StudentSessionId, id: string) => Promise<StudentJsonValue>;
    openKnowledge: () => void;
    draftTutoring: (sessionId: StudentSessionId, prompt: string) => void;
};
/** Display saved interactive courses through the existing authorized resource stream. */
export declare function LearningSidebar({ sessionId, visible, running, pending, useResource, ...props }: {
    t: Translate;
} & Playback & PropsRuntime<'student.desk'>): import("react/jsx-runtime").JSX.Element;
/** Browse textbooks, subject notebooks and textbook management in the knowledge library. */
export declare function KnowledgeHome({ t, useSessions, useResource, renderSlot }: {
    t: Translate;
} & PropsRuntime<'main'> & PropsRenderSlots<'student.knowledge.textbooks' | 'student.knowledge.mistakes'>): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=learning-content.d.ts.map