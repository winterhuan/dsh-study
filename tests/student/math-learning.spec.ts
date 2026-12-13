/** Unit and integration tests for Study primary math learning capabilities (v1, v1.1 and v1.2). */
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { buildFrameDoc, fragmentHasMath } from '../../src/client/shell.ts'
import { maskWorkedExampleSolutions, splitPageAnnotations } from '../../src/student/client/knowledge/annotations.ts'
import { evaluatePureArithmetic, verifyMathDraftQuestions } from '../../src/student/exams/math-check.ts'
import { buildDeterministicMentalMathDraft, MENTAL_MATH_TEMPLATES } from '../../src/student/exams/mental-math.ts'
import { examPageRanges, examQuestionPage, examQuestionSchema, examVersionSchema, type ExamConcept, type ExamQuestion } from '../../src/student/exams/schema.ts'
import { normalizedAnswer, scoreExamAnswer } from '../../src/student/exams/scoring.ts'
import { extractMathNotebookFromMarkdown } from '../../src/student/math-notebook/extract.ts'
import { mathNotebookReviewStates, selectMathDailyReviewBatch } from '../../src/student/math-notebook/review-state.ts'
import { inferMathNotebookCategory, normalizeMathNotebookTitle, validMathNotebookTitle } from '../../src/student/math-notebook/schema.ts'
import { MATH_ERROR_TAGS, mistakeSchema } from '../../src/student/mistakes/schema.ts'
import { StudentRecordStore } from '../../src/student/records/store.ts'
import { tutoringAnswerSchema } from '../../src/student/tutoring/answer.ts'
import { tutoringSelectionSchema } from '../../src/student/tutoring/schema.ts'
import type { LearningEvidence, StudentSessionId } from '../../src/student/types.ts'

const dirs: string[] = []
function tempStore() {
  const dir = mkdtempSync(join(tmpdir(), 'study-math-'))
  dirs.push(dir)
  return new StudentRecordStore(join(dir, 'records.sqlite'), dir)
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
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

  it('generates exact-arithmetic deterministic mental-math papers across all seven templates with compact page ranges', () => {
    for (const template of MENTAL_MATH_TEMPLATES) {
      const draft = buildDeterministicMentalMathDraft({
        paperId: `paper-${template}`,
        title: `口算 · ${template}`,
        bookId: 'math-3a',
        scopeTitle: '第一单元',
        firstMode: 'paper',
        rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: 10, hintsAllowed: true },
        template,
        count: 20,
        totalPoints: 100,
        seed: 42,
      }, sampleConcept)
      expect(draft.questions.length).toBeGreaterThanOrEqual(6)
      expect(draft.questions.every(q => q.kind === 'mental-math')).toBe(true)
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
