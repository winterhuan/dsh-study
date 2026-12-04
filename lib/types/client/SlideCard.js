import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The `openmaic_slide` toolview: renders one OpenMAIC slide with
 * `@openmaic/renderer`'s SlideCanvas (charts, formulas, code, images, shapes,
 * tables, and video all supported). The slide JSON comes from the persisted
 * meta; the canvas auto-fits a fixed-height container, and an expand button
 * opens a large overlay.
 *
 * @module @openmaic/dsh-openmaic/client/SlideCard
 */
import { useState } from 'react';
import { SlideCanvas } from '@openmaic/renderer';
import { slideMetaFrom } from "../slide-meta.js";
const SLIDE_HEIGHT = 480;
const headerStyle = {
    display: 'flex',
    alignItems: 'baseline',
    gap: 8,
    fontSize: 12,
    opacity: 0.65,
    margin: '2px 0 6px',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
};
const canvasWrapStyle = {
    width: '100%',
    height: SLIDE_HEIGHT,
    overflow: 'hidden',
    borderRadius: 8,
    border: '1px solid var(--dsw-alias-border-l2, rgba(0 0 0 / 10%))',
    background: 'var(--dsw-alias-bg-layer-1, transparent)',
};
const expandBtnStyle = {
    appearance: 'none',
    marginLeft: 'auto',
    border: '1px solid var(--dsw-alias-border-l2, rgba(0 0 0 / 15%))',
    borderRadius: 6,
    padding: '1px 8px',
    background: 'transparent',
    color: 'inherit',
    fontSize: 12,
    cursor: 'pointer',
};
const overlayStyle = {
    position: 'fixed',
    inset: 0,
    zIndex: 1000,
    display: 'flex',
    flexDirection: 'column',
    background: 'var(--dsw-alias-bg-layer-1, rgba(13 13 13 / 96%))',
    color: 'var(--dsw-alias-label-primary, inherit)',
    padding: 12,
};
const overlayBarStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 14,
    marginBottom: 8,
};
const overlayCanvasStyle = {
    flex: 1,
    width: '100%',
    minHeight: 0,
    overflow: 'hidden',
};
const closeBtnStyle = {
    appearance: 'none',
    marginLeft: 'auto',
    border: '1px solid var(--dsw-alias-border-l2, rgba(255 255 255 / 15%))',
    borderRadius: 6,
    padding: '2px 10px',
    background: 'transparent',
    color: 'inherit',
    fontSize: 13,
    cursor: 'pointer',
};
/** First text line of the durable result content, for the error row. */
function firstResultLine(content, fallback) {
    for (const block of content) {
        if (block.type === 'text' && typeof block.text === 'string' && block.text.length > 0) {
            const newline = block.text.indexOf('\n');
            return newline === -1 ? block.text : block.text.slice(0, newline);
        }
    }
    return fallback;
}
function Frame({ slide, title, t }) {
    const [expanded, setExpanded] = useState(false);
    return (_jsxs("div", { children: [_jsxs("div", { style: headerStyle, children: [_jsx("span", { style: { fontWeight: 500 }, children: title }), _jsx("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis' }, children: t('openmaicSlideLabel') }), _jsx("button", { type: "button", style: expandBtnStyle, onClick: () => setExpanded(true), children: t('openmaicExpand') })] }), _jsx("div", { style: canvasWrapStyle, children: _jsx(SlideCanvas, { slide: slide }) }), expanded ? (_jsxs("div", { style: overlayStyle, children: [_jsxs("div", { style: overlayBarStyle, children: [_jsx("span", { style: { fontWeight: 500 }, children: title }), _jsx("span", { style: { opacity: 0.6 }, children: t('openmaicSlideLabel') }), _jsx("button", { type: "button", style: closeBtnStyle, onClick: () => setExpanded(false), children: t('openmaicClose') })] }), _jsx("div", { style: overlayCanvasStyle, children: _jsx(SlideCanvas, { slide: slide }) })] })) : null] }));
}
/**
 * Keyed toolview for the `openmaic_slide` tool. Running calls and malformed
 * or failed results stay quiet single lines; only a well-formed persisted meta
 * mounts the canvas.
 */
export function SlideCard({ block, t }) {
    if (!('kind' in block)) {
        return _jsx("div", { style: headerStyle, children: t('openmaicRenderingSlide') });
    }
    if (block.isError) {
        return _jsxs("div", { style: headerStyle, children: [t('openmaicBrand'), " \u00B7 ", firstResultLine(block.content, t('openmaicSlideFailed'))] });
    }
    const meta = slideMetaFrom(block.meta);
    if (meta === undefined) {
        return _jsx("div", { style: headerStyle, children: firstResultLine(block.content, t('openmaicSlideFailed')) });
    }
    return _jsx(Frame, { slide: meta.slide, title: meta.title, t: t });
}
//# sourceMappingURL=SlideCard.js.map