import { isPhonicsWord, splitWordPhonics } from '../vocabulary/phonics.ts'
import css from './phonics-chips.module.css'
import workbench from './workbench.module.css'
const labels = { digraph: 'phonicsPattern', vowel: 'phonicsVowel', consonant: 'phonicsConsonant', other: 'phonicsOther' } as const
type PhonicsKey = 'phonics' | typeof labels[keyof typeof labels]
/** Compact, localized letter patterns for a single supported English word. */
export function PhonicsChips({ term, t }: { term: string; t(key: PhonicsKey): string }) {
  if (!isPhonicsWord(term)) return null
  return <span className={css.chips + ' ' + workbench.phonics} role="group" aria-label={t('phonics')}>{splitWordPhonics(term).map((chunk, index) => <span key={index} data-kind={chunk.kind} title={t(labels[chunk.kind])}>{chunk.text}</span>)}</span>
}
