import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentSessionId } from '../types.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
import type { KnowledgeGeneration } from '../knowledge/schema.ts';
import type { Translate } from './locales.ts';
export declare function LearningPanel({ sessionId, workspace, visible, useResource, startTutoring, submitCourse, openKnowledge, openCourse, openKnowledgeLesson, done, notify, working, t }: Pick<PropsRuntime<'student.desk'>, 'sessionId' | 'workspace' | 'visible' | 'useResource'> & {
    startTutoring(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>;
    submitCourse(sessionId: StudentSessionId, selection: KnowledgeGeneration, requestId: string): Promise<void>;
    openKnowledge(): void;
    openCourse(id: string): void;
    openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string, audioId?: string): void;
    done(): void;
    notify(message: string, success: boolean): void;
    working: boolean;
    t: Translate;
}): import("react").JSX.Element;
//# sourceMappingURL=learning-panel.d.ts.map