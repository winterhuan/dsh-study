import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentSessionId } from '../types.ts';
import type { LearningActions } from './learning-actions.ts';
import type { Translate } from './locales.ts';
type Runtime = Pick<PropsRuntime<'student.desk'>, 'useResource'>;
type Props = Runtime & {
    sessionId: StudentSessionId;
    id: string;
    questionId?: string | undefined;
    attemptId?: string | undefined;
    summary?: boolean | undefined;
    material?: boolean | undefined;
    api: LearningActions;
    t: Translate;
};
export declare function LearningCard(props: Props): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=learning-card.d.ts.map