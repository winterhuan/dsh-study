/**
 * Pure shared contract for the `openmaic_render` tool: fragment validation and
 * the `tool/result` meta descriptor. No I/O and no DOM, so the node half, the
 * browser half, and vitest all load it unchanged.
 *
 * A fragment is the model-authored inline-HTML body of one teaching card:
 * literal markup without a document skeleton. The card owns the skeleton (it
 * wraps the fragment in a sandboxed iframe document with its own CSP), so a
 * fragment that ships its own `<!doctype>`/`<html>`/`<head>`/`<body>` would
 * nest documents and is rejected loudly instead of rendered broken.
 *
 * @module @openmaic/dsh-openmaic/fragment
 */
/** Wire name of the tool, the keyed toolview, and the streaming-preview match. */
export declare const OPENMAIC_RENDER_TOOL_NAME = "openmaic_render";
/** The `tool/result` meta descriptor persisted for replay-stable rendering. */
export interface OpenmaicMeta {
    /** Discriminant for consumers sharing the meta channel. */
    kind: 'openmaic-render';
    /** The validated fragment body, inlined so replay never re-reads a file. */
    fragment: string;
    /** Concise human title shown in the card header. */
    title: string;
}
/** UTF-8 byte length of a string. */
export declare function byteLength(text: string): number;
/**
 * Validate one fragment against the inline contract.
 * @param fragment - the markup the model wrote.
 * @param maxBytes - deployment size ceiling for one fragment.
 * @returns the fragment's UTF-8 size in bytes.
 * @throws Error naming the violated rule; the tool surfaces it as `isError`.
 */
export declare function validateFragment(fragment: string, maxBytes: number): number;
/**
 * Narrow an opaque `tool/result` meta into a well-formed {@link OpenmaicMeta}.
 * @param meta - the persisted meta value.
 * @returns the narrowed descriptor, or `undefined` on any mismatch.
 */
export declare function openmaicMetaFrom(meta: unknown): OpenmaicMeta | undefined;
//# sourceMappingURL=fragment.d.ts.map