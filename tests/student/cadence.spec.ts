import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { SessionId } from '@deepseek-ai/dsh-session/types'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { calendarWindows, deriveCadenceView, deriveRetention, recommendCadencePeriod } from '../../src/student/cadence/derive.ts'
import { deriveChineseReading, deriveEnglishStreak, deriveMathMastery } from '../../src/student/cadence/disciplines.ts'
import { cadenceSources } from '../../src/student/cadence/sources.ts'
import { buildCadenceReviewPaper } from '../../src/student/cadence/paper.ts'
import { learningTopics } from '../../src/student/profile/derive.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import type { LearningEvidence } from '../../src/student/profile/schema.ts'
import type { Capture, Mistake } from '../../src/student/mistakes/schema.ts'
import type { Workbook, WorkbookPage } from '../../src/student/workbooks/schema.ts'

const DAY = 86_400_000
const HASH = 'a'.repeat(64)
const dirs: string[] = []

afterEach(() => {
  while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true })
})

function tempStore(): StudentRecordStore {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-study-cadence-'))
  dirs.push(dir)
  return new StudentRecordStore(join(dir, 'records.sqlite'), dir)
}

function sampleBook(subject: 'math' | 'chinese' | 'english' = 'math'): KnowledgeBook {
  const bookId = `book-${subject}`
  return {
    book: { id: bookId, title: subject === 'math' ? '二年级数学' : subject === 'chinese' ? '二年级语文' : '二年级英语', subject, expectedPages: 10, revision: 1, enabled: true, createdAt: 1, confirmedAt: 2 },
    indexState: 'current',
    pages: [
      { id: `${bookId}-p1`, bookId, position: 1, printedPage: '1', status: 'confirmed', revision: 1, excluded: false, hasContent: true, contentSha256: HASH, assetCount: 0 },
      { id: `${bookId}-p2`, bookId, position: 2, printedPage: '2', status: 'confirmed', revision: 1, excluded: false, hasContent: true, contentSha256: HASH, assetCount: 0 },
    ],
    index: {
      version: 1,
      lessons: [
        { id: `${bookId}-l1`, unit: '第一单元', title: '1.1 不退位减法', pageIds: [`${bookId}-p1`], supplemental: false },
        { id: `${bookId}-l2`, unit: '第一单元', title: '1.2 退位减法', pageIds: [`${bookId}-p2`], supplemental: false },
      ],
      concepts: [
        { id: `${bookId}-c1`, name: '两位数减法', foundation: '十以内减法', definition: '相同数位对齐相减', example: '35-3=32', related: [], sources: [{ lessonId: `${bookId}-l1`, pageId: `${bookId}-p1` }] },
        { id: `${bookId}-c2`, name: '退位减法', foundation: '两位数减法', definition: '个位不够减向十位借一', example: '42-8=34', related: [], sources: [{ lessonId: `${bookId}-l2`, pageId: `${bookId}-p2` }] },
      ],
      review: { candidateSha256: HASH, reviewedAt: 3, model: 'jev-1.14.0', scores: { coverage: 0.95 } },
    },
  }
}

function ev(id: string, at: number, bookId: string, lessonId: string, question: string, outcome: LearningEvidence['outcome'] = 'correct', hint: LearningEvidence['hint'] = 'independent'): LearningEvidence {
  return {
    id, at, sessionId: SessionId('s1'), title: '1.1 不退位减法', question, answer: '32', feedback: '', recording: false,
    source: 'practice', outcome, hint,
    selection: { kind: 'passage', bookId, lessonId, indexSha256: HASH },
  }
}

