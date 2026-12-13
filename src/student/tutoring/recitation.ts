/** Deterministic Chinese passage segmentation and three-tier recitation masking. */

/** Pure client-side recitation display mask; never calls a model or scores recitation. */
export type RecitationMaskMode = 'full' | 'keywords' | 'clue' | 'blind'

/** One character slot rendered in interactive recitation masking (supports single-character peek). */
export interface RecitationMaskSlot {
  index: number
  char: string
  masked: boolean
}

/** One deterministic segment derived from confirmed Chinese textbook text. */
export interface RecitationSegment {
  id: string
  text: string
}

const HAN_CHAR = /[㐀-鿿豈-﫿]/u
const CLAUSE_SPLIT = /([，。！？；：、\n]+)/u
const INLINE_PINYIN = /\s*[（(][a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê\s'’]+[）)]/gu
const CHINESE_SUPPLEMENT_HEADINGS = /\n## (?:原页注音|识字表|写字表|词语表|多音字|注释|课后练习|日积月累|写话|习作)\n/u

/**
 * Extract confirmed Chinese main-passage lines or paragraphs for recitation and dictation practice.
 * @param pages - Ordered confirmed Markdown contents of a Chinese lesson.
 * @returns Up to 60 non-empty deterministic segments, excluding folded supplementary tables and image syntax.
 */
export function splitChinesePassages(pages: readonly string[]): RecitationSegment[] {
  const segments: RecitationSegment[] = []
  for (const raw of pages) {
    const stripped = raw.replace(/\n---\s*\n+印刷页码：[^\n]*\s*$/u, '')
    const cut = stripped.search(CHINESE_SUPPLEMENT_HEADINGS)
    const main = cut === -1 ? stripped : stripped.slice(0, cut)
    const lines = main.split(/\r?\n/u)
    for (const line of lines) {
      const cleaned = line
        .trim()
        .replace(/^#{1,6}\s+/u, '')
        .replace(/!\[[^\]]*\]\([^)]*\)/gu, '')
        .replace(/^(?:[-*+]\s+|\d+[.)]\s+)/u, '')
        .replace(/\*\*|__/gu, '')
        .replace(INLINE_PINYIN, '')
        .trim()
      if (!cleaned || !HAN_CHAR.test(cleaned)) continue
      if (cleaned.length <= 80) {
        segments.push({ id: `seg-${segments.length + 1}`, text: cleaned })
      } else {
        const sentences = cleaned.match(/[^。！？；]+[。！？；]?/gu) ?? [cleaned]
        for (const sentence of sentences) {
          const trimmed = sentence.trim()
          if (!trimmed || !HAN_CHAR.test(trimmed)) continue
          segments.push({ id: `seg-${segments.length + 1}`, text: trimmed })
          if (segments.length >= 60) return segments
        }
      }
      if (segments.length >= 60) return segments
    }
  }
  return segments
}

/**
 * Build interactive character slots for deterministic four-tier recitation masking while preserving punctuation.
 * @param text - Confirmed Chinese sentence, verse or whole passage.
 * @param mode - `full` (visible), `keywords` (mask trailing rhyme/key characters per clause), `clue` (leading 1–2 chars per clause), or `blind` (all Chinese masked).
 * @returns Character slots indicating which Chinese characters are masked and peekable.
 */
export function buildRecitationSlots(text: string, mode: RecitationMaskMode): RecitationMaskSlot[] {
  const slots: RecitationMaskSlot[] = []
  let index = 0
  if (mode === 'full') {
    for (const char of [...text]) slots.push({ index: index++, char, masked: false })
    return slots
  }
  if (mode === 'blind') {
    for (const char of [...text]) slots.push({ index: index++, char, masked: HAN_CHAR.test(char) })
    return slots
  }
  for (const part of text.split(CLAUSE_SPLIT)) {
    const chars = [...part]
    if (!HAN_CHAR.test(part)) {
      for (const char of chars) slots.push({ index: index++, char, masked: false })
      continue
    }
    const hanTotal = chars.filter(char => HAN_CHAR.test(char)).length
    const keep = mode === 'clue'
      ? (hanTotal <= 3 ? 1 : 2)
      : Math.max(1, Math.ceil(hanTotal * 0.6))
    let seen = 0
    for (const char of chars) {
      if (!HAN_CHAR.test(char)) {
        slots.push({ index: index++, char, masked: false })
      } else {
        seen += 1
        slots.push({ index: index++, char, masked: seen > keep })
      }
    }
  }
  return slots
}

/**
 * Apply deterministic four-tier recitation masking to Chinese text while preserving punctuation.
 * @param text - Confirmed Chinese sentence or verse line.
 * @param mode - `full`, `keywords`, `clue`, or `blind`.
 * @returns Masked display string for self-review.
 */
export function maskChineseRecitation(text: string, mode: RecitationMaskMode): string {
  return buildRecitationSlots(text, mode).map(slot => slot.masked ? '□' : slot.char).join('')
}
