/**
 * Pure shared contract for the `openmaic_widget` tool: the supported widget
 * types and the `tool/result` meta descriptor. No I/O, no DOM, and no value
 * import of a host package, so the node half, the browser half, and vitest all
 * load it unchanged — same rule as `./fragment.ts`.
 *
 * The browser bundle must import the meta narrowing from here, never from
 * `./widget.ts`: that module value-imports `@deepseek-ai/dsh-llm`,
 * `@deepseek-ai/dsh-tools` and `@openmaic/generation`, which tsdown keeps
 * external, so the client bundle would emit `require()` calls the web shell's
 * frozen module table cannot answer and the plugin would fail to load.
 *
 * @module @openmaic/dsh-openmaic/widget-meta
 */
/** Wire name of the tool and of the keyed toolview. */
export const OPENMAIC_WIDGET_TOOL_NAME = 'openmaic_widget';
/** The widget types v0.3 wires up first. */
export const SUPPORTED_WIDGET_TYPES = ['simulation', 'game', 'code'];
/**
 * Narrow an opaque `tool/result` meta into a well-formed {@link WidgetMeta}.
 * @param meta - the persisted meta value.
 * @returns the narrowed descriptor, or `undefined` on any mismatch.
 */
export function widgetMetaFrom(meta) {
    if (typeof meta !== 'object' || meta === null)
        return undefined;
    const m = meta;
    if (m.kind !== 'openmaic-widget')
        return undefined;
    if (typeof m.html !== 'string' || typeof m.title !== 'string')
        return undefined;
    if (m.widgetType !== 'simulation' && m.widgetType !== 'game' && m.widgetType !== 'code')
        return undefined;
    return { kind: 'openmaic-widget', html: m.html, title: m.title, widgetType: m.widgetType };
}
/** JSON short escapes, keyed by the character after the backslash. */
const JSON_ESCAPES = {
    '"': '"',
    '\\': '\\',
    '/': '/',
    b: '\b',
    f: '\f',
    n: '\n',
    r: '\r',
    t: '\t',
};
/**
 * Extract the `html` string value from a *possibly incomplete* streaming
 * tool-call JSON argument prefix. The streaming preview calls this on every
 * accumulated delta: it scans for the `"html":"` opener, then unescapes
 * characters until the (possibly absent) closing quote, dropping a trailing
 * half-finished escape sequence rather than misreading it.
 * @param argsRaw - the accumulated raw argument text, valid JSON or a prefix.
 * @returns the html decoded so far, or `undefined` before the opener streams in.
 */
export function extractStreamingWidget(argsRaw) {
    const opener = /"html"\s*:\s*"/u.exec(argsRaw);
    if (!opener)
        return undefined;
    let out = '';
    for (let i = opener.index + opener[0].length; i < argsRaw.length; i++) {
        const ch = argsRaw[i];
        if (ch === '"')
            return out;
        if (ch !== '\\') {
            out += ch;
            continue;
        }
        const next = argsRaw[i + 1];
        if (next === undefined)
            return out; // trailing lone backslash: escape still streaming
        if (next === 'u') {
            const hex = argsRaw.slice(i + 2, i + 6);
            if (hex.length < 4)
                return out; // \uXXXX still streaming
            const code = Number.parseInt(hex, 16);
            if (Number.isNaN(code))
                return out;
            out += String.fromCharCode(code);
            i += 5;
            continue;
        }
        const short = JSON_ESCAPES[next];
        if (short === undefined)
            return out; // malformed escape: stop rather than guess
        out += short;
        i += 1;
    }
    return out;
}
//# sourceMappingURL=widget-meta.js.map