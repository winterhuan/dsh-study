/** Unit tests for the extracurricular reading shelf, Markdown/TXT batch importer, 5-genre balance, and grade-tiered chat prompts. */
import { describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import {
  buildBookChatPrompt,
  buildGenreReadingPrompt,
  computeGenreBalance,
  parseImportedReadingFile,
} from '../../src/student/reading/parse.ts'
import { recommendBooksForGrade } from '../../src/student/reading/catalog.ts'
import { deriveChineseReading } from '../../src/student/cadence/disciplines.ts'

describe('reading parser, catalog & genre balance', () => {
  it('parses single Markdown/TXT files and auto-splits multi-story ## collections', () => {
    const single = parseImportedReadingFile('spring.md', '# 春天的风\n\n春风轻轻吹过小河，柳树发芽了，燕子从南方飞回来了。')
    expect(single).toHaveLength(1)
    expect(single[0]!.title).toBe('春天的风')
    expect(single[0]!.chars).toBeGreaterThan(15)

    const multi = parseImportedReadingFile('fables.md', [
      '# 睡前寓言集',
      '',
      '## 坐井观天',
      '青蛙坐在井里，小鸟飞来落在井沿上。青蛙说天不过井口那么大，小鸟说天无边无际，大得很哪！青蛙不信，跳出井口一看，果然天空宽广极了。',
      '',
      '## 刻舟求剑',
      '楚国有个渡江的人，他的剑从船上掉进了江里。他急忙在船边刻了个记号，说这是我的剑掉下去的地方。船靠岸了，他从刻记号的地方下水找剑，当然找不到了。',
    ].join('\n'))
    expect(multi).toHaveLength(2)
    expect(multi.map(p => p.title)).toEqual(['坐井观天', '刻舟求剑'])
    expect(multi[0]!.sourceLabel).toBe('fables.md')
  })

  it('sorts curated Happy Reading Bar recommendations by learner grade', () => {
    const g2 = recommendBooksForGrade('二年级下册')
    expect(g2[0]!.gradeMin).toBeLessThanOrEqual(2)
    expect(g2[0]!.gradeMax).toBeGreaterThanOrEqual(2)

    const g5 = recommendBooksForGrade('五年级上册')
    expect(g5[0]!.gradeMin).toBeLessThanOrEqual(5)
    expect(g5[0]!.gradeMax).toBeGreaterThanOrEqual(5)
  })

  it('detects reading genre imbalance and adapts book chat prompts by grade band', () => {
    const balance = computeGenreBalance([
      { category: 'story', title: '小鲤鱼跳龙门' },
      { category: 'story', title: '孤独的小螃蟹' },
      { category: 'poem', title: '咏柳' },
    ], ['story'])
    expect(balance.counts.story).toBe(3)
    expect(balance.counts.poem).toBe(1)
    expect(balance.counts.science).toBe(0)
    expect(balance.leastReadGenre).toBe('science')

    const lowPrompt = buildBookChatPrompt('小鲤鱼跳龙门', 'story', '二年级', { currentPage: 20, totalPages: 96 })
    expect(lowPrompt).toContain('一二年级')
    expect(lowPrompt).toContain('第 20/96 页')
    expect(lowPrompt).toContain('语文字词本')

    const midPrompt = buildBookChatPrompt('安徒生童话', 'story', '四年级')
    expect(midPrompt).toContain('三四年级')

    const highPrompt = buildBookChatPrompt('西游记', 'story', '六年级')
    expect(highPrompt).toContain('五六年级')

    const missingPrompt = buildGenreReadingPrompt('science', '二年级')
    expect(missingPrompt).toContain('科普')
    expect(missingPrompt).toContain('拼音')
  })
})

describe('ReadingStore & ChineseReadingSummary integration', () => {
  it('persists shelf books, computes incremental pages, imports passages with dedup, and feeds ChineseReadingSummary', () => {
    const dir = mkdtempSync(join(tmpdir(), 'study-reading-'))
    const store = new StudentRecordStore(join(dir, 'records.sqlite'), dir)
    const owner = JSON.stringify(store.courseOwner())
    try {
      const added = store.reading.addBook(owner, {
        title: '小鲤鱼跳龙门',
        author: '金近',
        genre: 'story',
        totalPages: 96,
        currentPage: 10,
        catalogId: 'kl-g2a-1',
      })
      // Deduplicates identical catalog book
      const dup = store.reading.addBook(owner, {
        title: '小鲤鱼跳龙门',
        genre: 'story',
        totalPages: 96,
        catalogId: 'kl-g2a-1',
      })
      expect(dup.id).toBe(added.id)

      const prog = store.reading.updateBookProgress(owner, added.id, 30)
      expect(prog.deltaPages).toBe(20)
      expect(prog.book.status).toBe('reading')

      const done = store.reading.updateBookProgress(owner, added.id, 96)
      expect(done.deltaPages).toBe(66)
      expect(done.book.status).toBe('finished')
      expect(done.book.finishedAt).not.toBeNull()

      const parsed = parseImportedReadingFile('science.md', '# 为什么树叶秋天会变黄\n\n秋天天气转凉，树叶里的叶绿素慢慢减少，原本藏在里面的黄色素就露出来啦。')
      const imported = store.reading.importPassages(owner, 'science', parsed)
      expect(imported).toHaveLength(1)
      // Re-importing same passage is deduplicated
      expect(store.reading.importPassages(owner, 'science', parsed)).toHaveLength(0)

      const readPassage = store.reading.markPassageRead(owner, imported[0]!.id)
      expect(readPassage.readCount).toBe(1)

      const now = new Date('2026-12-19T19:00:00').getTime()
      const summary = deriveChineseReading([], [], [], now, store.reading.listBooks(owner), store.reading.listPassages(owner))
      expect(summary.booksFinished).toBe(1)
      expect(summary.booksReading).toBe(0)
      expect(summary.libraryPassageCount).toBe(1)
      expect(summary.genreCounts.story).toBe(1)
      expect(summary.genreCounts.science).toBe(1)
      expect(summary.leastReadGenre).toBe('fable')
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })
})
