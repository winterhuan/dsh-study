import { jsx as _jsx } from "react/jsx-runtime";
import { isPhonicsWord, splitWordPhonics } from "../vocabulary/phonics.js";
import css from './phonics-chips.module.css';
import workbench from './workbench.module.css';
const labels = { digraph: 'phonicsPattern', vowel: 'phonicsVowel', consonant: 'phonicsConsonant', other: 'phonicsOther' };
/** Compact, localized letter patterns for a single supported English word. */
export function PhonicsChips({ term, t }) {
    if (!isPhonicsWord(term))
        return null;
    return _jsx("span", { className: css.chips + ' ' + workbench.phonics, role: "group", "aria-label": t('phonics'), children: splitWordPhonics(term).map((chunk, index) => _jsx("span", { "data-kind": chunk.kind, title: t(labels[chunk.kind]), children: chunk.text }, index)) });
}
//# sourceMappingURL=phonics-chips.js.map