/** Separate source-page pronunciation from the main passage in textbook readers. */
/**
 * Keep the annotation section available for an independently collapsed disclosure.
 * @param text - Original page Markdown.
 * @param english - Also split English vocabulary and IPA headings.
 * @returns Main passage and optional annotation section, without changing their text.
 */
export declare function splitPageAnnotations(text: string, english?: boolean): {
    text: string;
    annotation: string;
};
//# sourceMappingURL=annotations.d.ts.map