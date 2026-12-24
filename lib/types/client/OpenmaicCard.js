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
import { cardFrameStyle, cardHeaderStyle, firstResultLine, useFrameHeight } from "./card-frame.js";
import { buildFrameDoc } from "./shell.js";
import { resolveTheme } from "./theme.js";
/** Iframe height bounds; content beyond the cap scrolls inside the frame. */
const MIN_HEIGHT = 48;
const HEIGHT_CAP = 800;
/** The settled, well-formed card: header line plus the sandboxed frame. */
function Frame({ meta, callId, t }) {
    const [theme, setTheme] = useState(() => resolveTheme());
    const height = useFrameHeight(callId, MIN_HEIGHT, HEIGHT_CAP);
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
    const doc = useMemo(() => buildFrameDoc({
        fragment: meta.fragment,
        title: meta.title,
        themeVars: theme.themeVars,
        colorScheme: theme.colorScheme,
        reportToken: callId,
    }), [meta, callId, theme]);
    return (_jsxs("div", { children: [_jsxs("div", { style: cardHeaderStyle, children: [_jsx("span", { style: { fontWeight: 500 }, children: meta.title }), _jsx("span", { style: { overflow: 'hidden', textOverflow: 'ellipsis' }, children: t('openmaicBrand') })] }), _jsx("iframe", { "data-openmaic-call": callId, sandbox: "allow-scripts", referrerPolicy: "no-referrer", title: meta.title, srcDoc: doc, style: { ...cardFrameStyle, height } })] }));
}
/**
 * Keyed toolview for the `openmaic_render` tool. Running calls and malformed
 * or failed results stay quiet single lines; only a well-formed persisted meta
 * mounts the frame.
 */
export function OpenmaicCard({ callId, block, t }) {
    if (!('kind' in block)) {
        return _jsx("div", { style: cardHeaderStyle, children: t('openmaicRendering') });
    }
    if (block.isError) {
        return _jsxs("div", { style: cardHeaderStyle, children: [t('openmaicBrand'), " \u00B7 ", firstResultLine(block.content, t('openmaicRenderFailed'))] });
    }
    const meta = openmaicMetaFrom(block.meta);
    if (meta === undefined) {
        return _jsx("div", { style: cardHeaderStyle, children: firstResultLine(block.content, t('openmaicRenderFailed')) });
    }
    return _jsx(Frame, { meta: meta, callId: callId, t: t });
}
//# sourceMappingURL=OpenmaicCard.js.map