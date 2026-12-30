/** Unit and integration tests for Study primary math learning capabilities (v1, v1.1 and v1.2). */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildFrameDoc, fragmentHasMath } from '../../src/client/shell.ts'
import { maskWorkedExampleSolutions, splitPageAnnotations } from '../../src/student/client/knowledge/annotations.ts'
import { evaluatePureArithmetic, verifyMathDraftQuestions } from '../../src/student/exams/math-check.ts'
import { diagnoseColumnWork, formatColumnWorkAnswer, parseColumnArithmetic, parseColumnWorkAnswer } from '../../src/student/exams/column-calc.ts'
import { examQuestionCropRect } from '../../src/student/exams/crop.ts'
import { MATH_DIAGRAM_PRESETS, mathDiagramSchema } from '../../src/student/exams/math-diagram.ts'
import { buildMistakeRedoDraft } from '../../src/student/exams/mistake-paper.ts'
import { buildDeterministicMentalMathDraft, MENTAL_MATH_TEMPLATES } from '../../src/student/exams/mental-math.ts'
import { examPageRanges, examQuestionPage, examQuestionSchema, examVersionSchema, type ExamConcept, type ExamQuestion } from '../../src/student/exams/schema.ts'
import { normalizedAnswer, scoreExamAnswer } from '../../src/student/exams/scoring.ts'
import { extractMathNotebookFromConcepts, extractMathNotebookFromMarkdown } from '../../src/student/math-notebook/extract.ts'
import { learningTopics } from '../../src/student/profile/derive.ts'
import type { KnowledgeBook } from '../../src/student/knowledge/schema.ts'
import { mathNotebookReviewStates, selectMathDailyReviewBatch } from '../../src/student/math-notebook/review-state.ts'
import { inferMathNotebookCategory, normalizeMathNotebookTitle, validMathNotebookTitle } from '../../src/student/math-notebook/schema.ts'
import { MATH_ERROR_TAGS, mistakeSchema } from '../../src/student/mistakes/schema.ts'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { tutoringAnswerSchema } from '../../src/student/tutoring/answer.ts'
import { tutoringSelectionSchema } from '../../src/student/tutoring/schema.ts'
import type { LearningEvidence, StudentSessionId } from '../../src/student/types.ts'

const stores: StudentRecordStore[] = []
function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), 'study-math-'))
  const store = new StudentRecordStore(join(dir, 'records.sqlite'), dir)
  stores.push(store)
  return store
}

afterEach(() => {
  for (const store of stores.splice(0)) {
    store.close()
    rmSync(store.workspace, { recursive: true, force: true })
  }
})

const digest = 'a'.repeat(64)
const indexDigest = 'b'.repeat(64)
const sampleConcept: ExamConcept = {
  bookId: 'math-3a',
  indexSha256: indexDigest,
  lessonId: 'l1',
  conceptId: 'c1',
  conceptTitle: '乘法竖式与进位',
  pageId: 'p1',
  contentSha256: digest,
}

function makeMathQuestion(overrides: Partial<ExamQuestion> = {}): ExamQuestion {
  return examQuestionSchema.parse({
    id: 'q1',
    kind: 'calculation',
    prompt: '$12 \\times 4 = $',
    options: [],
    maxPoints: 10,
    acceptedAnswers: ['48'],
    hint: '个位和十位分别乘 4',
    rubric: '12 × 4 = 48',
    concepts: [sampleConcept],
    ...overrides,
  })
}

