import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * The `openmaic_render` toolview: renders the persisted fragment from the
 * call's durable meta inside `<iframe sandbox="allow-scripts">` with the
 * frame's own CSP. Replay-stable by construction: everything drawn derives
 * from the logged call slice, never from a fragment file.
 *
 * Theme bridge and height sizing mirror dsh-visualize: the card resolves the
 * host `--dsw-alias-*` tokens at render time, and the frame posts its scroll
 * height back so the card sizes the iframe to its content.
 *
 * @module @openmaic/dsh-openmaic/client/OpenmaicCard
 */
import { useEffect, useMemo, useState } from 'react';
import { openmaicMetaFrom } from "../fragment.js";
import { buildFrameDoc, HEIGHT_EVENT_TYPE } from "./shell.js";
import { resolveTheme } from "./theme.js";
/** Iframe height bounds; content beyond the cap scrolls inside the frame. */
const MIN_HEIGHT = 48;
const HEIGHT_CAP = 800;
const headerStyle = {
    display: 'flex',
    alignItems: 'center',
    gap: 8,
    fontSize: 12,
    color: 'var(--dsw-alias-label-secondary)',
    margin: '2px 0 6px',
    overflow: 'hidden',
    whiteSpace: 'nowrap',
};
const frameStyle = {
    display: 'block',
    width: '100%',
    border: 0,
    background: 'transparent',
    colorScheme: 'normal',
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
/** The settled, well-formed card: header line plus the sandboxed frame. */
function Frame({ meta, callId, t }) {
    const [theme, setTheme] = useState(() => resolveTheme());
    const [height, setHeight] = useState(MIN_HEIGHT);
    useEffect(() => {
        const sync = () => {
            const next = resolveTheme();
            setTheme(current => JSON.stringify(current) === JSON.stringify(next) ? current : next);
        };
        const filter = ['class', 'data-theme', 'data-color-scheme', 'style'];
        const observer = new MutationObserver(sync);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: filter });
        observer.observe(document.body, { attributes: true, attributeFilter: filter });
        const media = matchMedia('(prefers-color-scheme: dark)');
        media.addEventListener('change', sync);
        return () => {
            observer.disconnect();
            media.removeEventListener('change', sync);
        };
    }, []);
    useEffect(() => {
        const onMessage = (event) => {
            const data = event.data;
            if (typeof data !== 'object' || data === null)
                return;
            const report = data;
            if (report.type !== HEIGHT_EVENT_TYPE || report.token !== callId)
                return;
            if (typeof report.height !== 'number' || !Number.isFinite(report.height))
                return;
            setHeight(Math.max(MIN_HEIGHT, Math.min(Math.ceil(report.height), HEIGHT_CAP)));
        };
        addEventListener('message', onMessage);
        return () => removeEventListener('message', onMessage);
    }, [callId]);
    const doc = useMemo(() => buildFrameDoc({
        fragment: meta.fragment,
        title: meta.title,
        themeVars: theme.themeVars,
        colorScheme: theme.colorScheme,
        reportToken: callId,
    }), [meta, callId, theme]);
    return (_jsxs("div", { children: [_jsxs("div", { style: headerStyle, children: [_jsx("span", { style: { fontWeight: 500 }, children: meta.title }), _jsx("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis' }, children: t('openmaicBrand') })] }), _jsx("iframe", { "data-openmaic-call": callId, sandbox: "allow-scripts", referrerPolicy: "no-referrer", title: meta.title, srcDoc: doc, style: { ...frameStyle, height } })] }));
}
/**
 * Keyed toolview for the `openmaic_render` tool. Running calls and malformed
 * or failed results stay quiet single lines; only a well-formed persisted meta
 * mounts the frame.
 */
export function OpenmaicCard({ callId, block, t }) {
    if (!('kind' in block)) {
        return _jsx("div", { style: headerStyle, children: t('openmaicRendering') });
    }
    if (block.isError) {
        return _jsxs("div", { style: headerStyle, children: [t('openmaicBrand'), " \u00B7 ", firstResultLine(block.content, t('openmaicRenderFailed'))] });
    }
    const meta = openmaicMetaFrom(block.meta);
    if (meta === undefined) {
        return _jsx("div", { style: headerStyle, children: firstResultLine(block.content, t('openmaicRenderFailed')) });
    }
    return _jsx(Frame, { meta: meta, callId: callId, t: t });
}
//# sourceMappingURL=OpenmaicCard.js.map