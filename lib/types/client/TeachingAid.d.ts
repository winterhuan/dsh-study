import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from '../student/client/locales.ts';
type Props = Pick<ToolCallViewProps, 'toolName' | 'callId' | 'block'> & PropsLocale<typeof NS>;
/** Render the persisted teaching result in either the transcript or the Student reply. */
export declare function TeachingAid(props: Props): import("react/jsx-runtime").JSX.Element | null;
/** Keep a single interactive instance beneath Student replies; other presets retain their toolviews. */
export declare function TeachingAidToolView(props: ToolCallViewProps & PropsLocale<typeof NS>): import("react/jsx-runtime").JSX.Element;
export {};
//# sourceMappingURL=TeachingAid.d.ts.map