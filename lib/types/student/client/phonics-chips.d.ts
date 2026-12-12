declare const labels: {
    readonly digraph: "phonicsPattern";
    readonly vowel: "phonicsVowel";
    readonly consonant: "phonicsConsonant";
    readonly other: "phonicsOther";
};
type PhonicsKey = 'phonics' | typeof labels[keyof typeof labels];
/** Compact, localized letter patterns for a single supported English word. */
export declare function PhonicsChips({ term, t }: {
    term: string;
    t(key: PhonicsKey): string;
}): import("react").JSX.Element | null;
export {};
//# sourceMappingURL=phonics-chips.d.ts.map