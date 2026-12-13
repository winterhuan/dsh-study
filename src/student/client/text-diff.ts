/** Mixed Chinese/English character-and-word diffing for self-review comparisons. */
import { diffArrays } from 'diff'

/** One contiguous diff segment rendered for learner self-review. */
export interface DiffPart {
  value: string
  added?: boolean
  removed?: boolean
}

const TOKEN_RE = /[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*|[㐀-鿿豈-﫿]|\s+|./gu
const PUNCT_RE = /^[.,;:!?"“”‘’()[\]{}，。！？；：、（）《》【】「」『』……—·\-‐‑‒–]+$/u
const CJK_RE = /[㐀-鿿豈-﫿]/u

/** Detect whether text contains CJK ideographs. */
export function hasChineseText(text: string): boolean {
  return CJK_RE.test(text)
}

/** Split text into Chinese single characters, English words, whitespace and punctuation tokens. */
export function tokenizeLearnerText(text: string): string[] {
  return text.normalize('NFKC').match(TOKEN_RE) ?? []
}

function normalizeToken(token: string, ignorePunctuation: boolean): string {
  if (/^\s+$/u.test(token)) return ' '
  if (ignorePunctuation && PUNCT_RE.test(token)) return ''
  return token.toLowerCase()
}

/**
 * Compare reference and learner text with character granularity for Chinese and word granularity for English.
 * @param reference - Expected passage or sentence.
 * @param actual - Learner dictation or recognition text.
 * @param options - Optional punctuation-tolerant matching for self-review.
 * @returns Compact merged diff parts for display only; never a score or judgment.
 */
export function diffLearnerText(reference: string, actual: string, options?: { ignorePunctuation?: boolean }): DiffPart[] {
  const ignorePunctuation = options?.ignorePunctuation ?? false
  const refTokens = tokenizeLearnerText(reference)
  const actTokens = tokenizeLearnerText(actual)
  const refComparable = refTokens.filter(token => !ignorePunctuation || !PUNCT_RE.test(token))
  const actComparable = actTokens.filter(token => !ignorePunctuation || !PUNCT_RE.test(token))
  const raw = diffArrays(refComparable, actComparable, {
    comparator: (left, right) => normalizeToken(left, ignorePunctuation) === normalizeToken(right, ignorePunctuation),
  })
  const merged: DiffPart[] = []
  for (const part of raw) {
    const value = part.value.join('')
    if (!value) continue
    const last = merged.at(-1)
    if (last && Boolean(last.added) === Boolean(part.added) && Boolean(last.removed) === Boolean(part.removed)) {
      last.value += value
    } else {
      merged.push({
        value,
        ...(part.added ? { added: true } : {}),
        ...(part.removed ? { removed: true } : {}),
      })
    }
  }
  return merged
}

/**
 * Character-level spelling diff for English dictation/spelling parent verification.
 * Highlights missing, inserted or transposed letters without assigning a score.
 */
export function diffEnglishSpelling(reference: string, actual: string, options?: { caseSensitive?: boolean }): DiffPart[] {
  const caseSensitive = options?.caseSensitive ?? false
  const refChars = [...reference.normalize('NFKC').trim()]
  const actChars = [...actual.normalize('NFKC').trim()]
  const raw = diffArrays(refChars, actChars, {
    comparator: (left, right) => (caseSensitive ? left : left.toLowerCase()) === (caseSensitive ? right : right.toLowerCase()),
  })
  const merged: DiffPart[] = []
  for (const part of raw) {
    const value = part.value.join('')
    if (!value) continue
    const last = merged.at(-1)
    if (last && Boolean(last.added) === Boolean(part.added) && Boolean(last.removed) === Boolean(part.removed)) {
      last.value += value
    } else {
      merged.push({
        value,
        ...(part.added ? { added: true } : {}),
        ...(part.removed ? { removed: true } : {}),
      })
    }
  }
  return merged
}
