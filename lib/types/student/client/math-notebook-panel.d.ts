import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentSessionId, TutoringSelection } from '../types.ts';
import type { LearningStatus } from '../profile/schema.ts';
import type { MathNotebookActions } from './math-notebook-actions.ts';
import type { Translate } from './locales.ts';
type Props = Pick<PropsRuntime<'student.desk'>, 'useResource' | 'sessionId' | 'visible'> & {
    states?: Record<string, LearningStatus> | undefined;
    active: boolean;
    actions: MathNotebookActions;
    startTutoring?(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>;
    openKnowledgeLesson?(sessionId: StudentSessionId, bookId: string, lessonId: string): void;
    notify(message: string, success: boolean): void;
    t: Translate;
};
/** List, extract, edit and review captured math formulas, unit conversions, methods and pitfalls. */
export declare function MathNotebookPanel({ useResource, sessionId, visible, active, actions, startTutoring, openKnowledgeLesson, notify, t, states }: Props): import("react").JSX.Element;
export {};
//# sourceMappingURL=math-notebook-panel.d.ts.map