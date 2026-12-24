import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client';
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots';
import { type ExplainerMeta } from '../explainer-meta.ts';
import type { NS, Translate } from '../student/client/locales.ts';
import type { TtsReply, TtsRequest } from '../student/tts/config.ts';
import type { RenderExplainerMp4Reply, RenderExplainerMp4Request } from '../student/video/schema.ts';
/** Optional host-backed speech and local MP4 export callbacks wired in Student sessions. */
export interface ExplainerHandlers {
    synthesizeSpeech?: ((request: TtsRequest, signal: AbortSignal) => Promise<TtsReply>) | undefined;
    exportMp4?: ((request: RenderExplainerMp4Request, signal: AbortSignal) => Promise<RenderExplainerMp4Reply>) | undefined;
}
/**
 * Reusable animated explainer player accepting a validated ExplainerMeta.
 * @param props - Explainer metadata, tool call identity, translator, and optional speech/export callbacks.
 * @returns The interactive explainer player card.
 */
export declare function ExplainerPlayer({ meta, callId, t, synthesizeSpeech, exportMp4, hideExpand }: {
    meta: ExplainerMeta;
    callId: string;
    t: Translate;
    hideExpand?: boolean | undefined;
} & ExplainerHandlers): import("react").JSX.Element;
/**
 * Keyed toolview for `study_explainer`.
 * @param props - Tool call identity, block state, translator, and optional speech/export callbacks.
 * @returns The explainer player or a single-line status/error header.
 */
export declare function ExplainerCard({ callId, block, t, synthesizeSpeech, exportMp4 }: Pick<ToolCallViewProps, 'callId' | 'block'> & PropsLocale<typeof NS> & ExplainerHandlers): import("react").JSX.Element;
//# sourceMappingURL=ExplainerCard.d.ts.map