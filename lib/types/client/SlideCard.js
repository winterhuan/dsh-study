import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Keyed toolview for `openmaic_slide`: renders one OpenMAIC slide with
 * `@openmaic/renderer`'s SlideCanvas and an expandable modal view.
 * @module @openmaic/dsh-openmaic/client/SlideCard
 */
import { Component, Suspense, lazy, useState } from 'react';
import { Button, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client';
import css from './teaching-card.module.css';
import { slideMetaFrom } from "../slide-meta.js";
import { cardHeaderStyle, resolveToolCard } from "./card-frame.js";
const LazySlideCanvas = lazy(() => import("./SafeSlideCanvas.js"));
class SlideChunkBoundary extends Component {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
const canvasWrapStyle = {
    width: '100%',
    height: 480,
    overflow: 'hidden',
    borderRadius: 'var(--study-radius-lg, 14px)',
    border: '1px solid var(--study-border, var(--dsw-alias-border-l2, rgba(0 0 0 / 10%)))',
    background: 'var(--study-paper-bg, var(--dsw-alias-bg-layer-1, transparent))',
};
function Frame({ slide, title, t }) {
    const [expanded, setExpanded] = useState(false);
    const renderCanvas = () => (_jsx(SlideChunkBoundary, { fallback: _jsx("div", { style: cardHeaderStyle, children: t('openmaicSlideFailed') }), children: _jsx(Suspense, { fallback: _jsx("div", { style: cardHeaderStyle, children: t('openmaicRenderingSlide') }), children: _jsx(LazySlideCanvas, { slide: slide }) }) }));
    return (_jsxs("div", { className: "study-surface", children: [_jsxs("div", { style: cardHeaderStyle, children: [_jsx("span", { style: { fontWeight: 500 }, children: title }), _jsx("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis' }, children: t('openmaicSlideLabel') }), _jsx(Button, { type: "button", size: "sm", variant: "outline", style: { marginLeft: 'auto' }, onClick: () => setExpanded(true), children: t('openmaicExpand') })] }), _jsx("div", { style: canvasWrapStyle, children: renderCanvas() }), _jsx(Modal, { open: expanded, onClose: () => setExpanded(false), title: title, closeLabel: t('openmaicClose'), className: css.modal, children: _jsx("div", { className: `${css.content} study-surface`, children: renderCanvas() }) })] }));
}
/**
 * Keyed toolview for the `openmaic_slide` tool.
 * @param props - Tool block state and locale translator.
 * @returns The slide canvas card or a single-line status/error header.
 */
export function SlideCard({ block, t }) {
    const resolved = resolveToolCard(block, slideMetaFrom, {
        loading: t('openmaicRenderingSlide'),
        failed: t('openmaicSlideFailed'),
        brand: t('openmaicBrand'),
    });
    return resolved.ok ? _jsx(Frame, { slide: resolved.meta.slide, title: resolved.meta.title, t: t }) : _jsx("div", { style: cardHeaderStyle, children: resolved.text });
}
//# sourceMappingURL=SlideCard.js.map