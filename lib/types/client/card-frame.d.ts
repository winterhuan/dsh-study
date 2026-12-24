/** Shared card header/iframe styles, error-line extraction, and postMessage height sizing for teaching cards. */
import { type CSSProperties } from 'react';
/** Shared compact metadata header style for embedded OpenMAIC teaching cards. */
export declare const cardHeaderStyle: CSSProperties;
/** Shared sandboxed iframe layout style for embedded OpenMAIC teaching cards. */
export declare const cardFrameStyle: CSSProperties;
/** First non-empty text line of durable tool result content, used for failed/unavailable rows. */
export declare function firstResultLine(content: readonly {
    type: string;
    text?: string;
}[], fallback: string): string;
/** Subscribe to sandboxed frame scroll-height postMessages bounded between `minHeight` and `maxHeight`. */
export declare function useFrameHeight(token: string, minHeight: number, maxHeight: number): number;
//# sourceMappingURL=card-frame.d.ts.map