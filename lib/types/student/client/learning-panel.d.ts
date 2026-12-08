import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import type { LearningActions } from './learning-actions.ts';
import type { Translate } from './locales.ts';
export declare function LearningPanel({ sessionId, visible, useResource, api, t }: Pick<PropsRuntime<'student.desk'>, 'sessionId' | 'visible' | 'useResource'> & {
    api: LearningActions;
    t: Translate;
}): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=learning-panel.d.ts.map