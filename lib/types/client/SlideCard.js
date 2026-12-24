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
import { Component, Suspense, lazy, useState } from 'react';
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './teaching-card.module.css';
import { slideMetaFrom } from "../slide-meta.js";
import { cardHeaderStyle, firstResultLine } from "./card-frame.js";
const LazySlideCanvas = lazy(() => import("./SafeSlideCanvas.js"));
class SlideChunkBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
const SLIDE_HEIGHT = 480;
const canvasWrapStyle = {
    width: '100%',
    height: SLIDE_HEIGHT,
    overflow: 'hidden',
    borderRadius: 8,
    border: '1px solid var(--dsw-alias-border-l2, rgba(0 0 0 / 10%))',
    background: 'var(--dsw-alias-bg-layer-1, transparent)',
};
function Frame({ slide, title, t }) {
    const [expanded, setExpanded] = useState(false);
    return (_jsxs("div", { children: [_jsxs("div", { style: cardHeaderStyle, children: [_jsx("span", { style: { fontWeight: 500 }, children: title }), _jsx("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis' }, children: t('openmaicSlideLabel') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", style: { marginLeft: 'auto' }, onClick: () => setExpanded(true), children: t('openmaicExpand') })] }), _jsx("div", { style: canvasWrapStyle, children: _jsx(SlideChunkBoundary, { fallback: _jsx("div", { style: cardHeaderStyle, children: t('openmaicSlideFailed') }), children: _jsx(Suspense, { fallback: _jsx("div", { style: cardHeaderStyle, children: t('openmaicRenderingSlide') }), children: _jsx(LazySlideCanvas, { slide: slide }) }) }) }), _jsx(Modal, { open: expanded, onClose: () => setExpanded(false), title: title, closeLabel: t('openmaicClose'), className: css.modal, children: _jsx("div", { className: css.content, children: _jsx(SlideChunkBoundary, { fallback: _jsx("div", { style: cardHeaderStyle, children: t('openmaicSlideFailed') }), children: _jsx(Suspense, { fallback: _jsx("div", { style: cardHeaderStyle, children: t('openmaicRenderingSlide') }), children: _jsx(LazySlideCanvas, { slide: slide }) }) }) }) })] }));
}
/**
 * Keyed toolview for the `openmaic_slide` tool. Running calls and malformed
 * or failed results stay quiet single lines; only a well-formed persisted meta
 * mounts the canvas.
 */
export function SlideCard({ block, t }) {
    if (!('kind' in block)) {
        return _jsx("div", { style: cardHeaderStyle, children: t('openmaicRenderingSlide') });
    }
    if (block.isError) {
        return _jsxs("div", { style: cardHeaderStyle, children: [t('openmaicBrand'), " \u00B7 ", firstResultLine(block.content, t('openmaicSlideFailed'))] });
    }
    const meta = slideMetaFrom(block.meta);
    if (meta === undefined) {
        return _jsx("div", { style: cardHeaderStyle, children: firstResultLine(block.content, t('openmaicSlideFailed')) });
    }
    return _jsx(Frame, { slide: meta.slide, title: meta.title, t: t });
}
//# sourceMappingURL=SlideCard.js.map