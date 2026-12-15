import { describe, expect, it } from 'vitest'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { diffLearnerText, hasChineseText, tokenizeLearnerText } from '../../src/student/client/text-diff.ts'
import { maskChineseRecitation, splitChinesePassages } from '../../src/student/tutoring/recitation.ts'
import { extractChineseWordsFromMarkdown } from '../../src/student/chinese-wordbook/extract.ts'
import { inferChineseWordCategory, normalizeChineseTerm, validChineseTerm } from '../../src/student/chinese-wordbook/schema.ts'
import { chineseWordReviewStates, selectChineseDailyReviewBatch } from '../../src/student/chinese-wordbook/review-state.ts'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { scoreExamAnswer } from '../../src/student/exams/scoring.ts'
import { CHINESE_ERROR_TAGS, ENGLISH_ERROR_TAGS, mistakeSchema } from '../../src/student/mistakes/schema.ts'
import { tutoringSelectionSchema } from '../../src/student/tutoring/schema.ts'
import { tutoringAnswerSchema } from '../../src/student/tutoring/answer.ts'
import type { LearningEvidence } from '../../src/student/profile/schema.ts'
import type { StudentSessionId } from '../../src/student/types.ts'

const digest = 'a'.repeat(64)
const indexDigest = 'b'.repeat(64)
const source = { bookId: 'zh-book', pageId: 'p1', lessonId: 'l1', contentSha256: digest, indexSha256: indexDigest, sentence: '床前明月光，疑是地上霜。' }

describe('Chinese baseline diff, masking, segmentation and punctuation scoring', () => {
  it('diffs Chinese character-by-character while keeping English words whole', () => {
    expect(hasChineseText('床前明月光')).toBe(true)
    expect(hasChineseText('hello world')).toBe(false)
    expect(tokenizeLearnerText('苹果apple123！')).toEqual(['苹', '果', 'apple123', '!'])

    const parts = diffLearnerText('床前明月光', '床前明月广')
    expect(parts).toEqual([
      { value: '床前明月' },
      { value: '光', removed: true },
      { value: '广', added: true },
    ])

    const ignored = diffLearnerText('床前明月光，疑是地上霜。', '床前明月光疑是地上霜', { ignorePunctuation: true })
    expect(ignored.every(part => !part.added && !part.removed)).toBe(true)
  })

  it('applies three-tier Chinese recitation masks and strips supplementary sections', () => {
    expect(maskChineseRecitation('床前明月光，疑是地上霜。', 'full')).toBe('床前明月光，疑是地上霜。')
    expect(maskChineseRecitation('床前明月光，疑是地上霜。', 'clue')).toBe('床前□□□，疑是□□□。')
    expect(maskChineseRecitation('静夜思，好。', 'clue')).toBe('静□□，好。')
    expect(maskChineseRecitation('床前明月光，疑是地上霜。', 'blind')).toBe('□□□□□，□□□□□。')

    const segments = splitChinesePassages([
      '# 静夜思\n\n床前明月光，疑是地上霜。\n举头望明月，低头思故乡。\n\n![插图](asset:1)\n\n## 识字表\n静 夜 思 床 光\n\n## 课后练习\n1. 背诵这首古诗。\n---\n印刷页码：12',
    ])
    expect(segments.map(item => item.text)).toEqual([
      '静夜思',
      '床前明月光，疑是地上霜。',
      '举头望明月，低头思故乡。',
    ])
  })

  it('ignores full-width Chinese punctuation when enabled in exam answer rules', () => {
    const question = {
      id: 'q1', kind: 'fill' as const, prompt: '默写诗句', options: [], maxPoints: 10,
      acceptedAnswers: ['床前明月光，疑是地上霜。'], hint: '', normalizeSpaces: true, caseSensitive: false,
      answerRules: { caseSensitive: false, ignoreSpaces: true, ignorePunctuation: true, ignoreHyphen: false, contractionInsensitive: false },
      rubric: '核对字形', concepts: [{ bookId: 'zh-book', indexSha256: indexDigest, lessonId: 'l1', conceptId: 'c1', conceptTitle: '静夜思' }],
    }
    expect(scoreExamAnswer(question, '床前明月光, 疑是地上霜').status).toBe('correct')
    expect(scoreExamAnswer(question, '床前明月广，疑是地上霜。').status).toBe('incorrect')
  })
})

