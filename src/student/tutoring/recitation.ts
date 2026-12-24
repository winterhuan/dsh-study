/** Deterministic Chinese and English passage segmentation and four-tier recitation masking. */

/** Pure client-side recitation display mask; never calls a model or scores recitation. */
export type RecitationMaskMode = 'full' | 'keywords' | 'clue' | 'blind'

/** One character or word slot rendered in interactive recitation masking (supports single-slot peek). */
export interface RecitationMaskSlot {
  index: number
  char: string
  masked: boolean
}

/** One deterministic segment derived from confirmed textbook text. */
export interface RecitationSegment {
  id: string
  text: string
}

const HAN_CHAR = /[㐀-鿿豈-﫿]/u
const CLAUSE_SPLIT = /([，。！？；：、\n]+)/u
const INLINE_PINYIN = /\s*[（(][a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê\s'’]+[）)]/gu
const CHINESE_SUPPLEMENT_HEADINGS = /\n## (?:原页注音|识字表|写字表|词语表|多音字|注释|课后练习|日积月累|写话|习作)\n/u
const ENGLISH_SUPPLEMENT_HEADINGS = /\n## (?:原页注音|词汇|单词表|Vocabulary|IPA)\n/u
const ENGLISH_WORD = /^[A-Za-z]+(?:['’-][A-Za-z]+)*$/u
const ENGLISH_STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'am', 'are', 'was', 'were', 'be', 'to', 'of', 'in', 'on', 'at', 'for', 'by', 'with',
  'and', 'or', 'but', 'it', 'this', 'that', 'i', 'you', 'he', 'she', 'we', 'they', 'my', 'your', 'his', 'her',
  'our', 'their', 'me', 'him', 'us', 'them', 'do', 'does', 'did', 'not', 'no', 'yes', 'so', 'as', 'from',
])

function splitPassages(
  pages: readonly string[],
  spec: {
    supplementHeadings: RegExp
    skipLine?: RegExp
    cleanLine: (base: string) => string
    isValid: (text: string) => boolean
    maxLineLength: number
    sentencePattern: RegExp
  },
): RecitationSegment[] {
  const segments: RecitationSegment[] = []
  for (const raw of pages) {
    const stripped = raw.replace(/\n---\s*\n+印刷页码：[^\n]*\s*$/u, '')
    const cut = stripped.search(spec.supplementHeadings)
    const main = cut === -1 ? stripped : stripped.slice(0, cut)
    for (const line of main.split(/\r?\n/u)) {
      if (spec.skipLine?.test(line)) continue
      const base = line.trim().replace(/^#{1,6}\s+/u, '').replace(/!\[[^\]]*\]\([^)]*\)/gu, '').replace(/^(?:[-*+]\s+|\d+[.)]\s+)/u, '').replace(/\*\*|__/gu, '')
      const cleaned = spec.cleanLine(base).trim()
      if (!cleaned || !spec.isValid(cleaned)) continue
      const pieces = cleaned.length <= spec.maxLineLength ? [cleaned] : (cleaned.match(spec.sentencePattern) ?? [cleaned])
      for (const piece of pieces) {
        const trimmed = piece.trim()
        if (!trimmed || !spec.isValid(trimmed)) continue
        segments.push({ id: `seg-${segments.length + 1}`, text: trimmed })
        if (segments.length >= 60) return segments
      }
    }
  }
  return segments
}

/**
 * Extract confirmed Chinese main-passage lines or paragraphs for recitation and dictation practice.
 * @param pages - Ordered confirmed Markdown contents of a Chinese lesson.
 * @returns Up to 60 non-empty deterministic segments, excluding folded supplementary tables and image syntax.
 */
export function splitChinesePassages(pages: readonly string[]): RecitationSegment[] {
  return splitPassages(pages, {
    supplementHeadings: CHINESE_SUPPLEMENT_HEADINGS,
    cleanLine: base => base.replace(INLINE_PINYIN, ''),
    isValid: text => HAN_CHAR.test(text),
    maxLineLength: 80,
    sentencePattern: /[^。！？；]+[。！？；]?/gu,
  })
}

/**
 * Extract confirmed English dialogue lines or sentences for text-backed reading and recitation practice.
 * Strips folded vocabulary tables, inline Chinese glosses, page furniture and image references.
 */
export function splitEnglishPassages(pages: readonly string[]): RecitationSegment[] {
  return splitPassages(pages, {
    supplementHeadings: ENGLISH_SUPPLEMENT_HEADINGS,
    skipLine: /^\s*(?:```|\||<!--|!\[|page\s*\d+\s*$|\d+\s*$)/iu,
    cleanLine: base => base
      .replace(/\([^()]*[㐀-鿿][^()]*\)|（[^（）]*[㐀-鿿][^（）]*）/gu, '')
      .replace(/[㐀-鿿　-〿＀-￯]+/gu, ' ')
      .replace(/\s+/gu, ' '),
    isValid: text => /[A-Za-z]{2,}/u.test(text) && !/^(?:unit|lesson|part|page)\s*\d*$/iu.test(text),
    maxLineLength: 120,
    sentencePattern: /[^.!?]+[.!?]+["'”]?|[^.!?]+$/gu,
  })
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
  if (mode === 'full' || mode === 'blind') {
    for (const char of [...text]) slots.push({ index: index++, char, masked: mode === 'blind' && HAN_CHAR.test(char) })
    return slots
  }
  for (const part of text.split(CLAUSE_SPLIT)) {
    const chars = [...part]
    if (!HAN_CHAR.test(part)) {
      for (const char of chars) slots.push({ index: index++, char, masked: false })
      continue
    }
    const hanTotal = chars.filter(char => HAN_CHAR.test(char)).length
    const keep = mode === 'clue' ? (hanTotal <= 3 ? 1 : 2) : Math.max(1, Math.ceil(hanTotal * 0.6))
    let seen = 0
    for (const char of chars) {
      if (!HAN_CHAR.test(char)) slots.push({ index: index++, char, masked: false })
      else slots.push({ index: index++, char, masked: ++seen > keep })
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

/**
 * Build interactive word-level slots for deterministic four-tier English recitation masking.
 * Preserves punctuation, spaces and speaker labels (`Name:`).
 */
export function buildEnglishRecitationSlots(text: string, mode: RecitationMaskMode, focusWords?: ReadonlySet<string>): RecitationMaskSlot[] {
  const tokens = text.match(/[A-Za-z]+(?:['’-][A-Za-z]+)*|[^A-Za-z]+/gu) ?? []
  const slots: RecitationMaskSlot[] = []
  let index = 0
  if (mode === 'full') {
    for (const token of tokens) slots.push({ index: index++, char: token, masked: false })
    return slots
  }
  // Identify speaker labels like "Sarah:" at the start of a line so dialogue cues stay readable.
  const speakerIndices = new Set<number>()
  for (let i = 0; i < tokens.length - 1; i += 1) {
    if (ENGLISH_WORD.test(tokens[i]!) && /^\s*:/u.test(tokens[i + 1]!) && (i === 0 || /\n\s*$/u.test(tokens[i - 1]!))) speakerIndices.add(i)
  }
  const keywordMaskSet = new Set<number>()
  if (mode === 'keywords') {
    const contentIndices = tokens
      .map((token, i) => ({ token, i }))
      .filter(({ token, i }) => ENGLISH_WORD.test(token) && !speakerIndices.has(i) && (focusWords?.has(token.toLowerCase()) || (token.length >= 4 && !ENGLISH_STOP_WORDS.has(token.toLowerCase()))))
    if (contentIndices.length > 0) {
      contentIndices.forEach(({ token, i }, pos) => {
        if (focusWords?.has(token.toLowerCase()) || pos % 2 === 1 || contentIndices.length === 1) keywordMaskSet.add(i)
      })
    } else {
      const lastWord = tokens.map((token, i) => ({ token, i })).filter(item => ENGLISH_WORD.test(item.token) && !speakerIndices.has(item.i)).at(-1)
      if (lastWord) keywordMaskSet.add(lastWord.i)
    }
  }
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]!
    if (!ENGLISH_WORD.test(token) || speakerIndices.has(i)) { slots.push({ index: index++, char: token, masked: false }); continue }
    if (mode === 'clue' && token.length > 1) {
      slots.push({ index: index++, char: token[0]!, masked: false }, { index: index++, char: token.slice(1), masked: true })
    } else {
      slots.push({ index: index++, char: token, masked: mode === 'blind' || (mode === 'keywords' && keywordMaskSet.has(i)) })
    }
  }
  return slots
}

/** Build deterministic four-tier recitation slots for Chinese or English passages. */
export function buildPassageRecitationSlots(text: string, mode: RecitationMaskMode, subject: 'chinese' | 'english' = 'chinese'): RecitationMaskSlot[] {
  return subject === 'english' ? buildEnglishRecitationSlots(text, mode) : buildRecitationSlots(text, mode)
}

/** Apply deterministic four-tier recitation masking to Chinese or English text. */
export function maskRecitationText(text: string, mode: RecitationMaskMode, subject: 'chinese' | 'english' = 'chinese'): string {
  if (subject === 'english') {
    return buildEnglishRecitationSlots(text, mode).map(slot => slot.masked ? '_'.repeat(Math.max(2, Math.min(8, slot.char.length))) : slot.char).join('')
  }
  return maskChineseRecitation(text, mode)
}
