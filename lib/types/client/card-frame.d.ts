/** Shared card header/iframe styles, tool-block narrowing, error-line extraction, and postMessage height sizing. */
import { type CSSProperties } from 'react';
import type { ToolCallViewProps } from '@deepseek-ai/dsh-client-ui-tool/client';
/** Shared compact metadata header style for embedded OpenMAIC teaching cards. */
export declare const cardHeaderStyle: CSSProperties;
/** Shared sandboxed iframe layout style for embedded OpenMAIC teaching cards. */
export declare const cardFrameStyle: CSSProperties;
/** First non-empty text line of durable tool result content, used for failed/unavailable rows. */
export declare function firstResultLine(content: readonly {
    type: string;
    text?: string;
}[], fallback: string): string;
/** Narrow a tool-call block into either validated persisted meta or a single-line status/error message. */
export declare function resolveToolCard<T>(block: ToolCallViewProps['block'], parseMeta: (meta: unknown) => T | undefined, messages: {
    loading: string;
    failed: string;
    brand?: string;
    rawFallback?: boolean;
}): {
    ok: true;
    meta: T;
} | {
    ok: false;
    text: string;
};
/** Subscribe to sandboxed frame scroll-height postMessages bounded between `minHeight` and `maxHeight`. */
export declare function useFrameHeight(token: string, minHeight: number, maxHeight: number): number;
//# sourceMappingURL=card-frame.d.ts.map