describe('Chinese wordbook extraction, isolated storage and review states', () => {
  it('extracts five categories conservatively from structured Chinese textbook Markdown', () => {
    const md = [
      '# 春天来了',
      '小草从地下探出头来，那是春天的眉毛（méi mao）吧？',
      '## 识字表',
      '探 芽 嫩',
      '## 写字表',
      '冲（chōng） 寻（xún）',
      '## 词语表',
      '春天、寻找、姑娘',
      '## 多音字',
      '藏：cáng（躲藏）/ zàng（宝藏）',
      '## 日积月累',
      '- 野火烧不尽，春风吹又生。',
    ].join('\n')
    const extracted = extractChineseWordsFromMarkdown(md, source)
    expect(extracted.find(item => item.term === '探')?.category).toBe('char-read')
    expect(extracted.find(item => item.term === '冲')).toMatchObject({ category: 'char-write', pinyin: 'chōng' })
    expect(extracted.find(item => item.term === '寻找')?.category).toBe('word')
    expect(extracted.find(item => item.term === '眉毛')).toMatchObject({ category: 'word', pinyin: 'méi mao' })
    expect(extracted.find(item => item.term === '藏')).toMatchObject({ category: 'polyphone', pinyin: 'cáng / zàng' })
    expect(extracted.find(item => item.term === '野火烧不尽，春风吹又生。')?.category).toBe('sentence')
  })

  it('validates Chinese terms, infers categories, and stores entries separately from English vocabulary', () => {
    expect(validChineseTerm('春天')).toBe(true)
    expect(validChineseTerm('hello')).toBe(false)
    expect(normalizeChineseTerm('  春　天  ')).toBe('春 天')
    expect(inferChineseWordCategory('春')).toBe('char-write')
    expect(inferChineseWordCategory('春暖花开')).toBe('word')
    expect(inferChineseWordCategory('床前明月光，疑是地上霜。')).toBe('sentence')

    const dir = mkdtempSync(join(tmpdir(), 'study-zh-wordbook-'))
    const store = new StudentRecordStore(join(dir, 'records.sqlite'), dir)
    try {
      const owner = JSON.stringify({ learnerId: 'child', termId: 't1' })
      // Add English entry and Chinese entry to confirm complete table isolation
      store.vocabulary.command(owner, { action: 'add', requestId: 'en-1', term: 'apple', source: { ...source, bookId: 'en-book' } }, 100)
      const added = store.chineseWordbook.command(owner, { action: 'add', requestId: 'zh-1', term: '寻找', category: 'word', pinyin: 'xún zhǎo', source }, 200)
      expect(added.entry?.revision).toBe(1)
      expect(store.vocabulary.count(owner)).toBe(1)
      expect(store.chineseWordbook.count(owner)).toBe(1)

      // Idempotent retry returns original receipt; conflicting payload rejects
      const retried = store.chineseWordbook.command(owner, { action: 'add', requestId: 'zh-1', term: '寻找', category: 'word', pinyin: 'xún zhǎo', source }, 300)
      expect(retried.entry?.id).toBe(added.entry?.id)
      expect(() => store.chineseWordbook.command(owner, { action: 'add', requestId: 'zh-1', term: '春天', category: 'word', source }, 300)).toThrow(/不同/)

      // Deduplicates same (category, normalized) by appending new source; allows same term under different category
      const merged = store.chineseWordbook.command(owner, { action: 'add', requestId: 'zh-2', term: '寻找', category: 'word', meaning: '找寻', source: { ...source, pageId: 'p2' } }, 400)
      expect(merged.entry?.sources).toHaveLength(2)
      expect(merged.entry?.meaning).toBe('找寻')
      expect(merged.entry?.revision).toBe(2)

      const charEntry = store.chineseWordbook.command(owner, { action: 'add', requestId: 'zh-3', term: '找', category: 'char-write', source }, 450)
      expect(store.chineseWordbook.count(owner)).toBe(2)

      // Optimistic revision check and permanent delete
      expect(() => store.chineseWordbook.command(owner, { action: 'update', requestId: 'zh-4', id: merged.entry!.id, revision: 1, meaning: 'stale' }, 500)).toThrow(/已更新/)
      const updated = store.chineseWordbook.command(owner, { action: 'update', requestId: 'zh-5', id: merged.entry!.id, revision: 2, meaning: '仔细找寻' }, 550)
      expect(updated.entry?.revision).toBe(3)
      store.chineseWordbook.command(owner, { action: 'remove', requestId: 'zh-6', id: charEntry.entry!.id, revision: 1 }, 600)
      expect(store.chineseWordbook.count(owner)).toBe(1)

      // Deterministic review states and daily batch selection
      const entry = updated.entry!
      const evidence: LearningEvidence[] = [{
        id: 'ev-1', at: 1000, sessionId: 's1' as StudentSessionId, title: '语文字词复习',
        question: '请听写：寻找', answer: '寻早', feedback: '注意找字', recording: false,
        source: 'conversation', outcome: 'incorrect', hint: 'independent',
        selection: { kind: 'chinese-wordbook', bookId: source.bookId, lessonId: source.lessonId, indexSha256: indexDigest, entryIds: [entry.id], mode: 'dictate' },
      }]
      const states = chineseWordReviewStates([entry], evidence, 2000)
      expect(states[entry.id]).toBe('weak')
      const batch = selectChineseDailyReviewBatch([entry], states, () => true)
      expect(batch?.entryIds).toEqual([entry.id])
    } finally {
      store.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('validates Chinese mistake tags, recitation/writing selections and recitation answers', () => {
    expect(CHINESE_ERROR_TAGS).toHaveLength(7)
    expect(ENGLISH_ERROR_TAGS).toHaveLength(5)
    const parsedMistake = mistakeSchema.parse({
      id: 'm1', batchId: 'b1', number: '1', stem: '看拼音写词语', answer: '寻早', reference: '寻找', note: '',
      judgment: 'wrong', grading: 'parent', confirmed: true, errorTags: ['typo', 'pinyin'],
      regions: [{ pageId: 'p1', x: 0, y: 0, width: 0.5, height: 0.5 }], links: [],
    })
    expect(parsedMistake.errorTags).toEqual(['typo', 'pinyin'])

    expect(tutoringSelectionSchema.parse({ kind: 'recitation', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest }).kind).toBe('recitation')
    expect(tutoringSelectionSchema.parse({ kind: 'writing', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest }).kind).toBe('writing')
    expect(tutoringSelectionSchema.parse({ kind: 'chinese-wordbook', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest, entryIds: ['e1'], mode: 'dictate' }).kind).toBe('chinese-wordbook')
    expect(tutoringAnswerSchema.parse({ source: { kind: 'recitation', requestId: 'r1', segmentId: 'seg-1', contentSha256: digest }, answer: '床前明月光' }).source.kind).toBe('recitation')
  })
})
