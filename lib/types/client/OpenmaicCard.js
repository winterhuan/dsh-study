import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/**
 * Keyed toolview for `openmaic_render`: renders the persisted inline fragment
 * inside `<iframe sandbox="allow-scripts">` with host theme bridging and auto-sizing.
 * @module @openmaic/dsh-openmaic/client/OpenmaicCard
 */
import { useEffect, useMemo, useState } from 'react';
import { openmaicMetaFrom } from "../fragment.js";
import { cardFrameStyle, cardHeaderStyle, resolveToolCard, useFrameHeight } from "./card-frame.js";
import { buildFrameDoc } from "./shell.js";
import { resolveTheme } from "./theme.js";
const MIN_HEIGHT = 48;
const HEIGHT_CAP = 800;
function Frame({ meta, callId, t }) {
    const [theme, setTheme] = useState(() => resolveTheme());
    const height = useFrameHeight(callId, MIN_HEIGHT, HEIGHT_CAP);
    useEffect(() => {
        const sync = () => {
            const next = resolveTheme();
            setTheme(current => JSON.stringify(current) === JSON.stringify(next) ? current : next);
        };
        const filter = ['class', 'data-ds-dark-theme', 'data-theme', 'data-color-scheme', 'style'];
        const observer = new MutationObserver(sync);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: filter });
        observer.observe(document.body, { attributes: true, attributeFilter: filter });
        const media = matchMedia('(prefers-color-scheme: dark)');
        media.addEventListener('change', sync);
        return () => { observer.disconnect(); media.removeEventListener('change', sync); };
    }, []);
    const doc = useMemo(() => buildFrameDoc({
        fragment: meta.fragment,
        title: meta.title,
        themeVars: theme.themeVars,
        colorScheme: theme.colorScheme,
        reportToken: callId,
    }), [meta, callId, theme]);
    return (_jsxs("div", { className: "study-surface", children: [_jsxs("div", { style: cardHeaderStyle, children: [_jsx("span", { style: { fontWeight: 500 }, children: meta.title }), _jsx("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis' }, children: t('openmaicBrand') })] }), _jsx("iframe", { "data-openmaic-call": callId, sandbox: "allow-scripts", referrerPolicy: "no-referrer", title: meta.title, srcDoc: doc, style: { ...cardFrameStyle, height } })] }));
}
/**
 * Keyed toolview for the `openmaic_render` tool.
 * @param props - Tool call identity, block state, and locale translator.
 * @returns The sandboxed teaching card or a single-line status/error header.
 */
export function OpenmaicCard({ callId, block, t }) {
    const resolved = resolveToolCard(block, openmaicMetaFrom, {
        loading: t('openmaicRendering'),
        failed: t('openmaicRenderFailed'),
        brand: t('openmaicBrand'),
    });
    return resolved.ok ? _jsx(Frame, { meta: resolved.meta, callId: callId, t: t }) : _jsx("div", { style: cardHeaderStyle, children: resolved.text });
}
//# sourceMappingURL=OpenmaicCard.js.map