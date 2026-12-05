/**
 * The `openmaic_render` toolview: renders the persisted fragment from the
 * call's durable meta inside `<iframe sandbox="allow-scripts">` with the
 * frame's own CSP. Replay-stable by construction: everything drawn derives
 * from the logged call slice, never from a fragment file.
 *
 * Theme bridge and height sizing mirror dsh-visualize: the card resolves the
 * host `--dsw-alias-*` tokens at render time, and the frame posts its scroll
 * height back so the card sizes the iframe to its content.
 *
 * @module @openmaic/dsh-openmaic/client/OpenmaicCard
 */
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from '../student/client/locales.ts';
/**
 * Keyed toolview for the `openmaic_render` tool. Running calls and malformed
 * or failed results stay quiet single lines; only a well-formed persisted meta
 * mounts the frame.
 */
export declare function OpenmaicCard({ callId, block, t }: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS>): import("react/jsx-runtime").JSX.Element;
//# sourceMappingURL=OpenmaicCard.d.ts.map