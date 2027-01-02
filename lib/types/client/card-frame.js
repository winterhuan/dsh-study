/** Shared card header/iframe styles, tool-block narrowing, error-line extraction, and postMessage height sizing. */
import { useEffect, useState } from 'react';
import { HEIGHT_EVENT_TYPE } from "./shell.js";
/** Shared compact metadata header style for embedded OpenMAIC teaching cards. */
export const cardHeaderStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 'var(--study-text-xs, 12px)',
    color: 'var(--study-ink-secondary, var(--dsw-alias-label-secondary))',
    margin: '2px 0 6px',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
};
/** Shared sandboxed iframe layout style for embedded OpenMAIC teaching cards. */
export const cardFrameStyle = {
    display: 'block',
    width: '100%',
    border: 0,
    background: 'transparent',
    colorScheme: 'normal',
};
/** First non-empty text line of durable tool result content, used for failed/unavailable rows. */
export function firstResultLine(content, fallback) {
    for (const block of content) {
        if (block.type === 'text' && typeof block.text === 'string' && block.text.length > 0) {
            const newline = block.text.indexOf('\n');
            return newline === -1 ? block.text : block.text.slice(0, newline);
        }
    }
    return fallback;
}
/** Narrow a tool-call block into either validated persisted meta or a single-line status/error message. */
export function resolveToolCard(block, parseMeta, messages) {
    if (!('kind' in block))
        return { ok: false, text: messages.loading };
    if (block.isError) {
        const detail = messages.rawFallback ? messages.failed : firstResultLine(block.content, messages.failed);
        return { ok: false, text: messages.brand ? `${messages.brand} · ${detail}` : detail };
    }
    const meta = parseMeta(block.meta);
    if (meta === undefined) {
        return { ok: false, text: messages.rawFallback ? messages.failed : firstResultLine(block.content, messages.failed) };
    }
    return { ok: true, meta };
}
/** Subscribe to sandboxed frame scroll-height postMessages bounded between `minHeight` and `maxHeight`. */
export function useFrameHeight(token, minHeight, maxHeight) {
    const [height, setHeight] = useState(minHeight);
    useEffect(() => {
        const onMessage = (event) => {
            const data = event.data;
            if (typeof data !== 'object' || data === null)
                return;
            const report = data;
            if (report.type !== HEIGHT_EVENT_TYPE || report.token !== token)
                return;
            if (typeof report.height !== 'number' || !Number.isFinite(report.height))
                return;
            setHeight(Math.max(minHeight, Math.min(Math.ceil(report.height), maxHeight)));
        };
        addEventListener('message', onMessage);
        return () => removeEventListener('message', onMessage);
    }, [token, minHeight, maxHeight]);
    return height;
}
//# sourceMappingURL=card-frame.js.map