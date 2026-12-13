/** One contiguous diff segment rendered for learner self-review. */
export interface DiffPart {
    value: string;
    added?: boolean;
    removed?: boolean;
}
/** Detect whether text contains CJK ideographs. */
export declare function hasChineseText(text: string): boolean;
/** Split text into Chinese single characters, English words, whitespace and punctuation tokens. */
export declare function tokenizeLearnerText(text: string): string[];
/**
 * Compare reference and learner text with character granularity for Chinese and word granularity for English.
 * @param reference - Expected passage or sentence.
 * @param actual - Learner dictation or recognition text.
 * @param options - Optional punctuation-tolerant matching for self-review.
 * @returns Compact merged diff parts for display only; never a score or judgment.
 */
export declare function diffLearnerText(reference: string, actual: string, options?: {
    ignorePunctuation?: boolean;
}): DiffPart[];
/**
 * Character-level spelling diff for English dictation/spelling parent verification.
 * Highlights missing, inserted or transposed letters without assigning a score.
 */
export declare function diffEnglishSpelling(reference: string, actual: string, options?: {
    caseSensitive?: boolean;
}): DiffPart[];
//# sourceMappingURL=text-diff.d.ts.map