describe('openmaic_render KaTeX math detection and safe frame injection', () => {
  it('injects KaTeX auto-render only when TeX delimiters appear and keeps literal fallback', () => {
    expect(fragmentHasMath('<p>Hello world</p>')).toBe(false)
    expect(fragmentHasMath('<p>Price is $5 and $10</p>')).toBe(false)
    expect(fragmentHasMath('<p>计算 $\\frac{3}{4} + \\frac{1}{4}$</p>')).toBe(true)
    expect(fragmentHasMath('<p>$$24 \\div 6 = 4$$</p>')).toBe(true)

    const plainDoc = buildFrameDoc({ fragment: '<p>普通卡片</p>', title: 'Plain', themeVars: {}, colorScheme: 'light', reportToken: 't1' })
    expect(plainDoc).not.toContain('auto-render.min.js')

    const mathDoc = buildFrameDoc({ fragment: '<p>$\\frac{1}{2} + \\frac{1}{2} = 1$</p>', title: 'Math', themeVars: {}, colorScheme: 'light', reportToken: 't2' })
    expect(mathDoc).toContain('katex.min.css')
    expect(mathDoc).toContain('auto-render.min.js')
    expect(mathDoc).toContain('throwOnError: false')
  })
})

describe('math textbook annotations and worked-example masking', () => {
  it('folds math supplementary sections and masks worked-example solutions deterministically', () => {
    const page = '## 例题\n小明有 18 颗糖，平均分给 3 位同学，每人几颗？\n\n解答：18 ÷ 3 = 6（颗）\n答：每人 6 颗。\n\n## 做一做\n计算 24 ÷ 4 = □'
    const split = splitPageAnnotations(page, 'math')
    expect(split.text).toContain('## 例题')
    expect(split.text).not.toContain('## 做一做')
    expect(split.annotation).toContain('## 做一做')

    const masked = maskWorkedExampleSolutions(split.text)
    expect(masked.hiddenCount).toBe(1)
    expect(masked.masked).not.toContain('18 ÷ 3 = 6')
    expect(masked.masked).toContain('[例题解答已遮盖 · 第 1 处]')
    expect(masked.hidden[0]).toContain('18 ÷ 3 = 6')
  })
})

