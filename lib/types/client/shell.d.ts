/**
 * Assembly of sandboxed frame documents used by teaching cards (`<iframe sandbox="allow-scripts">`
 * with an opaque origin and a strict inline CSP meta tag).
 * @module @openmaic/dsh-openmaic/shell
 */
/** CDN origins a fragment may load static resources from. */
export declare const RESOURCE_ORIGINS: readonly ["https://cdnjs.cloudflare.com", "https://cdn.jsdelivr.net", "https://esm.sh", "https://fonts.bunny.net", "https://fonts.googleapis.com", "https://fonts.gstatic.com", "https://unpkg.com"];
/** The frame document's Content-Security-Policy. */
export declare const FRAME_CSP: string;
/** Wire type of the frame→card height report message. */
export declare const HEIGHT_EVENT_TYPE = "dsh-openmaic:height";
/** Wire type of the card→frame seek message for `study_explainer`. */
export declare const EXPLAINER_SEEK_EVENT_TYPE = "dsh-study-explainer:seek";
/** Wire type of the frame→card ready notification for `study_explainer`. */
export declare const EXPLAINER_READY_EVENT_TYPE = "dsh-study-explainer:ready";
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
 * Detect whether a teaching-card fragment contains inline or display TeX math
 * outside an explicit KaTeX bundle, so KaTeX auto-render loads only when needed.
 * @param fragment - Inline HTML body for one teaching card.
 * @returns True when `$...$`, `$$...$$`, `\(...\)` or `\[...\]` appears.
 */
export declare function fragmentHasMath(fragment: string): boolean;
/**
 * Assemble the complete srcdoc document for one teaching card frame.
 * @param options - fragment, title, bridged palette, and report token.
 * @returns the HTML document string for the iframe's `srcDoc`.
 */
export declare function buildFrameDoc(options: FrameDocOptions): string;
/**
 * Mount a complete widget document for the sandbox. The CSP precedes supplied
 * document content so it applies before any widget script executes.
 * @param html - the complete HTML document produced by @openmaic/generation.
 * @param answerToken - correlation token echoed in answer bridge messages.
 * @param heightToken - optional separate token for height reports (prevents modal/inline crosstalk).
 * @returns the document string for the iframe's `srcDoc`.
 */
export declare function buildWidgetDoc(html: string, answerToken: string, heightToken?: string): string;
/**
 * Assemble a sandboxed HyperFrames-compatible explainer document for an iframe's `srcDoc`.
 * @param html - Complete HyperFrames composition HTML.
 * @param answerToken - Correlation token echoed in answer bridge messages.
 * @param stageToken - Optional separate token for seek/ready messages.
 * @param width - Design canvas width in pixels.
 * @param height - Design canvas height in pixels.
 * @returns The document string for the iframe's `srcDoc`.
 */
export declare function buildExplainerDoc(html: string, answerToken: string, stageToken?: string, width?: number, height?: number): string;
/**
 * Keep one bridged palette value inert inside a style block.
 * @param value - the raw computed-style value.
 * @returns the trimmed value, or empty when it must be dropped.
 */
export declare function sanitizeCssValue(value: string): string;
//# sourceMappingURL=shell.d.ts.map