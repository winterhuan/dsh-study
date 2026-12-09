import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { StudentSessionId } from '../types.ts';
import type { TutoringSelection } from '../tutoring/schema.ts';
import type { Translate } from './locales.ts';
/** Select verified material for an OpenMAIC tutoring turn in the current conversation. */
export declare function LearningPanel({ sessionId, visible, useResource, startTutoring, openKnowledge, t }: Pick<PropsRuntime<'student.desk'>, 'sessionId' | 'visible' | 'useResource'> & {
    startTutoring(sessionId: StudentSessionId, selection: TutoringSelection, requestId: string): Promise<void>;
    openKnowledge(): void;
    t: Translate;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=learning-panel.d.ts.map