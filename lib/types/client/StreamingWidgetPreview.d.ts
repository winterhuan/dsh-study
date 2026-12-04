/**
 * Live streaming code preview docked under the composer: while the model is
 * still generating an `openmaic_widget` call, the accumulated `html` argument
 * stream is decoded and shown as monospace code in a card. Once the call
 * settles, this unmounts and the transcript's WidgetCard renders the document.
 *
 * @module @openmaic/dsh-openmaic/client/StreamingWidgetPreview
 */
import type { PropsRuntime, PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import type { NS } from '../student/client/locales.ts';
type StreamingWidgetPreviewProps = PropsRuntime<'conversation.input.dock'> & PropsLocale<typeof NS>;
/**
 * Dock entry: mounts exactly while the streaming partial carries an
 * `openmaic_widget` tool-call block, and shows the widget HTML as it streams.
 */
export declare function StreamingWidgetPreview({ useConversation, t }: StreamingWidgetPreviewProps): import("react/jsx-runtime").JSX.Element | null;
export {};
//# sourceMappingURL=StreamingWidgetPreview.d.ts.map