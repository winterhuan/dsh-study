/**
 * Keyed toolview for `openmaic_widget`: renders a complete OpenMAIC widget
 * document inside `<iframe sandbox="allow-scripts">` with an expand modal.
 * @module @openmaic/dsh-openmaic/client/WidgetCard
 */
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from '../student/client/locales.ts';
/**
 * Keyed toolview for the `openmaic_widget` tool.
 * @param props - Tool call identity, block state, and locale translator.
 * @returns The sandboxed widget card or a single-line status/error header.
 */
export declare function WidgetCard({ callId, block, t }: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS>): import("react").JSX.Element;
//# sourceMappingURL=WidgetCard.d.ts.map