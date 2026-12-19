/** Deterministic Markdown/TXT reading file parser, 5-genre balance analysis, and grade-tiered book-chat prompts. */
import type { ReadingEntry } from '../cadence/schema.ts'
import { READING_GENRES, type ReadingGenre, type ReadingGenreBalance } from './schema.ts'

/** Count readable Chinese characters (falling back to non-whitespace length for mixed/Latin text). */
export function countReadingChars(text: string): number {
  const han = text.match(/[\p{Script=Han}]/gu)?.length ?? 0
  return han > 0 ? han : text.replace(/\s+/gu, '').length
}

/** Parsed candidate passage ready to persist in the private reading library. */
export interface ParsedImportPassage {
  title: string
  content: string
  chars: number
  sourceLabel: string
}

/** Strip extension and clean filename into a fallback passage title. */
function titleFromFilename(filename: string): string {
  return filename.replace(/^.*[\\/]/u, '').replace(/\.(?:md|markdown|txt)$/iu, '').trim() || '导入短文'
}

/** Parse one uploaded Markdown or plain-text file into one or multiple reading passages.
 * Splits multi-story collections separated by `## ` headings when at least 2 sections have >= 60 readable chars.
 */
export function parseImportedReadingFile(filename: string, rawText: string): ParsedImportPassage[] {
  const cleaned = rawText.replace(/\r\n?/gu, '\n').replace(/^﻿/u, '').trim()
  if (!cleaned) return []
  const sourceLabel = filename.replace(/^.*[\\/]/u, '').slice(0, 200)

  // Check if the document is a multi-passage collection using `## Heading` sections
  const sections = cleaned.split(/\n(?=##\s+)/u)
  const h2Sections = sections.filter(s => /^##\s+[^\n]+/u.test(s.trim()))
  if (h2Sections.length >= 2) {
    const parsed: ParsedImportPassage[] = []
    for (const sec of h2Sections) {
      const m = /^##\s+([^\n]+)\n+([\s\S]*)$/u.exec(sec.trim())
      if (!m) continue
      const title = m[1]!.trim().slice(0, 200)
      const body = m[2]!.trim().slice(0, 20_000)
      const chars = countReadingChars(body)
      if (title && chars >= 40) {
        parsed.push({ title, content: body, chars, sourceLabel })
      }
    }
    if (parsed.length >= 2) return parsed.slice(0, 50)
  }

  // Otherwise treat the whole file as a single passage
  let title = titleFromFilename(filename)
  let body = cleaned
  const h1 = /^#\s+([^\n]+)\n+([\s\S]*)$/u.exec(cleaned)
  if (h1?.[1] && h1[2]?.trim()) {
    title = h1[1].trim().slice(0, 200)
    body = h1[2].trim()
  }
  body = body.slice(0, 20_000)
  const chars = Math.max(1, countReadingChars(body))
  return [{ title: title.slice(0, 200), content: body, chars, sourceLabel }]
}

/** Map a legacy ReadingEntry category into one of the five balanced reading genres. */
export function categoryToGenre(category: ReadingEntry['category'], title = ''): ReadingGenre {
  if (category === 'science') return 'science'
  if (category === 'poem') return 'poem'
  if (category === 'story') return /寓言|成语|历史|神话|画蛇添足|坐井观天/u.test(title) ? 'fable' : 'story'
  if (category === 'workbook') {
    if (/科普|资料袋|雪为什么|植物传播|太阳|彩虹|蜗牛|鸟岛/u.test(title)) return 'science'
    if (/诗|沁园春|咏梅|儿歌/u.test(title)) return 'poem'
    if (/寓言|画蛇添足|甘罗|刘胡兰|王二小|张衡|彭总/u.test(title)) return 'fable'
    return 'story'
  }
  if (/百科|地理|科学|自然|校车|昆虫|十万个为什么/u.test(title)) return 'science'
  if (/寓言|成语|神话|历史/u.test(title)) return 'fable'
  if (/古诗|诗词|童谣|儿歌/u.test(title)) return 'poem'
  if (/地图|图鉴|说明书|指南|新闻/u.test(title)) return 'info'
  return 'story'
}

/** Compute counts across all five genres and select the genre most needing balance. */
export function computeGenreBalance(entries: readonly Pick<ReadingEntry, 'category' | 'title'>[], explicitGenres: readonly ReadingGenre[] = []): ReadingGenreBalance {
  const counts: Record<ReadingGenre, number> = { story: 0, science: 0, fable: 0, poem: 0, info: 0 }
  for (const entry of entries) counts[categoryToGenre(entry.category, entry.title)] += 1
  for (const g of explicitGenres) counts[g] += 1
  // Break ties in favor of non-fiction / fable / poem to gently broaden children who mainly read stories
  const tieOrder: readonly ReadingGenre[] = ['science', 'fable', 'poem', 'info', 'story']
  let leastReadGenre: ReadingGenre = tieOrder[0]!
  let minCount = counts[leastReadGenre]
  for (const g of tieOrder.slice(1)) {
    if (counts[g] < minCount) {
      minCount = counts[g]
      leastReadGenre = g
    }
  }
  // Ensure every genre key exists
  for (const g of READING_GENRES) counts[g] = counts[g] ?? 0
  return { counts, leastReadGenre }
}

const GENRE_ZH: Record<ReadingGenre, string> = {
  story: '童话／生活故事',
  science: '科普／自然科学短文',
  fable: '寓言／历史小故事',
  poem: '古诗／儿童诗',
  info: '实用信息／图表百科短文',
}

function gradeBandFor(gradeText?: string): 'low' | 'mid' | 'high' {
  if (!gradeText) return 'low'
  if (/[五六56]年级/u.test(gradeText)) return 'high'
  if (/[三四34]年级/u.test(gradeText)) return 'mid'
  return 'low'
}

/** Build a grade-tiered 2-minute book/passage chat prompt that avoids exam-style drilling and collects good phrases. */
export function buildBookChatPrompt(
  title: string,
  genre: ReadingGenre,
  gradeText?: string,
  progress?: string | { currentPage: number; totalPages: number },
): string {
  const band = gradeBandFor(gradeText)
  const hintText = typeof progress === 'string'
    ? progress
    : progress
      ? `读到第 ${progress.currentPage}/${progress.totalPages} 页`
      : ''
  const where = hintText ? `（${hintText}）` : ''
  if (band === 'low') {
    return `我刚读完${GENRE_ZH[genre]}《${title}》${where}。请用温柔鼓励的一二年级口吻和我聊 2 分钟（不要出枯燥试卷题）：先请我用自己的话讲讲发生了什么，再问我最喜欢里面的人物或有趣的地方；最后帮我从刚才的聊天里提炼 1–2 个好词或好句，方便我收进语文字词本。`
  }
  if (band === 'mid') {
    return `我刚读完${GENRE_ZH[genre]}《${title}》${where}。请按三四年级语文阅读思路和我轻松聊书：围绕「起因—经过—结果」和人物特点提 2 个启发问题，等我回答后再帮我提炼 2 个值得积累的好词好句或写作小妙招。`
  }
  return `我刚读完${GENRE_ZH[genre]}《${title}》${where}。请按五六年级阅读深度和我交流：提 2 个关于文章主旨、人物心理或写法亮点的开放问题，等我表达观点后再帮我梳理可复用的表达素材。`
}

/** Build a grade-tiered prompt to generate one short passage targeting an under-read genre. */
export function buildGenreReadingPrompt(genre: ReadingGenre, gradeText?: string): string {
  const band = gradeBandFor(gradeText)
  const length = band === 'low' ? '300–450 字、重点难字带拼音' : band === 'mid' ? '500–700 字' : '700–900 字'
  return `我最近「${GENRE_ZH[genre]}」读得比较少。请按我的年级为我精选或创作 1 篇生动有趣、有文学味（不要说教）的${GENRE_ZH[genre]}，篇幅约${length}；读完后用聊书的方式问我 2 个由浅入深的小问题，再帮我挑出 3 个值得积累的好词。`
}
