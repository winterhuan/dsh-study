/**
 * Keyed toolview for `openmaic_render`: renders the persisted inline fragment
 * inside `<iframe sandbox="allow-scripts">` with host theme bridging and auto-sizing.
 * @module @openmaic/dsh-openmaic/client/OpenmaicCard
 */
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from '../student/client/locales.ts';
/**
 * Keyed toolview for the `openmaic_render` tool.
 * @param props - Tool call identity, block state, and locale translator.
 * @returns The sandboxed teaching card or a single-line status/error header.
 */
export declare function OpenmaicCard({ callId, block, t }: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS>): import("react").JSX.Element;
//# sourceMappingURL=OpenmaicCard.d.ts.map