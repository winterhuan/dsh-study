/** Deterministic Chinese passage segmentation and three-tier recitation masking. */
/** Pure client-side recitation display mask; never calls a model or scores recitation. */
export type RecitationMaskMode = 'full' | 'clue' | 'blind';
/** One deterministic segment derived from confirmed Chinese textbook text. */
export interface RecitationSegment {
    id: string;
    text: string;
}
/**
 * Extract confirmed Chinese main-passage lines or paragraphs for recitation and dictation practice.
 * @param pages - Ordered confirmed Markdown contents of a Chinese lesson.
 * @returns Up to 60 non-empty deterministic segments, excluding folded supplementary tables and image syntax.
 */
export declare function splitChinesePassages(pages: readonly string[]): RecitationSegment[];
/**
 * Apply deterministic three-tier recitation masking to Chinese text while preserving punctuation.
 * @param text - Confirmed Chinese sentence or verse line.
 * @param mode - `full` (visible), `clue` (leading 1–2 characters per clause), or `blind` (all Chinese masked).
 * @returns Masked display string for self-review.
 */
export declare function maskChineseRecitation(text: string, mode: RecitationMaskMode): string;
//# sourceMappingURL=recitation.d.ts.map