/** Separate source-page pronunciation from the main passage in textbook readers. */
/**
 * Keep the annotation section available for an independently collapsed disclosure.
 * @param text - Original page Markdown.
 * @returns Main passage and optional pronunciation section, without changing their text.
 */
export declare function splitPageAnnotations(text: string): {
    text: string;
    annotation: string;
};
//# sourceMappingURL=annotations.d.ts.map