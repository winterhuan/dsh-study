/** Offline deterministic primary-Chinese character structure, stroke-order, look-alike and polyphone helpers. */
/** Verified offline character structure and stroke metadata; never fabricated by a model. */
export interface HanziInfo {
    char: string;
    radical: string;
    structure: string;
    strokes: number;
    strokeOrder: string;
}
/** One group of visually confusable primary-school Chinese characters with a concise mnemonic. */
export interface LookalikeGroup {
    chars: readonly string[];
    tip: string;
}
/** One structured polyphone pronunciation paired with its word examples. */
export interface PolyphoneReading {
    pinyin: string;
    examples: string;
}
/** Curated primary-school look-alike character families for explicit visual discrimination. */
export declare const LOOKALIKE_GROUPS: readonly LookalikeGroup[];
/** Look up offline verified structure and stroke-order info for a single Chinese character. */
export declare function lookupHanziInfo(char: string): HanziInfo | undefined;
/** Find a curated primary-school look-alike character group containing the given character. */
export declare function findLookalikeGroup(char: string): LookalikeGroup | undefined;
/** Parse structured polyphone pronunciation pairs from stored pinyin and meaning text. */
export declare function parsePolyphoneReadings(pinyin: string, meaning: string): PolyphoneReading[];
//# sourceMappingURL=hanzi-info.d.ts.map