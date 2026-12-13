import { describe, expect, it } from 'vitest'
import { chineseGradeDefaults, parseChineseGrade } from '../../src/student/chinese-wordbook/grade-band.ts'
import { findLookalikeGroup, lookupHanziInfo, parsePolyphoneReadings } from '../../src/student/chinese-wordbook/hanzi-info.ts'
import { buildChineseDictationDraft } from '../../src/student/exams/chinese-dictation.ts'
import { examVersionSchema } from '../../src/student/exams/schema.ts'
import { scoreExamAnswer } from '../../src/student/exams/scoring.ts'
import { buildRecitationSlots, maskChineseRecitation } from '../../src/student/tutoring/recitation.ts'
import { deriveWritingPortfolio } from '../../src/student/tutoring/writing-archive.ts'
import type { Mistake } from '../../src/student/mistakes/schema.ts'
import type { LearningEvidence } from '../../src/student/profile/schema.ts'
import type { StudentSessionId } from '../../src/student/types.ts'

const digest = 'a'.repeat(64)
const indexDigest = 'b'.repeat(64)
const concept = { bookId: 'zh-book', indexSha256: indexDigest, lessonId: 'l1', conceptId: 'c1', conceptTitle: '静夜思', pageId: 'p1', contentSha256: digest }

describe('Grade-aware Chinese adaptation', () => {
  it('parses configured grades across formats and adapts defaults as grade advances', () => {
    expect(parseChineseGrade('一年级上册')).toEqual({ grade: 1, band: 'lower' })
    expect(parseChineseGrade('六三制 · 二年级下')).toEqual({ grade: 2, band: 'lower' })
    expect(parseChineseGrade('3年级')).toEqual({ grade: 3, band: 'middle' })
    expect(parseChineseGrade('Grade 5')).toEqual({ grade: 5, band: 'upper' })
    expect(parseChineseGrade('')).toEqual({ grade: null, band: 'unknown' })

    const lower = chineseGradeDefaults('二年级下')
    expect(lower.defaultDictationStyle).toBe('pinyin-tianzi')
    expect(lower.defaultSpaciousLayout).toBe(true)
    expect(lower.defaultShowRubyPinyin).toBe(true)
    expect(lower.defaultWordbookReviewMode).toBe('recognize')
    expect(lower.dictationRepeats).toBe(3)
    expect(lower.dictationSlowSpeed).toBe(true)

    const middle = chineseGradeDefaults('四年级上')
    expect(middle.defaultDictationStyle).toBe('tianzi')
    expect(middle.defaultShowRubyPinyin).toBe(false)
    expect(middle.defaultWordbookReviewMode).toBe('dictate')
    expect(middle.defaultRecitationScope).toBe('whole')

    const upper = chineseGradeDefaults('六年级下')
    expect(upper.defaultDictationStyle).toBe('recitation-lines')
    expect(upper.defaultWordbookReviewMode).toBe('sentence')
    expect(upper.dictationPauseSeconds).toBe(5)
  })
})

