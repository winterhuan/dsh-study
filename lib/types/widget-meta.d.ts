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
export declare const OPENMAIC_WIDGET_TOOL_NAME = "openmaic_widget";
/** The widget types v0.3 wires up first. */
export declare const SUPPORTED_WIDGET_TYPES: readonly ["simulation", "game", "code"];
export type SupportedWidgetType = typeof SUPPORTED_WIDGET_TYPES[number];
/** The `tool/result` meta descriptor persisted for replay-stable rendering. */
export interface WidgetMeta {
    kind: 'openmaic-widget';
    /** The generated widget document, inlined so replay never re-generates. */
    html: string;
    /** Concise human title shown in the card header. */
    title: string;
    widgetType: SupportedWidgetType;
}
/**
 * Narrow an opaque `tool/result` meta into a well-formed {@link WidgetMeta}.
 * @param meta - the persisted meta value.
 * @returns the narrowed descriptor, or `undefined` on any mismatch.
 */
export declare function widgetMetaFrom(meta: unknown): WidgetMeta | undefined;
/**
 * Extract the `html` string value from a *possibly incomplete* streaming
 * tool-call JSON argument prefix. The streaming preview calls this on every
 * accumulated delta: it scans for the `"html":"` opener, then unescapes
 * characters until the (possibly absent) closing quote, dropping a trailing
 * half-finished escape sequence rather than misreading it.
 * @param argsRaw - the accumulated raw argument text, valid JSON or a prefix.
 * @returns the html decoded so far, or `undefined` before the opener streams in.
 */
export declare function extractStreamingWidget(argsRaw: string): string | undefined;
//# sourceMappingURL=widget-meta.d.ts.map