describe('three-tier spaced retention & cadence windows', () => {
  it('progresses through new -> daily (1d) -> weekly (7d) -> monthly (30d) tiers', () => {
    const now = new Date(2026, 11, 18, 20, 0, 0).getTime()
    expect(deriveRetention([], now)).toEqual({ stage: 'new', due: false, latestIndependentCorrectAt: null })

    const wrong = deriveRetention([ev('e1', now - 3600_000, 'book-math', 'book-math-l1', 'Q1', 'incorrect', 'independent')], now)
    expect(wrong.stage).toBe('new')
    expect(wrong.due).toBe(true)

    const single = ev('e2', now - 3600_000, 'book-math', 'book-math-l1', 'Q1')
    expect(deriveRetention([single], now)).toMatchObject({ stage: 'daily', due: false })
    expect(deriveRetention([single], now + 1.1 * DAY)).toMatchObject({ stage: 'daily', due: true })

    const weeklyRows = [
      ev('e3', now - 2 * DAY, 'book-math', 'book-math-l1', 'Q1'),
      ev('e4', now - 0.5 * DAY, 'book-math', 'book-math-l1', 'Q2'),
    ]
    expect(deriveRetention(weeklyRows, now)).toMatchObject({ stage: 'weekly', due: false })
    expect(deriveRetention(weeklyRows, now + 7 * DAY)).toMatchObject({ stage: 'weekly', due: true })

    const monthlyRows = [
      ev('e5', now - 10 * DAY, 'book-math', 'book-math-l1', 'Q1'),
      ev('e6', now - 5 * DAY, 'book-math', 'book-math-l1', 'Q2'),
      ev('e7', now - 1 * DAY, 'book-math', 'book-math-l1', 'Q3'),
    ]
    expect(deriveRetention(monthlyRows, now)).toMatchObject({ stage: 'monthly', due: false })
    expect(deriveRetention(monthlyRows, now + 29.5 * DAY)).toMatchObject({ stage: 'monthly', due: true })
  })

  it('recommends daily on weekdays, weekly on weekends, and monthly in the last 3 days of the month', () => {
    expect(recommendCadencePeriod(new Date(2026, 11, 16, 19, 30).getTime())).toBe('daily')
    expect(recommendCadencePeriod(new Date(2026, 11, 19, 10, 0).getTime())).toBe('weekly')
    expect(recommendCadencePeriod(new Date(2026, 11, 20, 15, 0).getTime())).toBe('weekly')
    expect(recommendCadencePeriod(new Date(2026, 11, 29, 19, 0).getTime())).toBe('monthly')
    expect(recommendCadencePeriod(new Date(2026, 11, 31, 19, 0).getTime())).toBe('monthly')
  })
})