describe('Chinese mistake retest sheet, passage groups and short-answer scoring', () => {
  it('builds deterministic mistake retest dictation/recitation sheets without model calls', () => {
    const mistakes: Mistake[] = [
      {
        id: 'm1', batchId: 'b1', number: '1', stem: '听写：床前明月光', answer: '明曰', reference: '明月',
        note: '月写成曰', judgment: 'wrong', grading: 'parent', confirmed: true, errorTags: ['typo'],
        regions: [{ pageId: 'p1', x: 0, y: 0, width: 1, height: 1 }], links: [],
      },
      {
        id: 'm2', batchId: 'b1', number: '2', stem: '默写诗句', answer: '举头忘明月', reference: '举头望明月，低头思故乡。',
        note: '望写成忘', judgment: 'wrong', grading: 'parent', confirmed: true, errorTags: ['recitation'],
        regions: [{ pageId: 'p1', x: 0, y: 0, width: 1, height: 1 }], links: [],
      },
    ]
    const draft = buildChineseDictationDraft({
      requestId: 'req-m', paperId: 'paper-m', title: '本周错字复听卷', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest,
      source: 'mistakes', style: 'tianzi', firstMode: 'paper', includeAudioPrompt: true, maskMode: 'clue',
      mistakeIds: ['m1', 'm2'], pointsPerQuestion: 50,
    }, { scopeTitle: '错字复听', concept }, { mistakes })

    expect(draft.questions).toHaveLength(2)
    expect(draft.questions[0]!.kind).toBe('dictation')
    expect(draft.questions[0]!.prompt).not.toContain('明月')
    expect(draft.questions[0]!.chineseSheet?.style).toBe('tianzi')
    expect(draft.questions[1]!.kind).toBe('recitation')
    expect(draft.questions[1]!.chineseSheet?.style).toBe('recitation-lines')
  })

  it('validates shared reading passages and keeps short-answer questions pending for parent review', () => {
    const version = examVersionSchema.parse({
      paperId: 'p-read', title: '课内阅读测验', subject: 'chinese', bookId: 'zh-book', firstMode: 'online', scopeTitle: '静夜思',
      rules: { kind: 'exam', feedback: 'after-submit', timeLimitMinutes: null, hintsAllowed: false },
      passages: [{ id: 'pas-1', title: '静夜思选段', content: '床前明月光，疑是地上霜。举头望明月，低头思故乡。' }],
      questions: [
        {
          id: 'q1', kind: 'short-answer', passageId: 'pas-1', prompt: '诗人抬头看到明月，想到了什么？请结合诗句回答。', options: [],
          maxPoints: 10, acceptedAnswers: ['思念故乡'], hint: '回到最后一句找关键词', rubric: '结合原文并点出思乡之情',
          rubricSteps: [{ label: '结合原文关键句', points: 4 }, { label: '说出思念故乡的情感', points: 6 }],
          concepts: [concept],
        },
      ],
      totalPoints: 10,
    })
    expect(version.passages).toHaveLength(1)
    const scored = scoreExamAnswer(version.questions[0]!, '诗人想到了故乡')
    expect(scored.status).toBe('pending')
    expect(scored.score).toBeNull()
  })
})

describe('Offline hanzi info, keyword recitation masking and writing portfolio', () => {
  it('provides offline stroke/lookalike/polyphone metadata and honestly returns undefined for unindexed characters', () => {
    expect(lookupHanziInfo('明')).toMatchObject({ radical: '日', structure: '左右结构', strokes: 8 })
    expect(lookupHanziInfo('龘')).toBeUndefined()
    expect(findLookalikeGroup('晴')?.chars).toContain('清')
    expect(parsePolyphoneReadings('cáng / zàng', 'cáng（躲藏）/ zàng（宝藏）')).toEqual([
      { pinyin: 'cáng', examples: '躲藏' },
      { pinyin: 'zàng', examples: '宝藏' },
    ])
  })

  it('masks trailing keywords per clause and builds peekable slots', () => {
    const masked = maskChineseRecitation('床前明月光，疑是地上霜。', 'keywords')
    expect(masked).toBe('床前明□□，疑是地□□。')
    const slots = buildRecitationSlots('床前明月光，疑是地上霜。', 'keywords')
    expect(slots.filter(slot => slot.masked).map(slot => slot.char)).toEqual(['月', '光', '上', '霜'])
  })

  it('derives read-only first-draft to latest-revision Chinese writing portfolio entries', () => {
    const sid = 's-write' as StudentSessionId
    const ev: LearningEvidence[] = [
      {
        id: 'e1', at: 1000, sessionId: sid, title: '写话伴学 · 春天来了', question: '初稿', answer: '春天来了，花开了。', feedback: '可以写写花的颜色。',
        recording: false, source: 'conversation', outcome: 'unknown', hint: 'independent',
        selection: { kind: 'writing', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest },
      },
      {
        id: 'e2', at: 2000, sessionId: sid, title: '写话伴学 · 春天来了', question: '修改稿', answer: '春天来了，粉红的桃花露出了笑脸。', feedback: '细节很生动！',
        recording: false, source: 'conversation', outcome: 'unknown', hint: 'assisted',
        selection: { kind: 'writing', bookId: 'zh-book', lessonId: 'l1', indexSha256: indexDigest },
      },
    ]
    const portfolio = deriveWritingPortfolio(ev, new Set(['zh-book']))
    expect(portfolio).toHaveLength(1)
    expect(portfolio[0]).toMatchObject({
      draftCount: 2,
      firstDraft: '春天来了，花开了。',
      latestDraft: '春天来了，粉红的桃花露出了笑脸。',
    })
  })
})
