import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Live streaming code preview docked under the composer: while the model is
 * still generating an `openmaic_widget` call, the accumulated `html` argument
 * stream is decoded and shown as monospace code in a card. Once the call
 * settles, this unmounts and the transcript's WidgetCard renders the document.
 *
 * @module @openmaic/dsh-openmaic/client/StreamingWidgetPreview
 */
import { useEffect, useRef } from 'react';
import { extractStreamingWidget, OPENMAIC_WIDGET_TOOL_NAME } from "../widget-meta.js";
const wrapStyle = { margin: '6px auto 2px', maxWidth: 760, width: '100%' };
const labelStyle = {
    fontSize: 12,
    color: 'var(--dsw-alias-label-secondary)',
    margin: '0 0 4px',
};
const codeStyle = {
    margin: 0,
    padding: '8px 10px',
    maxHeight: 200,
    overflow: 'auto',
    borderRadius: 8,
    border: '1px solid var(--dsw-alias-border-l2, rgba(0 0 0 / 10%))',
    background: 'var(--dsw-alias-bg-layer-1, transparent)',
    color: 'var(--dsw-alias-label-primary, inherit)',
    font: '11px/1.5 ui-monospace, SFMono-Regular, Menlo, monospace',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
};
/**
 * Dock entry: mounts exactly while the streaming partial carries an
 * `openmaic_widget` tool-call block, and shows the widget HTML as it streams.
 */
export function StreamingWidgetPreview({ useConversation, t }) {
    const blocks = useConversation(value => value.views.get('chat')?.legacy.partial?.blocks);
    if (blocks === undefined)
        return null;
    let argsRaw;
    for (const block of blocks) {
        if (block.kind === 'tool-call' && block.name === OPENMAIC_WIDGET_TOOL_NAME)
            argsRaw = block.argsRaw;
    }
    if (argsRaw === undefined)
        return null;
    const html = extractStreamingWidget(argsRaw);
    if (html === undefined || html.trim() === '')
        return null;
    return _jsx(Preview, { html: html, t: t });
}
function Preview({ html, t }) {
    const preRef = useRef(null);
    useEffect(() => {
        const el = preRef.current;
        if (el !== null)
            el.scrollTop = el.scrollHeight;
    }, [html]);
    return (_jsxs("div", { style: wrapStyle, children: [_jsx("div", { style: labelStyle, children: t('openmaicGeneratingWidget') }), _jsx("pre", { ref: preRef, style: codeStyle, children: html })] }));
}
//# sourceMappingURL=StreamingWidgetPreview.js.map