import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots';
import { type Playback } from './learning-content.tsx';
import type { Translate } from './locales.ts';
type Props = {
    t: Translate;
} & Playback & PropsRuntime<'student.desk'>;
/** Session identity resets local navigation and drafts before another learner is rendered. */
export declare function LearningSidebar(props: Props): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=workbench.d.ts.map