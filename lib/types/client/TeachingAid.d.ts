import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from '../student/client/locales.ts';
import type { PracticePackHandlers } from './PracticePackCard.tsx';
import type { ExplainerHandlers } from './ExplainerCard.tsx';
import type { Lab3dHandlers } from './Lab3dCard.tsx';
type Props = Pick<ToolCallViewProps, 'toolName' | 'callId' | 'block'> & PropsLocale<typeof NS> & PracticePackHandlers & ExplainerHandlers & Lab3dHandlers;
/**
 * Render a persisted teaching result without eagerly loading interactive scene engines.
 * @param props - Result identity, locale and optional session-bound practice, speech and tutoring callbacks.
 * @returns The tool's teaching card, or nothing for unsupported tools.
 */
export declare function TeachingAid(props: Props): import("react").JSX.Element | null;
/** Keep a single interactive instance beneath Student replies; other presets retain their toolviews. */
export declare function TeachingAidToolView(props: ToolCallViewProps & PropsLocale<typeof NS>): import("react").JSX.Element;
export {};
//# sourceMappingURL=TeachingAid.d.ts.map