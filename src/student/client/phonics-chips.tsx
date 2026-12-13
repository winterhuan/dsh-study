import { isPhonicsPhrase, splitEnglishPhonics, type PhonicsChunkKind } from '../vocabulary/phonics.ts'
import css from './phonics-chips.module.css'
import workbench from './workbench.module.css'

const labels: Record<PhonicsChunkKind, 'phonicsPattern' | 'phonicsVowelTeam' | 'phonicsRControlled' | 'phonicsMagicE' | 'phonicsVowel' | 'phonicsConsonant' | 'phonicsOther'> = {
  digraph: 'phonicsPattern',
  'vowel-team': 'phonicsVowelTeam',
  'r-controlled': 'phonicsRControlled',
  'magic-e': 'phonicsMagicE',
  vowel: 'phonicsVowel',
  consonant: 'phonicsConsonant',
  other: 'phonicsOther',
}
type PhonicsKey = 'phonics' | typeof labels[PhonicsChunkKind]

/** Compact, localized letter patterns for a bounded English word or 1–4 word phrase. */
export function PhonicsChips({ term, t }: { term: string; t(key: PhonicsKey): string }) {
  if (!isPhonicsPhrase(term)) return null
  return <span className={css.chips + ' ' + workbench.phonics} role="group" aria-label={t('phonics')}>
    {splitEnglishPhonics(term.trim()).map((chunk, index) => (
      <span key={index} data-kind={chunk.kind} title={t(labels[chunk.kind])}>{chunk.text}</span>
    ))}
  </span>
}
