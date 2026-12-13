/** Letter patterns only; no pronunciation or phonetic score is inferred. */
export type PhonicsChunkKind = 'digraph' | 'vowel-team' | 'r-controlled' | 'magic-e' | 'vowel' | 'consonant' | 'other';
export type PhonicsChunk = {
    text: string;
    kind: 'vowel' | 'digraph' | 'consonant' | 'other';
};
export type EnglishPhonicsChunk = {
    text: string;
    kind: PhonicsChunkKind;
    label?: string;
};
export declare function hasEnglishPhonics(input: string): boolean;
export declare function splitEnglishPhonics(input: string): EnglishPhonicsChunk[];
/** Highlight bounded ASCII words or 1–4 word English phrases; unsupported input is omitted from chips. */
export declare function isPhonicsPhrase(term: string): boolean;
/** Extract deterministic phonics family keys (e.g. `magic-e:a_e`, `vowel-team:ee`, `digraph:sh`) for same-lesson grouping. */
export declare function phonicsFamilyKeys(term: string): string[];
/** Highlight only bounded ASCII words; unsupported input is preserved without highlighting. */
export declare function isPhonicsWord(term: string): boolean;
export declare function splitWordPhonics(term: string): PhonicsChunk[];
//# sourceMappingURL=phonics.d.ts.map