/** Deterministic Chinese and English passage segmentation and four-tier recitation masking. */
/** Pure client-side recitation display mask; never calls a model or scores recitation. */
export type RecitationMaskMode = 'full' | 'keywords' | 'clue' | 'blind';
/** One character or word slot rendered in interactive recitation masking (supports single-slot peek). */
export interface RecitationMaskSlot {
    index: number;
    char: string;
    masked: boolean;
}
/** One deterministic segment derived from confirmed textbook text. */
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
 * Extract confirmed English dialogue lines or sentences for text-backed reading and recitation practice.
 * Strips folded vocabulary tables, inline Chinese glosses, page furniture and image references.
 */
export declare function splitEnglishPassages(pages: readonly string[]): RecitationSegment[];
/**
 * Build interactive character slots for deterministic four-tier recitation masking while preserving punctuation.
 * @param text - Confirmed Chinese sentence, verse or whole passage.
 * @param mode - `full` (visible), `keywords` (mask trailing rhyme/key characters per clause), `clue` (leading 1–2 chars per clause), or `blind` (all Chinese masked).
 * @returns Character slots indicating which Chinese characters are masked and peekable.
 */
export declare function buildRecitationSlots(text: string, mode: RecitationMaskMode): RecitationMaskSlot[];
/**
 * Apply deterministic four-tier recitation masking to Chinese text while preserving punctuation.
 * @param text - Confirmed Chinese sentence or verse line.
 * @param mode - `full`, `keywords`, `clue`, or `blind`.
 * @returns Masked display string for self-review.
 */
export declare function maskChineseRecitation(text: string, mode: RecitationMaskMode): string;
/**
 * Build interactive word-level slots for deterministic four-tier English recitation masking.
 * Preserves punctuation, spaces and speaker labels (`Name:`).
 */
export declare function buildEnglishRecitationSlots(text: string, mode: RecitationMaskMode, focusWords?: ReadonlySet<string>): RecitationMaskSlot[];
/** Build deterministic four-tier recitation slots for Chinese or English passages. */
export declare function buildPassageRecitationSlots(text: string, mode: RecitationMaskMode, subject?: 'chinese' | 'english'): RecitationMaskSlot[];
/** Apply deterministic four-tier recitation masking to Chinese or English text. */
export declare function maskRecitationText(text: string, mode: RecitationMaskMode, subject?: 'chinese' | 'english'): string;
//# sourceMappingURL=recitation.d.ts.map