/** Letter patterns only; no pronunciation or phonetic score is inferred. */
export type PhonicsChunkKind = 'digraph' | 'vowel-team' | 'r-controlled' | 'magic-e' | 'vowel' | 'consonant' | 'other';
export type PhonicsChunk = {
    text: string;
    kind: 'vowel' | 'digraph' | 'consonant' | 'other';
};
type EnglishPhonicsChunk = {
    text: string;
    kind: PhonicsChunkKind;
    label?: string;
};
export declare function hasEnglishPhonics(input: string): boolean;
export declare function splitEnglishPhonics(input: string): EnglishPhonicsChunk[];
/** Highlight only bounded ASCII words; unsupported input is preserved without highlighting. */
export declare function isPhonicsWord(term: string): boolean;
export declare function splitWordPhonics(term: string): PhonicsChunk[];
export {};
//# sourceMappingURL=phonics.d.ts.map