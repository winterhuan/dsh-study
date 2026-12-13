import { type PhonicsChunkKind } from '../vocabulary/phonics.ts';
declare const labels: Record<PhonicsChunkKind, 'phonicsPattern' | 'phonicsVowelTeam' | 'phonicsRControlled' | 'phonicsMagicE' | 'phonicsVowel' | 'phonicsConsonant' | 'phonicsOther'>;
type PhonicsKey = 'phonics' | typeof labels[PhonicsChunkKind];
/** Compact, localized letter patterns for a bounded English word or 1–4 word phrase. */
export declare function PhonicsChips({ term, t }: {
    term: string;
    t(key: PhonicsKey): string;
}): import("react").JSX.Element | null;
export {};
//# sourceMappingURL=phonics-chips.d.ts.map