describe('math answer-equivalence rules, deterministic mental math and arithmetic draft checks', () => {
  it('applies the five sealed math equivalence rules deterministically without guessing unenabled rules', () => {
    const opsQ = makeMathQuestion({
      acceptedAnswers: ['3×4=12'],
      answerRules: { caseSensitive: false, ignoreSpaces: true, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false, normalizeMathOperators: true, normalizeTrailingZeros: false, normalizeRemainder: false, equivalentFractionDecimal: false, normalizeUnitAlias: false },
    })
    expect(scoreExamAnswer(opsQ, '3 * 4 ＝ 12').status).toBe('correct')

    const zeroQ = makeMathQuestion({
      acceptedAnswers: ['0.5'],
      answerRules: { caseSensitive: false, ignoreSpaces: true, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false, normalizeMathOperators: false, normalizeTrailingZeros: true, normalizeRemainder: false, equivalentFractionDecimal: false, normalizeUnitAlias: false },
    })
    expect(scoreExamAnswer(zeroQ, '0.50').status).toBe('correct')
    expect(scoreExamAnswer(zeroQ, '1/2').status).toBe('incorrect') // equivalentFractionDecimal defaults off

    const fracQ = makeMathQuestion({
      acceptedAnswers: ['1/2'],
      answerRules: { caseSensitive: false, ignoreSpaces: true, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false, normalizeMathOperators: true, normalizeTrailingZeros: true, normalizeRemainder: false, equivalentFractionDecimal: true, normalizeUnitAlias: false },
    })
    expect(scoreExamAnswer(fracQ, '0.5').status).toBe('correct')
    expect(scoreExamAnswer(fracQ, '2/4').status).toBe('correct')
    expect(normalizedAnswer(fracQ, '0.50')).toBe(normalizedAnswer(fracQ, '1/2'))

    const remQ = makeMathQuestion({
      acceptedAnswers: ['2……1'],
      answerRules: { caseSensitive: false, ignoreSpaces: true, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false, normalizeMathOperators: false, normalizeTrailingZeros: false, normalizeRemainder: true, equivalentFractionDecimal: false, normalizeUnitAlias: false },
    })
    expect(scoreExamAnswer(remQ, '2余1').status).toBe('correct')
    expect(scoreExamAnswer(remQ, '2...1').status).toBe('correct')
    expect(scoreExamAnswer(remQ, '2 R 1').status).toBe('correct')

    const unitQ = makeMathQuestion({
      acceptedAnswers: ['500厘米'],
      answerRules: { caseSensitive: false, ignoreSpaces: true, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false, normalizeMathOperators: false, normalizeTrailingZeros: false, normalizeRemainder: false, equivalentFractionDecimal: false, normalizeUnitAlias: true },
    })
    expect(scoreExamAnswer(unitQ, '500 cm').status).toBe('correct')
  })

  it('scores grouped mental-math subItems partially and completely', () => {
    const groupQ = makeMathQuestion({
      kind: 'mental-math',
      prompt: '直接写出得数',
      maxPoints: 10,
      acceptedAnswers: ['5, 12'],
      subItems: [
        { id: 's1', prompt: '2 + 3 =', acceptedAnswers: ['5'] },
        { id: 's2', prompt: '3 × 4 =', acceptedAnswers: ['12'] },
      ],
    })
    expect(scoreExamAnswer(groupQ, '5\n12')).toMatchObject({ status: 'correct', score: 10 })
    expect(scoreExamAnswer(groupQ, '5\n11')).toMatchObject({ status: 'partial', score: 5 })
  })

  it('generates exact-arithmetic deterministic papers across all twelve math templates with valid pagination', () => {
    expect(MENTAL_MATH_TEMPLATES).toHaveLength(12)
    for (const template of MENTAL_MATH_TEMPLATES) {
      const written = template === 'column-add-sub' || template === 'column-mul-div' || template === 'mixed-ops'
      const draft = buildDeterministicMentalMathDraft({
        paperId: `paper-${template}`,
        title: `专项 · ${template}`,
        bookId: 'math-3a',
        scopeTitle: '第一单元',
        firstMode: 'paper',
        rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: 10, hintsAllowed: true },
        template,
        count: written ? 6 : 18,
        totalPoints: 100,
        seed: 42,
      }, sampleConcept)
      expect(draft.questions.length).toBeGreaterThanOrEqual(3)
      expect(draft.pageRanges).toBeDefined()
      expect(examPageRanges(draft).length).toBeLessThanOrEqual(2)
      expect(examQuestionPage(draft, 0)).toBe(1)
      // Pure arithmetic templates must pass our independent evaluator with zero warnings.
      expect(verifyMathDraftQuestions(draft.questions)).toEqual([])
    }
  })

  it('evaluates pure arithmetic safely and warns when LLM draft acceptedAnswers mismatch', () => {
    expect(evaluatePureArithmetic('(12 + 8) × 3 ÷ 5')).toBe('12')
    expect(evaluatePureArithmetic('\\frac{1}{4} + \\frac{1}{2}')).toBe('0.75')
    expect(evaluatePureArithmetic('10 ÷ 3')).toBe('10/3')

    const bad = makeMathQuestion({ id: 'bad1', prompt: '计算：$(15 + 9) \\div 3 =$', acceptedAnswers: ['9'] })
    const good = makeMathQuestion({ id: 'good1', prompt: '计算：$(15 + 9) \\div 3 =$', acceptedAnswers: ['8'] })
    const word = makeMathQuestion({ id: 'w1', kind: 'word-problem', prompt: '小明买 3 本书每本 8 元，共多少元？', acceptedAnswers: ['24元'], rubricSteps: [{ label: '列式正确', points: 4 }, { label: '计算正确', points: 4 }, { label: '单位与答句', points: 2 }] })
    const warnings = verifyMathDraftQuestions([bad, good, word])
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatchObject({ questionId: 'bad1', computed: '8' })
  })

  it('validates pageRanges continuity and rubricSteps sum', () => {
    expect(() => examQuestionSchema.parse({
      id: 'bad-steps', kind: 'word-problem', prompt: '应用题', options: [], maxPoints: 10, acceptedAnswers: ['10'],
      rubric: '步骤', concepts: [sampleConcept], rubricSteps: [{ label: '列式', points: 3 }, { label: '计算', points: 3 }],
    })).toThrow(/分项评分要点/)
    expect(() => examVersionSchema.parse({
      paperId: 'p-bad', title: 'T', subject: 'math', bookId: 'math-3a', firstMode: 'paper', scopeTitle: 'S',
      rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
      questions: [makeMathQuestion({ id: 'q1' }), makeMathQuestion({ id: 'q2' })],
      pageRanges: [{ start: 0, end: 1 }],
      totalPoints: 20,
    })).toThrow(/连续覆盖/)
  })
})

