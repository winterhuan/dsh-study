import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from '../student/client/locales.ts';
import type { PracticePackHandlers } from './PracticePackCard.tsx';
import type { ExplainerHandlers } from './ExplainerCard.tsx';
type Props = Pick<ToolCallViewProps, 'toolName' | 'callId' | 'block'> & PropsLocale<typeof NS> & PracticePackHandlers & ExplainerHandlers;
/** Render the persisted teaching result in either the transcript or the Student reply. */
export declare function TeachingAid(props: Props): import("react").JSX.Element | null;
/** Keep a single interactive instance beneath Student replies; other presets retain their toolviews. */
export declare function TeachingAidToolView(props: ToolCallViewProps & PropsLocale<typeof NS>): import("react").JSX.Element;
export {};
//# sourceMappingURL=TeachingAid.d.ts.map