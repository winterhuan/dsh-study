/** Deterministic <ruby> pinyin rendering strictly from confirmed textbook inline annotations. */
import type { ReactNode } from 'react'

const PINYIN_GROUP = /([㐀-鿿豈-﫿]{1,12})\s*[（(]([a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê\s'’]+)[）)]/gu
const PINYIN_SYLLABLE = /^[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜüê'’]+$/u

function splitSyllables(raw: string): string[] {
  return raw.trim().split(/[\s'’]+/u).filter(Boolean)
}

function isConfirmedPinyinAnnotation(hanRun: string, rawPinyin: string): { prefix: string; chars: string[]; syllables: string[] } | undefined {
  const syllables = splitSyllables(rawPinyin)
  if (!syllables.length || !syllables.every(item => PINYIN_SYLLABLE.test(item))) return undefined
  const chars = [...hanRun]
  if (syllables.length > chars.length) return undefined
  const prefix = chars.slice(0, chars.length - syllables.length).join('')
  const annotated = chars.slice(chars.length - syllables.length)
  return { prefix, chars: annotated, syllables }
}

/** Check whether confirmed Chinese textbook Markdown contains explicit inline pinyin annotations. */
export function hasConfirmedChinesePinyin(markdown: string): boolean {
  for (const match of markdown.matchAll(PINYIN_GROUP)) {
    if (isConfirmedPinyinAnnotation(match[1]!, match[2]!)) return true
  }
  return false
}

/** Remove confirmed inline pinyin annotations for pinyin-free reading practice without altering other text. */
export function stripConfirmedChinesePinyin(markdown: string): string {
  return markdown.replace(PINYIN_GROUP, (full, hanRun: string, rawPinyin: string) => {
    const parsed = isConfirmedPinyinAnnotation(hanRun, rawPinyin)
    return parsed ? hanRun : full
  })
}

/** Render confirmed Chinese lines with deterministic `<ruby>` pinyin above characters while preserving headings and textbook images. */
export function ChineseRubyText({ text, showPinyin, resolveImage }: { text: string; showPinyin: boolean; resolveImage?: (path: string) => string | undefined }) {
  const lines = text.split(/\r?\n/u)
  function renderInline(line: string, lineIndex: number): ReactNode[] {
    const nodes: ReactNode[] = []
    let cursor = 0
    for (const match of line.matchAll(PINYIN_GROUP)) {
      const start = match.index ?? 0
      const parsed = isConfirmedPinyinAnnotation(match[1]!, match[2]!)
      if (!parsed) continue
      if (start > cursor) nodes.push(line.slice(cursor, start))
      if (parsed.prefix) nodes.push(parsed.prefix)
      if (showPinyin) {
        parsed.chars.forEach((char, idx) => {
          nodes.push(<ruby key={`${lineIndex}:${start}:${idx}`}>{char}<rt>{parsed.syllables[idx]}</rt></ruby>)
        })
      } else {
        nodes.push(parsed.chars.join(''))
      }
      cursor = start + match[0].length
    }
    if (cursor < line.length) nodes.push(line.slice(cursor))
    return nodes
  }
  return <div>
    {lines.map((line, lineIndex) => {
      const trimmed = line.trim()
      if (!trimmed) return <br key={lineIndex} />
      const imgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/u)
      if (imgMatch) {
        const src = resolveImage?.(imgMatch[2]!.trim())
        return src
          ? <p key={lineIndex}><img src={src} alt={imgMatch[1] || ''} style={{ maxWidth: '100%', height: 'auto' }} /></p>
          : <p key={lineIndex}>{imgMatch[1] || imgMatch[2]}</p>
      }
      const heading = trimmed.match(/^(#{1,3})\s+(.+)$/u)
      if (heading) {
        const level = heading[1]!.length
        const content = renderInline(heading[2]!, lineIndex)
        if (level === 1) return <h2 key={lineIndex}>{content}</h2>
        if (level === 2) return <h3 key={lineIndex}>{content}</h3>
        return <h4 key={lineIndex}>{content}</h4>
      }
      return <p key={lineIndex}>{renderInline(line, lineIndex)}</p>
    })}
  </div>
}