describe('math error tags, work-image submission and tutoring selections', () => {
  it('validates all seven math error tags and workImage answer submissions', () => {
    expect(MATH_ERROR_TAGS).toHaveLength(7)
    const mistake = mistakeSchema.parse({
      id: 'm1', batchId: 'b1', number: '1', stem: '27 + 15 =', answer: '32', reference: '42', note: '漏进位',
      judgment: 'wrong', grading: 'parent', confirmed: true, errorTags: ['calculation', 'verification'],
      regions: [{ pageId: 'p1', x: 0, y: 0, width: 1, height: 1 }], links: [],
    })
    expect(mistake.errorTags).toEqual(['calculation', 'verification'])

    const imgOnly = tutoringAnswerSchema.parse({
      source: { kind: 'aid', callId: 'call-1', question: '列竖式计算 27 + 15' },
      answer: '',
      workImage: { mediaType: 'image/png', data: Buffer.from('fake-png-bytes').toString('base64'), label: 'scratchpad' },
    })
    expect(imgOnly.workImage?.mediaType).toBe('image/png')

    expect(tutoringSelectionSchema.parse({ kind: 'math-example', bookId: 'math-3a', lessonId: 'l1', indexSha256: indexDigest }).kind).toBe('math-example')
    expect(tutoringSelectionSchema.parse({ kind: 'math-variant', bookId: 'math-3a', lessonId: 'l1', indexSha256: indexDigest }).kind).toBe('math-variant')
    expect(tutoringSelectionSchema.parse({ kind: 'math-notebook', bookId: 'math-3a', lessonId: 'l1', indexSha256: indexDigest, entryIds: ['e1'], mode: 'flaw' }).kind).toBe('math-notebook')
  })
})

