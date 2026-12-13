import { jsx as _jsx } from "react/jsx-runtime";
import { isPhonicsPhrase, splitEnglishPhonics } from "../vocabulary/phonics.js";
import css from './phonics-chips.module.css';
import workbench from './workbench.module.css';
const labels = {
    digraph: 'phonicsPattern',
    'vowel-team': 'phonicsVowelTeam',
    'r-controlled': 'phonicsRControlled',
    'magic-e': 'phonicsMagicE',
    vowel: 'phonicsVowel',
    consonant: 'phonicsConsonant',
    other: 'phonicsOther',
};
/** Compact, localized letter patterns for a bounded English word or 1–4 word phrase. */
export function PhonicsChips({ term, t }) {
    if (!isPhonicsPhrase(term))
        return null;
    return _jsx("span", { className: css.chips + ' ' + workbench.phonics, role: "group", "aria-label": t('phonics'), children: splitEnglishPhonics(term.trim()).map((chunk, index) => (_jsx("span", { "data-kind": chunk.kind, title: t(labels[chunk.kind]), children: chunk.text }, index))) });
}
//# sourceMappingURL=phonics-chips.js.map