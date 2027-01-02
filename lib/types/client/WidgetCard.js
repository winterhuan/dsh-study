import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Keyed toolview for `openmaic_widget`: renders a complete OpenMAIC widget
 * document inside `<iframe sandbox="allow-scripts">` with an expand modal.
 * @module @openmaic/dsh-openmaic/client/WidgetCard
 */
import { useMemo, useState } from 'react';
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './teaching-card.module.css';
import { widgetMetaFrom } from "../widget-meta.js";
import { cardFrameStyle, cardHeaderStyle, resolveToolCard, useFrameHeight } from "./card-frame.js";
import { buildWidgetDoc } from "./shell.js";
const MIN_HEIGHT = 280;
const HEIGHT_CAP = 1600;
function WidgetFrame({ meta, callId, reportToken = callId, height }) {
    const doc = useMemo(() => buildWidgetDoc(meta.html, callId, reportToken), [meta.html, callId, reportToken]);
    return (_jsx("iframe", { "data-openmaic-call": callId, sandbox: "allow-scripts", referrerPolicy: "no-referrer", title: meta.title, srcDoc: doc, style: { ...cardFrameStyle, ...(height !== undefined ? { height } : {}) } }));
}
function Frame({ meta, callId, t }) {
    const height = useFrameHeight(callId, MIN_HEIGHT, HEIGHT_CAP);
    const [expanded, setExpanded] = useState(false);
    return (_jsxs("div", { className: "study-surface", children: [_jsxs("div", { style: cardHeaderStyle, children: [_jsx("span", { style: { fontWeight: 500 }, children: meta.title }), _jsxs("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis' }, children: [t('openmaicBrand'), " \u00B7 ", meta.widgetType] }), _jsx(Button, { type: "button", size: "sm", variant: "outline", style: { marginLeft: 'auto' }, onClick: () => setExpanded(true), children: t('openmaicExpand') })] }), _jsx(WidgetFrame, { meta: meta, callId: callId, height: height }), _jsx(Modal, { open: expanded, onClose: () => setExpanded(false), title: meta.title, closeLabel: t('openmaicClose'), className: css.modal, children: _jsx("div", { className: `${css.content} study-surface`, children: _jsx(WidgetFrame, { meta: meta, callId: callId, reportToken: `${callId}:modal`, height: "100%" }) }) })] }));
}
/**
 * Keyed toolview for the `openmaic_widget` tool.
 * @param props - Tool call identity, block state, and locale translator.
 * @returns The sandboxed widget card or a single-line status/error header.
 */
export function WidgetCard({ callId, block, t }) {
    const resolved = resolveToolCard(block, widgetMetaFrom, {
        loading: t('openmaicGeneratingWidget'),
        failed: t('openmaicWidgetFailed'),
        brand: t('openmaicBrand'),
    });
    return resolved.ok ? _jsx(Frame, { meta: resolved.meta, callId: callId, t: t }) : _jsx("div", { style: cardHeaderStyle, children: resolved.text });
}
//# sourceMappingURL=WidgetCard.js.map