describe('math formula/method notebook storage, extraction, isolation and review states', () => {
  it('extracts candidates conservatively while skipping blank exercise placeholders', () => {
    const md = [
      '## 概念与公式',
      '- 长方形周长：$C = (a + b) \\times 2$',
      '- 1 米 = 100 厘米',
      '- 注意：计算周长前必须先统一单位',
      '## 做一做',
      '- 25 + □ = 40',
    ].join('\n')
    const candidates = extractMathNotebookFromMarkdown(md, { bookId: 'math-3a', lessonId: 'l1', pageId: 'p1', contentSha256: digest, indexSha256: indexDigest })
    expect(candidates.map(c => c.category)).toEqual(['formula', 'unit', 'pitfall'])
    expect(candidates.some(c => c.title.includes('□'))).toBe(false)
    expect(inferMathNotebookCategory('1 千克 = 1000 克')).toBe('unit')
    expect(validMathNotebookTitle('长方形面积公式')).toBe(true)
    expect(normalizeMathNotebookTitle('  长方形  面积  ')).toBe('长方形 面积')
  })

  it('persists entries isolated from English/Chinese tables with deduplication, idempotency and revision conflict checks', () => {
    const store = tempStore()
    const owner = JSON.stringify(store.courseOwner())
    const src = { bookId: 'math-3a', pageId: 'p1', lessonId: 'l1', indexSha256: indexDigest, contentSha256: digest }

    const first = store.mathNotebook.command(owner, { action: 'add', requestId: 'req-1', title: '长方形周长', category: 'formula', expression: '$C=(a+b)\\times 2$', source: src }, 1000)
    expect(first.entry?.revision).toBe(1)
    // Idempotent retry returns same entry.
    const replay = store.mathNotebook.command(owner, { action: 'add', requestId: 'req-1', title: '长方形周长', category: 'formula', expression: '$C=(a+b)\\times 2$', source: src }, 2000)
    expect(replay.entry?.id).toBe(first.entry?.id)
    // Conflict on reused requestId with different payload.
    expect(() => store.mathNotebook.command(owner, { action: 'add', requestId: 'req-1', title: '正方形周长', category: 'formula', expression: '$C=4a$', source: src }, 3000)).toThrow(/同一请求编号/)
    // Repeat capture merges source without creating duplicate.
    const merged = store.mathNotebook.command(owner, { action: 'add', requestId: 'req-2', title: '长方形周长', category: 'formula', source: { ...src, pageId: 'p2' } }, 4000)
    expect(merged.entry?.id).toBe(first.entry?.id)
    expect(merged.entry?.sources).toHaveLength(2)
    expect(store.mathNotebook.count(owner)).toBe(1)
    // Isolated from English and Chinese wordbooks.
    expect(store.vocabulary.count(owner)).toBe(0)
    expect(store.chineseWordbook.count(owner)).toBe(0)

    // Optimistic revision check on update & delete.
    expect(() => store.mathNotebook.command(owner, { action: 'update', requestId: 'req-3', id: first.entry!.id, revision: 1, note: 'stale' }, 5000)).toThrow(/已更新/)
    const updated = store.mathNotebook.command(owner, { action: 'update', requestId: 'req-4', id: first.entry!.id, revision: 2, note: '记住先算括号' }, 6000)
    expect(updated.entry?.note).toBe('记住先算括号')

    const evidence: LearningEvidence[] = [{
      id: 'ev1', at: 10000, sessionId: 's1' as StudentSessionId, title: '数学方法本复习',
      question: '长方形周长公式是什么？', answer: '(长+宽)×2', feedback: '正确', recording: false,
      source: 'conversation', outcome: 'incorrect', hint: 'independent',
      selection: { kind: 'math-notebook', bookId: 'math-3a', lessonId: 'l1', indexSha256: indexDigest, entryIds: [first.entry!.id], mode: 'recall' },
    }]
    const states = mathNotebookReviewStates([updated.entry!], evidence, 20000)
    expect(states[first.entry!.id]).toBe('weak')
    const batch = selectMathDailyReviewBatch([updated.entry!], states, () => true)
    expect(batch?.entryIds).toEqual([first.entry!.id])
  })
})

