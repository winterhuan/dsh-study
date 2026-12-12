/**
 * Pure assembly of the sandboxed frame document a teaching card renders in.
 * DOM-free so the node-side specs exercise it directly; the browser card is
 * its only production caller.
 *
 * Security model: the card mounts `<iframe sandbox="allow-scripts">`, an
 * opaque origin with no access to the host page, and this document's own CSP
 * meta tag confines what runs inside: inline script/style plus a fixed CDN
 * allowlist, no fetch/XHR/WebSocket (`connect-src` covers only blob/data), no
 * nested frames, no form posts.
 *
 * @module @openmaic/dsh-openmaic/shell
 */
/** CDN origins a fragment may load static resources from. */
export declare const RESOURCE_ORIGINS: readonly ["https://cdnjs.cloudflare.com", "https://cdn.jsdelivr.net", "https://esm.sh", "https://fonts.bunny.net", "https://fonts.googleapis.com", "https://fonts.gstatic.com", "https://unpkg.com"];
/** The frame document's Content-Security-Policy. */
export declare const FRAME_CSP: string;
/** Wire type of the frame→card height report message. */
export declare const HEIGHT_EVENT_TYPE = "dsh-openmaic:height";
/** Inputs to one frame document assembly. */
export interface FrameDocOptions {
    /** The validated fragment body. */
    fragment: string;
    /** Document title (escaped here). */
    title: string;
    /** Host palette bridged into the frame as `--dsh-openmaic-*` custom properties. */
    themeVars: Record<string, string>;
    /** Host `color-scheme` so `light-dark()` in the frame follows the host theme. */
    colorScheme: 'light' | 'dark';
    /** Correlation token echoed in every height report (the tool callId in production). */
    reportToken: string;
}
/**
 * Assemble the complete srcdoc document for one teaching card frame.
 * @param options - fragment, title, bridged palette, and report token.
 * @returns the HTML document string for the iframe's `srcDoc`.
 */
export declare function buildFrameDoc(options: FrameDocOptions): string;
/**
 * Mount a complete widget document for the sandboxed frame: inject the answer
 * bridge early and the height reporter before `</body>` so the card can capture
 * answers and size the iframe to the widget's full document height.
 * @param html - the complete HTML document produced by @openmaic/generation.
 * @param answerToken - correlation token echoed in answer bridge messages.
 * @param heightToken - optional separate token for height reports (prevents modal/inline crosstalk).
 * @returns the document string for the iframe's `srcDoc`.
 */
export declare function buildWidgetDoc(html: string, answerToken: string, heightToken?: string): string;
/**
 * Keep one bridged palette value inert inside a style block: resolved
 * computed-style colors never contain declaration or block delimiters, so any
 * occurrence marks a malformed value, dropped rather than repaired.
 * @param value - the raw computed-style value.
 * @returns the trimmed value, or empty when it must be dropped.
 */
export declare function sanitizeCssValue(value: string): string;
//# sourceMappingURL=shell.d.ts.map