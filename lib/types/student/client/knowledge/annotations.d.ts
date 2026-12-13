/** Separate source-page pronunciation and supplementary sections from the main passage in textbook readers. */
/**
 * Keep the annotation section available for an independently collapsed disclosure.
 * @param text - Original page Markdown.
 * @param subjectOrEnglish - Textbook subject or boolean indicating English vocabulary headings.
 * @returns Main passage and optional annotation section, without changing their text.
 */
export declare function splitPageAnnotations(text: string, subjectOrEnglish?: boolean | 'english' | 'chinese' | 'math' | 'other'): {
    text: string;
    annotation: string;
};
/**
 * Deterministically split worked-example solution blocks from a math passage when solution masking is enabled.
 * @param text - Math textbook passage Markdown.
 * @returns Masked Markdown with solution blocks separated into hidden excerpts for on-demand reveal.
 */
export declare function maskWorkedExampleSolutions(text: string): {
    masked: string;
    hiddenCount: number;
    hidden: string[];
};
//# sourceMappingURL=annotations.d.ts.map