describe('math v2 enhancements: mistake redo papers, diagrams, column diagnosis, concept extraction, prerequisites and page crops', () => {
  it('builds a zero-LLM mistake redo draft without leaking the learner’s prior wrong answer', () => {
    const mistake = mistakeSchema.parse({
      id: 'mk1', batchId: 'b1', number: '1', stem: '列竖式计算：70 - 26 =', answer: '54', reference: '44', note: '十位退位忘减 1',
      judgment: 'wrong', grading: 'parent', confirmed: true, errorTags: ['calculation'],
      regions: [{ pageId: 'p1', x: 0, y: 0, width: 1, height: 1 }], links: [],
    })
    const draft = buildMistakeRedoDraft({
      requestId: 'req-redo-1', paperId: 'paper-redo-1', title: '数学错题重做', mode: 'redo', firstMode: 'paper',
      rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
      mistakeIds: ['mk1'], pointsPerQuestion: 10,
    }, [{ mistake, concept: sampleConcept, sourceTitle: '二年级课堂练习' }])
    expect(draft.questions).toHaveLength(1)
    expect(draft.questions[0]!.kind).toBe('written-calculation')
    expect(draft.questions[0]!.prompt).toContain('70 - 26')
    expect(draft.questions[0]!.prompt).not.toContain('54')
    expect(draft.questions[0]!.acceptedAnswers).toEqual(['44'])
  })

  it('keeps a mistake without a reliable textbook link unlinked in a redo paper', () => {
    const mistake = mistakeSchema.parse({
      id: 'mk-unlinked', batchId: 'b1', number: '2', stem: '8 × 7 =', answer: '54', reference: '56', note: '',
      judgment: 'wrong', grading: 'parent', confirmed: true, errorTags: [],
      regions: [{ pageId: 'p1', x: 0, y: 0, width: 1, height: 1 }], links: [],
    })
    const draft = buildMistakeRedoDraft({
      requestId: 'req-unlinked', paperId: 'paper-unlinked', title: '错题重做', mode: 'redo', firstMode: 'paper',
      rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
      mistakeIds: ['mk-unlinked'], pointsPerQuestion: 10,
    }, [{ mistake, bookId: 'book', sourceTitle: '学校试卷' }])
    expect(draft.bookId).toBe('book')
    expect(draft.questions[0]?.concepts).toEqual([])
  })

  it('scores accepted spelling variants and each blank independently in a mistake redo', () => {
    const alternatives = { ...makeMathQuestion({ acceptedAnswers: ['color'], kind: 'fill' }), subItems: [{ id: 'p1', prompt: '第 1 空', acceptedAnswers: ['color', 'colour'] }] }
    expect(scoreExamAnswer(alternatives, 'colour')).toMatchObject({ status: 'correct' })
    const blanks = { ...makeMathQuestion({ acceptedAnswers: ['3'], kind: 'fill' }), subItems: [{ id: 'p1', prompt: '第 1 空', acceptedAnswers: ['3'] }, { id: 'p2', prompt: '第 2 空', acceptedAnswers: ['18'] }] }
    expect(scoreExamAnswer(blanks, '3, 18')).toMatchObject({ status: 'correct' })
    expect(scoreExamAnswer(blanks, '3、17')).toMatchObject({ status: 'partial', score: 5 })
  })

  it('validates all six deterministic math SVG diagram presets', () => {
    for (const preset of Object.values(MATH_DIAGRAM_PRESETS)) {
      expect(mathDiagramSchema.parse(preset)).toEqual(preset)
    }
    expect(mathDiagramSchema.safeParse({ kind: 'clock', hour: 15, minute: 0 }).success).toBe(false)
  })

  it('parses column arithmetic, formats carry/borrow marks, matches sealed answers and diagnoses borrow slips', () => {
    const sub = parseColumnArithmetic('列竖式计算：$70 - 26 = $')!
    expect(sub).toBeDefined()
    expect(sub.expected).toBe(44)
    expect(sub.expectedMarks).toEqual([true, false])
    const serialized = formatColumnWorkAnswer(sub, { digits: ['4', '4'], marks: [true, false] })
    expect(serialized).toBe('44 [退位点:十]')
    expect(parseColumnWorkAnswer(sub, serialized)).toEqual({ digits: ['4', '4'], marks: [true, false] })
    const q = makeMathQuestion({
      kind: 'written-calculation', acceptedAnswers: ['44'],
      answerRules: { caseSensitive: false, ignoreSpaces: true, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false, normalizeMathOperators: true },
    })
    expect(scoreExamAnswer(q, serialized).status).toBe('correct')

    const wrongDiag = diagnoseColumnWork(sub, { digits: ['5', '4'], marks: [false, false] })
    expect(wrongDiag.isCorrect).toBe(false)
    expect(wrongDiag.notes.some(n => n.includes('十位退位后可能忘了先减 1'))).toBe(true)
  })

  it('extracts math notebook candidates from reviewed knowledge.json concepts and derives prerequisite concept links', () => {
    const book: KnowledgeBook = {
      book: { format: 1, id: 'math-2a', title: '数学二年级上', subject: 'math', expectedPages: 2, revision: 1, enabled: true },
      pages: [
        { id: 'p1', position: 1, printedPage: '1', status: 'confirmed', revision: 1, hasContent: true, contentSha256: digest },
        { id: 'p2', position: 2, printedPage: '2', status: 'confirmed', revision: 1, hasContent: true, contentSha256: digest },
      ],
      indexState: 'current',
      index: {
        format: 1, bookId: 'math-2a',
        pages: [
          { id: 'p1', position: 1, sha256: digest, contentPath: 'p1.md', contentSha256: digest },
          { id: 'p2', position: 2, sha256: digest, contentPath: 'p2.md', contentSha256: digest },
        ],
        lessons: [
          { id: 'l1', unit: '第一单元', title: '不退位减法', supplemental: false, pageIds: ['p1'] },
          { id: 'l2', unit: '第一单元', title: '退位减法', supplemental: false, pageIds: ['p2'] },
        ],
        concepts: [
          { id: 'c1', name: '两位数数位组成', definition: '十位表示几个十，个位表示几个一', example: '35 = 30 + 5', foundation: '数的组成', sources: [{ pageId: 'p1', lessonId: 'l1' }], related: [] },
          { id: 'c2', name: '退位减法竖式', definition: '个位不够减向十位退 1 当 10', example: '70 - 26 = 44', foundation: '100 以内减法', sources: [{ pageId: 'p2', lessonId: 'l2' }], related: ['c1'] },
        ],
        review: { model: 'jev', candidateSha256: indexDigest, at: '2026-01-01T00:00:00Z', requests: [], minimumScore: 1, threshold: 0.8 },
      },
    }
    const candidates = extractMathNotebookFromConcepts(book)
    expect(candidates).toHaveLength(2)
    expect(candidates[0]!.title).toBe('两位数数位组成')

    const evidence: LearningEvidence[] = [{
      id: 'ev-weak', at: 5000, sessionId: 's1' as StudentSessionId, title: '退位减法竖式',
      question: '70 - 26 = ?', answer: '54', feedback: '十位忘了减 1', recording: false,
      source: 'conversation', outcome: 'incorrect', hint: 'independent',
      selection: { kind: 'passage', bookId: 'math-2a', lessonId: 'l2', indexSha256: indexDigest },
      conceptId: 'c2',
    }]
    expect(learningTopics([book],evidence,10000).find(t => t.conceptId === 'c2')?.prerequisites).toBeUndefined()
    book.prerequisites = { c2: [{bookId:book.book.id,conceptId:'c1'}] }
    const topics = learningTopics([book], evidence, 10000)
    const weakTopic = topics.find(item => item.conceptId === 'c2')
    expect(weakTopic?.status).toBe('weak')
    expect(weakTopic?.prerequisites).toHaveLength(1)
    expect(weakTopic?.prerequisites?.[0]).toMatchObject({ title: '两位数数位组成', status: 'unknown', selectable: true })
  })

  it('computes bounded normalized A4 crop rectangles for mental-math and standard layouts', () => {
    const mental = buildDeterministicMentalMathDraft({
      paperId: 'p-crop', title: '口算', bookId: 'math-3a', scopeTitle: 'U1', firstMode: 'paper',
      rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
      template: 'add-sub-20', count: 18, totalPoints: 90, seed: 1,
    }, sampleConcept)
    const r0 = examQuestionCropRect(mental, 0)
    const r2 = examQuestionCropRect(mental, 2)
    const r17 = examQuestionCropRect(mental, 17)
    expect(r0.layout).toBe('mental')
    expect(r2.x).toBeGreaterThan(r0.x)
    expect(r17.y).toBeGreaterThan(r0.y)
    for (const r of [r0, r2, r17]) {
      expect(r.x).toBeGreaterThanOrEqual(0)
      expect(r.y).toBeGreaterThanOrEqual(0)
      expect(r.x + r.width).toBeLessThanOrEqual(1.001)
      expect(r.y + r.height).toBeLessThanOrEqual(1.001)
    }
  })
})
