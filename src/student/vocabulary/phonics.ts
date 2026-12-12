/** Letter patterns only; no pronunciation or phonetic score is inferred. */
export type PhonicsChunkKind = 'digraph' | 'vowel-team' | 'r-controlled' | 'magic-e' | 'vowel' | 'consonant' | 'other'
export type PhonicsChunk = { text: string; kind: 'vowel' | 'digraph' | 'consonant' | 'other' }
type EnglishPhonicsChunk = { text: string; kind: PhonicsChunkKind; label?: string }
const patterns: { text: string; kind: PhonicsChunkKind }[] = [
  ...['igh', 'ee', 'ea', 'oo', 'ai', 'ay', 'oa', 'ow', 'ou', 'oi', 'oy', 'ie', 'ue', 'ui', 'au', 'aw'].map(text => ({ text, kind: 'vowel-team' as const })),
  ...['sh', 'ch', 'th', 'wh', 'ph', 'ck', 'ng', 'qu'].map(text => ({ text, kind: 'digraph' as const })),
  ...['ar', 'er', 'ir', 'or', 'ur'].map(text => ({ text, kind: 'r-controlled' as const })),
]
export function hasEnglishPhonics(input: string): boolean { return /[A-Za-z]/u.test(input) }
export function splitEnglishPhonics(input: string): EnglishPhonicsChunk[] {
  const chunks: EnglishPhonicsChunk[] = []
  for (const part of input.match(/[A-Za-z]+|[^A-Za-z]+/gu) ?? []) {
    if (!hasEnglishPhonics(part)) { chunks.push({ text: part, kind: 'other' }); continue }
    const lower = part.toLowerCase()
    const magic = part.length >= 4 && /[aeiou][bcdfghjklmnpqrstvwxyz]e$/u.test(lower) ? part.length - 3 : -1
    for (let at = 0; at < part.length;) {
      if (magic >= 0 && (at === magic || at === part.length - 1)) {
        chunks.push({ text: part[at++]!, kind: 'magic-e' }); continue
      }
      const match = patterns.find(pattern => lower.startsWith(pattern.text, at) && (magic < 0 || at + pattern.text.length <= magic))
      if (match) { chunks.push({ text: part.slice(at, at + match.text.length), kind: match.kind }); at += match.text.length }
      else { chunks.push({ text: part[at]!, kind: /[aeiou]/u.test(lower[at]!) ? 'vowel' : 'consonant' }); at++ }
    }
  }
  return chunks
}

/** Highlight only bounded ASCII words; unsupported input is preserved without highlighting. */
export function isPhonicsWord(term: string): boolean { return term.length <= 40 && /^[A-Za-z]+$/u.test(term) }
export function splitWordPhonics(term: string): PhonicsChunk[] {
  if (!isPhonicsWord(term)) return term ? [{ text: term, kind: 'other' }] : []
  const chunks: PhonicsChunk[] = []
  const lower = term.toLowerCase()
  for (let at = 0; at < term.length;) {
    const match = ['igh', 'tch', 'sh', 'ch', 'th', 'wh', 'ph', 'ck', 'ng', 'qu', 'ee', 'ea', 'oo', 'ai', 'ay', 'oa', 'ow', 'ou', 'oi', 'oy', 'ar', 'er', 'ir', 'or', 'ur'].find(pattern => lower.startsWith(pattern, at))
    if (match) { chunks.push({ text: term.slice(at, at + match.length), kind: 'digraph' }); at += match.length }
    else { chunks.push({ text: term[at]!, kind: /[aeiou]/u.test(lower[at]!) ? 'vowel' : 'consonant' }); at++ }
  }
  return chunks
}