describe('CadenceStore persistence & deriveCadenceView from Study records', () => {
  it('derives daily/weekly/monthly review plans purely from Study evidence, mistakes and workbooks', () => {
    const store = tempStore()
    try {
      const owner = JSON.stringify({ learnerId: 'l1', termId: 't1' })
      const now = new Date(2026, 11, 19, 19, 30, 0).getTime() // Sat Dec 19, 2026
      const wins = calendarWindows(now)

      const ci = store.cadence.setItemDone(owner, 'weekly', wins.weekly.windowKey, 'lesson', 'book-math:book-math-l2', true, now)
      expect(ci.completedLessonKeys).toContain('book-math:book-math-l2')
      store.cadence.recordExamVersion(owner, 'weekly', wins.weekly.windowKey, 'ver_1', now)

      const book = sampleBook('math')
      const evidence: LearningEvidence[] = [
        ev('ev-today', now - 3600_000, 'book-math', 'book-math-l1', '35-3=?', 'correct', 'assisted'),
        ev('ev-old', now - 2 * DAY, 'book-math', 'book-math-l2', '42-8=?', 'incorrect', 'independent'),
      ]
      const topics = learningTopics([book], evidence, now)
      const batch: Capture = { id: 'b1', title: '一课一练 · 第6页', subject: 'math', date: wins.daily.windowKey, closed: true, pages: [] }
      const mistake: Mistake = {
        id: 'm1', batchId: 'b1', number: '2（1）', stem: '54 - 28 = （ ）', answer: '36', reference: '26', note: '忘了退位',
        judgment: 'wrong', errorTags: ['calculation'], grading: 'parent', confirmed: true, regions: [],
        links: [{ bookId: 'book-math', pageId: 'book-math-p2', lessonId: 'book-math-l2', contentSha256: HASH, indexSha256: HASH, label: '数学 · 1.2 退位减法' }],
      }
      const wb: Workbook = { id: 'wb1', bookId: 'book-math', title: '一课一练', subject: 'math', archived: false }
      const wbPage: WorkbookPage = {
        attributions: [{ index: 0, status: 'pending' }, { index: 1, status: 'pending' }],
        id: 'wp1', workbookId: 'wb1', number: 6, revision: 2,
        photos: [{ id: 'ph1', sha256: HASH, mediaType: 'image/jpeg', width: 1000, height: 1400, state: 'received', error: '', requestId: '' }],
        sourceId: 'ph1', lessons: ['book-math-l1'], indexHash: HASH, title: '1.1 不退位减法①',
        state: 'ready', round: 0, date: '', submitted: null, archived: false, results: [],
        questions: [
          { number: '1', prompt: '84 - 3 = ____', reference: '81', response: '', teacher: 'none', status: 'blank' },
          { number: '2', prompt: '93 - 3 = ____', reference: '90', response: '', teacher: 'none', status: 'blank' },
        ],
      }

      const input = {
        now,
        books: [book],
        topics,
        evidence,
        checkIns: {
          daily: store.cadence.readCheckIn(owner, 'daily', wins.daily.windowKey, now),
          weekly: store.cadence.readCheckIn(owner, 'weekly', wins.weekly.windowKey, now),
          monthly: store.cadence.readCheckIn(owner, 'monthly', wins.monthly.windowKey, now),
        },
        mistakes: [{ question: mistake, revision: 1 }],
        batches: [batch],
        mistakeStates: { m1: 'weak' },
        workbooks: [wb],
        workbookPages: [wbPage],
        notebookDue: { english: 3, chinese: 2, math: 1 },
      } as const
      const view = deriveCadenceView(input)
      const overdue = { ...evidence[1]!, outcome: 'correct' as const, mistakeRef: { mistakeId: 'm1', revision: 1, mode: 'redo' as const } }
      const detached = { ...input, mistakes: [{ question: { ...mistake, links: [] }, revision: 1 }], batches: [{ ...batch, date: '' }], evidence: [overdue] }
      expect(deriveCadenceView(detached).periods.daily.mistakes).toMatchObject([{ mistakeId: 'm1', reviewedInWindow: false }])
      expect(deriveCadenceView({ ...detached, evidence: [{ ...overdue, mistakeRef: { ...overdue.mistakeRef, revision: 2 } }] }).periods.daily.mistakes).toEqual([])
      expect(deriveCadenceView({ ...detached, evidence: [{ ...overdue, at: now }] }).periods.daily.mistakes[0]?.reviewedInWindow).toBe(true)

      expect(view.recommendedPeriod).toBe('weekly')
      expect(view.periods.daily.lessons.some(l => l.lessonId === 'book-math-l1' && l.sources.includes('evidence'))).toBe(true)
      expect(view.periods.daily.lessons.some(l => l.lessonId === 'book-math-l2' && l.sources.includes('due'))).toBe(true)
      expect(view.periods.daily.mistakes.map(m => m.mistakeId)).toContain('m1')
      expect(view.periods.daily.availablePaperQuestions.math).toBe(3)
      const actualTime = deriveCadenceView({...detached,evidence:[],mistakes:[{question:mistake,revision:1,answeredAt:now}]})
      expect(actualTime.periods.daily.paperMistakeIds).toEqual(['m1'])
      const shared = {...input,workbookQuestionIds:new Map([['wp1/0','q1'],['wp1/1','q2']]),
        mistakes: [mistake,{...mistake,id:'m2'}].map(question=>({question,questionId:'q1',revision:1}))}
      const selected = cadenceSources(book,view.periods.daily.lessons,['m1','m2'],shared)
      expect(selected.count).toBe(2)
      expect(selected.workbookSources.map(item=>item.question.number)).toEqual(['2'])
      expect(deriveCadenceView(shared).periods.daily.availablePaperQuestions.math).toBe(2)

      const weeklyL2 = view.periods.weekly.lessons.find(l => l.lessonId === 'book-math-l2')
      expect(weeklyL2?.reviewedInWindow).toBe(true)
      expect(weeklyL2?.manualDone).toBe(true)
      expect(view.periods.weekly.examVersionIds).toEqual(['ver_1'])

      const paper = buildCadenceReviewPaper(
        { period: 'weekly', windowKey: wins.weekly.windowKey, subject: 'math', requestId: 'req1', paperId: 'paper1', firstMode: 'online', maxQuestions: 10 },
        book,
        [{ mistake, revision: 1, sourceTitle: batch.title }],
        wbPage.questions.map(question => ({ page: wbPage, workbookTitle: wb.title, question })),
      )
      expect(paper.subject).toBe('math')
      expect(paper.questions).toHaveLength(3)
      expect(paper.questions[0]!.prompt).toBe('54 - 28 = （ ）')
      expect(paper.questions[0]!.mistakeRef).toEqual({mistakeId:mistake.id,revision:1,mode:'redo'})
      expect(paper.questions[1]!.prompt).toBe('84 - 3 = ____')
      expect(paper.totalPoints).toBe(30)
    } finally {
      store.close()
    }
  })

  it('builds Chinese and English cadence papers and rejects empty sources cleanly', () => {
    const zhBook = sampleBook('chinese')
    const wbPage: WorkbookPage = {
      attributions: [{ index: 0, status: 'linked', reviewedAt: 1, targets: [
        { name: '看拼音写词语', knowledgePointId: '00000000-0000-4000-8000-000000000001' },
        { name: '植物词汇', knowledgePointId: '00000000-0000-4000-8000-000000000002' },
      ] }],
      id: 'wp-zh', workbookId: 'wb-zh', number: 6, revision: 2,
      photos: [{ id: 'ph1', sha256: HASH, mediaType: 'image/jpeg', width: 1000, height: 1400, state: 'received', error: '', requestId: '' }],
      sourceId: 'ph1', lessons: ['book-chinese-l1'], indexHash: HASH, title: '1 小蝌蚪找妈妈',
      state: 'ready', round: 0, date: '', submitted: null, archived: false, results: [],
      questions: [{ number: '1', prompt: '看拼音写词语：hé yè（____）', reference: '荷叶', response: '', teacher: 'none', status: 'blank' }],
    }
    const zhPaper = buildCadenceReviewPaper(
      { period: 'monthly', windowKey: '2026-12', subject: 'chinese', requestId: 'r-zh', paperId: 'p-zh', firstMode: 'paper', maxQuestions: 10 },
      zhBook,
      [],
      [{ page: wbPage, workbookTitle: '一课一练', question: wbPage.questions[0]! }],
    )
    expect(zhPaper.subject).toBe('chinese')
    expect(zhPaper.questions[0]!.workbookRef?.knowledgePointIds).toEqual([
      '00000000-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000002',
    ])
    expect(zhPaper.questions[0]!.kind).toBe('dictation')
    expect(zhPaper.title).toContain('语文月末复盘卷')

    expect(() => buildCadenceReviewPaper(
      { period: 'daily', windowKey: '2026-12-19', subject: 'chinese', requestId: 'r-empty', paperId: 'p-empty', firstMode: 'online', maxQuestions: 10 },
      zhBook,
      [],
      [],
    )).toThrow(/暂无可用/)
  })
})

