import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Button } from '@deepseek-ai/dsh-client-ui-primitives/client';
import { mistakeAddress } from "./mistakes-resource.js";
import css from './mistakes.module.css';
/** Fetch a shared bounded preview only while the question is near the viewport. */
export function MistakePreview({ session, batch, q, useResource, active, t }) {
    const ref = useRef(null);
    const [near, setNear] = useState(false);
    const region = q.regions[0], page = batch.pages.find(p => p.id === region?.pageId);
    useEffect(() => {
        if (!active)
            return;
        if (typeof IntersectionObserver === 'undefined') {
            setNear(true);
            return;
        }
        const observer = new IntersectionObserver(entries => setNear(entries.some(entry => entry.isIntersecting)), { rootMargin: '200px' });
        if (ref.current)
            observer.observe(ref.current);
        return () => observer.disconnect();
    }, [active]);
    const image = useResource(active && near && page ? mistakeAddress(session, 0, { batchId: batch.id, pageId: page.id, preview: page.sha256 }) : '');
    if (q.examSource)
        return _jsxs("div", { className: css.preview, children: [_jsx("span", { className: css.notice, children: t('examQuestionSource') }), q.examSource.photos[0] && _jsx(ExamSourcePhoto, { session: session, attemptId: q.examSource.attemptId, photoId: q.examSource.photos[0], useResource: useResource, active: active, t: t })] });
    return _jsx("div", { ref: ref, className: css.preview, children: image.value?.image && page && region ? _jsx("svg", { role: "img", "aria-label": `${t('original')} · ${batch.title} · ${q.number || t('noNumber')}`, viewBox: `${region.x * page.width} ${region.y * page.height} ${region.width * page.width} ${region.height * page.height}`, children: _jsx("svg", { x: region.x * page.width, y: region.y * page.height, width: region.width * page.width, height: region.height * page.height, overflow: "hidden", style: { width: region.width * page.width, height: region.height * page.height }, children: _jsx("image", { x: -region.x * page.width, y: -region.y * page.height, href: `data:${image.value.image.mediaType};base64,${image.value.image.data}`, width: page.width, height: page.height }) }) }) : _jsx("span", { className: image.failure || !page ? css.notice : css.skeleton, children: image.failure || !page ? t('previewUnavailable') : '' }) });
}
/** Read each stored region in its original orientation without rewriting source bytes. */
export function MistakeSources({ session, batch, regions, examSource, onRegions, useResource, active, t }) {
    const [index, setIndex] = useState(0), [full, setFull] = useState(!!onRegions), [zoom, setZoom] = useState(1), [retry, setRetry] = useState(0);
    const selected = Math.min(index, Math.max(0, regions.length - 1)), region = regions[selected];
    const page = batch.pages.find(p => p.id === region?.pageId);
    const image = useResource(active && region ? mistakeAddress(session, retry, { batchId: batch.id, pageId: region.pageId }) : '');
    const anchor = useRef(undefined);
    const [drag, setDrag] = useState(undefined);
    if (!regions.length)
        return _jsxs("section", { className: css.sources, "aria-label": t('original'), children: [_jsx("p", { className: css.notice, children: t('examQuestionSource') }), examSource?.photos.map(photoId => _jsx(ExamSourcePhoto, { session: session, attemptId: examSource.attemptId, photoId: photoId, useResource: useResource, active: active, t: t }, photoId))] });
    function point(event) {
        const bounds = event.currentTarget.getBoundingClientRect();
        return { x: Math.max(0, Math.min(1, (event.clientX - bounds.left) / bounds.width)), y: Math.max(0, Math.min(1, (event.clientY - bounds.top) / bounds.height)) };
    }
    function select(n) {
        anchor.current = undefined;
        setIndex(n);
        setZoom(1);
        setDrag(undefined);
    }
    function replace(next) {
        onRegions?.(regions.map((r, n) => n === selected ? next : r));
    }
    function move(to) {
        const next = [...regions];
        next.splice(to, 0, ...next.splice(selected, 1));
        onRegions?.(next);
        select(to);
    }
    const current = drag ?? region;
    const whole = region?.width === 1 && region.height === 1;
    const showFull = full || whole;
    return _jsxs("section", { className: css.sources, "aria-label": t('original'), children: [_jsxs("div", { className: css.toolbar, children: [!whole && _jsx(Button, { variant: "outline", size: "sm", onClick: () => { setFull(!full); setZoom(1); }, children: t(full ? 'selectedRegion' : 'fullOriginal') }), _jsx(Button, { variant: "outline", size: "sm", onClick: () => setZoom(zoom === 1 ? 1.5 : 1), children: t(zoom === 1 ? 'zoom' : 'fit') })] }), _jsx("div", { className: css.sourceTabs, children: regions.map((source, n) => _jsxs(Button, { size: "sm", variant: selected === n ? 'primary' : 'outline', "aria-pressed": selected === n, onClick: () => select(n), children: [t('sourceRegion'), " ", n + 1, " \u00B7 ", t('photo'), " ", batch.pages.findIndex(p => p.id === source.pageId) + 1, source.width === 1 && source.height === 1 && ' · ' + t('entire')] }, `${source.pageId}:${n}`)) }), onRegions && region && _jsxs("div", { className: css.toolbar, children: [_jsxs("label", { children: [t('photo'), " ", _jsx("select", { value: region.pageId, onChange: e => {
                                    replace({ pageId: e.target.value, x: 0, y: 0, width: 1, height: 1 });
                                    select(selected);
                                    setFull(true);
                                }, children: batch.pages.map((p, n) => _jsx("option", { value: p.id, children: n + 1 }, p.id)) })] }), _jsx(Button, { size: "sm", variant: "outline", disabled: regions.length >= 20, onClick: () => {
                            onRegions([...regions, { pageId: region.pageId, x: 0, y: 0, width: 1, height: 1 }]);
                            select(regions.length);
                            setFull(true);
                        }, children: t('addRegion') }), _jsx(Button, { size: "sm", variant: "outline", disabled: !selected, onClick: () => move(selected - 1), children: t('earlier') }), _jsx(Button, { size: "sm", variant: "outline", disabled: selected === regions.length - 1, onClick: () => move(selected + 1), children: t('later') }), _jsx(Button, { size: "sm", variant: "outline", disabled: regions.length === 1, onClick: () => {
                            onRegions(regions.filter((_, n) => selected !== n));
                            select(Math.min(selected, regions.length - 2));
                        }, children: t('removeRegion') })] }), onRegions && showFull && _jsx("p", { className: css.notice, children: t('crop') }), image.value?.image && region ? _jsx("div", { className: css.imageViewport, children: _jsx("div", { className: css.image, style: { width: `${zoom * 100}%`, ...(onRegions && showFull ? { touchAction: 'none', cursor: 'crosshair' } : {}) }, onPointerDown: event => { if (onRegions && showFull) {
                        anchor.current = point(event);
                        event.currentTarget.setPointerCapture(event.pointerId);
                        event.preventDefault();
                    } }, onPointerMove: event => { if (anchor.current) {
                        const end = point(event), start = anchor.current;
                        setDrag({ pageId: region.pageId, x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), width: Math.abs(start.x - end.x), height: Math.abs(start.y - end.y) });
                    } }, onPointerUp: () => { if (drag && drag.width >= .01 && drag.height >= .01)
                        replace(drag); anchor.current = undefined; setDrag(undefined); }, onPointerCancel: () => { anchor.current = undefined; setDrag(undefined); }, children: showFull || !page ? _jsxs(_Fragment, { children: [_jsx("img", { draggable: false, alt: `${t('original')} · ${batch.title}`, src: `data:${image.value.image.mediaType};base64,${image.value.image.data}` }), current && _jsx("div", { className: css.region, style: { left: `${current.x * 100}%`, top: `${current.y * 100}%`, width: `${current.width * 100}%`, height: `${current.height * 100}%` } })] }) : _jsx("svg", { role: "img", "aria-label": `${t('sourceRegion')} ${selected + 1}`, viewBox: `${region.x * page.width} ${region.y * page.height} ${region.width * page.width} ${region.height * page.height}`, children: _jsx("image", { href: `data:${image.value.image.mediaType};base64,${image.value.image.data}`, width: page.width, height: page.height }) }) }) }, region.pageId + selected + String(showFull)) : _jsxs("div", { className: css.sourceState, role: image.failure ? 'alert' : 'status', children: [image.failure?.message ?? t(regions.length ? 'loading' : 'selectSource'), image.failure && _jsx(Button, { size: "sm", variant: "outline", onClick: () => setRetry(n => n + 1), children: t('refresh') })] }), onRegions && region && _jsx(Button, { variant: "outline", size: "sm", onClick: () => replace({ pageId: region.pageId, x: 0, y: 0, width: 1, height: 1 }), children: t('wholePhoto') })] });
}
function ExamSourcePhoto({ session, attemptId, photoId, useResource, active, t }) {
    const image = useResource(active ? mistakeAddress(session, 0, { examAttemptId: attemptId, photoId }) : '');
    return image.value?.image ? _jsx("img", { className: css.sourceImage, alt: `${t('original')} · ${photoId}`, src: `data:${image.value.image.mediaType};base64,${image.value.image.data}` }) : _jsx("span", { className: css.notice, children: image.failure?.message ?? t('loading') });
}
//# sourceMappingURL=mistakes-source.js.map