describe('three-subject discipline trackers (Math depth, English daily streak, Chinese reading volume)', () => {
  it('tracks Math 4-step mastery: uncorrected -> redone (awaiting variant) -> mastered -> rechecked', () => {
    const now = new Date(2026, 11, 19, 20, 0).getTime()
    const batch: Capture = { id: 'b-math', title: '一课一练 · 第10页', subject: 'math', date: '2026-12-10', closed: true, pages: [] }
    const makeM = (id: string, stem: string): { question: Mistake; revision: number } => ({
      revision: 1,
      question: {
        id, batchId: 'b-math', number: id, stem, answer: '0', reference: '10', note: '',
        judgment: 'wrong', errorTags: ['calculation'], grading: 'parent', confirmed: true, regions: [], links: [],
      },
    })
    const m1 = makeM('m1', '54 - 28 = ?') // never passed
    const m2 = makeM('m2', '63 - 19 = ?') // original redone only -> redoneAwaitingVariant
    const m3 = makeM('m3', '72 - 25 = ?') // original + transfer variant -> mastered
    const m4 = makeM('m4', '81 - 34 = ?') // original + variant spanning >= 7 days -> rechecked

    const evMap = new Map<string, LearningEvidence[]>([
      ['m2', [{ id: 'e2', at: now - 3600_000, sessionId: SessionId('s1'), title: '错题重做', question: '63 - 19 = ?', answer: '44', feedback: '', recording: false, source: 'practice', outcome: 'correct', hint: 'independent' }]],
      ['m3', [
        { id: 'e3a', at: now - 2 * DAY, sessionId: SessionId('s1'), title: '错题重做', question: '72 - 25 = ?', answer: '47', feedback: '', recording: false, source: 'practice', outcome: 'correct', hint: 'independent' },
        { id: 'e3b', at: now - DAY, sessionId: SessionId('s1'), title: '错题重做 · 同类变式', question: '82 - 35 = ?', answer: '47', feedback: '', recording: false, source: 'practice', outcome: 'correct', hint: 'independent' },
      ]],
      ['m4', [
        { id: 'e4a', at: now - 9 * DAY, sessionId: SessionId('s1'), title: '错题重做', question: '81 - 34 = ?', answer: '47', feedback: '', recording: false, source: 'practice', outcome: 'correct', hint: 'independent' },
        { id: 'e4b', at: now - DAY, sessionId: SessionId('s1'), title: '错题重做 · 同类变式', question: '91 - 44 = ?', answer: '47', feedback: '', recording: false, source: 'practice', outcome: 'correct', hint: 'independent' },
      ]],
    ])

    const { summary, stageByMistakeId } = deriveMathMastery([m1, m2, m3, m4], [batch], evMap, now)
    expect(summary.totalMistakes).toBe(4)
    expect(summary.uncorrected).toBe(1)
    expect(summary.redoneAwaitingVariant).toBe(1)
    expect(summary.mastered).toBe(1)
    expect(summary.rechecked).toBe(1)
    expect(stageByMistakeId.get('m1')).toBe('uncorrected')
    expect(stageByMistakeId.get('m2')).toBe('redone')
    expect(stageByMistakeId.get('m3')).toBe('mastered')
    expect(stageByMistakeId.get('m4')).toBe('rechecked')
    // Focus items prioritize redoneAwaitingVariant before uncorrected
    expect(summary.focusItems.map(i => i.mistakeId)).toEqual(['m2', 'm1'])
  })

  it('tracks English daily streak, gap days, and manual listening touches', () => {
    const store = tempStore()
    try {
      const owner = JSON.stringify({ learnerId: 'l1', termId: 't1' })
      const now = new Date(2026, 11, 19, 19, 0).getTime() // Dec 19
      const enBook = sampleBook('english')

      store.cadence.recordEnglishTouch(owner, { date: '2026-12-17', kind: 'listening', at: now - 2 * DAY })
      store.cadence.recordEnglishTouch(owner, { date: '2026-12-18', kind: 'listening', at: now - DAY })

      // Before today's touch: streak=2 (from yesterday), todayDone=false, gapDays=1
      const before = deriveEnglishStreak([enBook], [], [], [], store.cadence.listEnglishTouches(owner), 5, now)
      expect(before.todayDone).toBe(false)
      expect(before.streakDays).toBe(2)
      expect(before.gapDays).toBe(1)
      expect(before.recentDays).toHaveLength(7)

      // After today's touch: streak=3, todayDone=true, gapDays=0
      store.cadence.recordEnglishTouch(owner, { date: '2026-12-19', kind: 'listening', at: now })
      const after = deriveEnglishStreak([enBook], [], [], [], store.cadence.listEnglishTouches(owner), 5, now)
      expect(after.todayDone).toBe(true)
      expect(after.streakDays).toBe(3)
      expect(after.gapDays).toBe(0)
    } finally {
      store.close()
    }
  })

  it('extracts Chinese workbook reading passages and accumulates reading volume', () => {
    const store = tempStore()
    try {
      const owner = JSON.stringify({ learnerId: 'l1', termId: 't1' })
      const now = new Date(2026, 11, 19, 20, 0).getTime()
      const wb: Workbook = { id: 'wb-zh', bookId: 'book-chinese', title: '一课一练', subject: 'chinese', archived: false }
      const longPassage = '读短文，完成练习。【短文】《小动物过冬》秋风刮起来了，天气渐渐凉了。一天，小青蛙、小燕子和小蜜蜂聚到一起商量过冬的事。小燕子说：“冬天快要来了，虫子也没了，我要飞到南方去。”小青蛙说：“我准备吃得饱饱的，钻到泥土里去好好睡上一大觉，来年春天再出来。”小蜜蜂说：“我早就采了很多蜜，藏在蜂巢里，够吃上一个冬天的。”'
      const page: WorkbookPage = {
        attributions: [{ index: 0, status: 'pending' }],
        id: 'wp-read', workbookId: 'wb-zh', number: 40, revision: 2,
        photos: [{ id: 'ph1', sha256: HASH, mediaType: 'image/jpeg', width: 1000, height: 1400, state: 'received', error: '', requestId: '' }],
        sourceId: 'ph1', lessons: ['book-chinese-l1'], indexHash: HASH, title: '识字4 田家四季歌',
        state: 'ready', round: 0, date: '', submitted: null, archived: false, results: [],
        questions: [{ number: '5', prompt: longPassage, reference: '', response: '', teacher: 'none', status: 'blank' }],
      }

      const initial = deriveChineseReading([wb], [page], store.cadence.listReadings(owner), now)
      expect(initial.workbookPassageTotal).toBe(1)
      expect(initial.workbookPassageRead).toBe(0)
      expect(initial.recommendedPassages[0]!.title).toBe('《小动物过冬》')

      // Mark workbook passage read + log an extracurricular book chapter
      store.cadence.logReading(owner, {
        date: '2026-12-19', title: '《小动物过冬》', category: 'workbook',
        chars: initial.recommendedPassages[0]!.chars, pages: 1, sourceKey: initial.recommendedPassages[0]!.sourceKey, note: '', at: now,
      })
      const bookEntry = store.cadence.logReading(owner, {
        date: '2026-12-18', title: '《孤独的小螃蟹》第1章', category: 'book',
        chars: 1200, pages: 6, note: '小螃蟹很勇敢', at: now - DAY,
      })

      const updated = deriveChineseReading([wb], [page], store.cadence.listReadings(owner), now)
      expect(updated.workbookPassageRead).toBe(1)
      expect(updated.recommendedPassages).toHaveLength(0)
      expect(updated.todayCount).toBe(1)
      expect(updated.weekCount).toBe(2)
      expect(updated.totalCount).toBe(2)
      expect(updated.totalPages).toBe(7)
      expect(updated.totalChars).toBeGreaterThan(1300)

      expect(store.cadence.removeReading(owner, bookEntry.id)).toBe(true)
      expect(store.cadence.listReadings(owner)).toHaveLength(1)
    } finally {
      store.close()
    }
  })
})
