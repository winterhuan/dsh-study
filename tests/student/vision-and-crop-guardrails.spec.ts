import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { expect, it } from 'vitest'
import { parseExamTranscription } from '../../src/student/exams/recognize.ts'
import { examQuestionCropRect } from '../../src/student/exams/crop.ts'
import { EXAM_LAYOUT_GEOMETRY, examPrintGridCss } from '../../src/student/exams/layout-geometry.ts'
import type { ExamQuestion, ExamVersion } from '../../src/student/exams/schema.ts'
import { hasAmbiguousTranscriptionMarker, PRIMARY_MARKING_COLOR_RULE, subjectHandwritingGuidance } from '../../src/student/vision-rules.ts'

const studentRoot = resolve(import.meta.dirname, '../../src/student')

function sampleQuestion(id: string, kind: ExamQuestion['kind'] = 'short-answer'): ExamQuestion {
  return {
    id,
    kind,
    prompt: `Question ${id}`,
    options: [],
    acceptedAnswers: ['标准答案'],
    rubric: '按标准核对',
    maxPoints: 10,
    concepts: [{
      bookId: 'b1',
      lessonId: 'l1',
      conceptId: 'c1',
      conceptTitle: '概念',
      indexSha256: 'a'.repeat(64),
    }],
  }
}

it('shares one vision-rules source across mistakes, workbooks, and paper exams', () => {
  expect(PRIMARY_MARKING_COLOR_RULE).toContain('RED checkmark')
  expect(PRIMARY_MARKING_COLOR_RULE).toContain('BLACK/DARK/PENCIL checkmark')
  expect(subjectHandwritingGuidance('chinese', 'workbook')).toContain('[疑似错字]')
  expect(subjectHandwritingGuidance('math', 'exam')).toContain('NEVER auto-correct')
  expect(subjectHandwritingGuidance('english', 'mistake')).toContain('NEVER auto-correct')

  // Guardrail: every vision pipeline imports the shared vision-rules module instead of drifting copies
  for (const rel of ['mistakes/parser.ts', 'workbooks/recognize.ts', 'workbooks/models.ts', 'exams/recognize.ts']) {
    const source = readFileSync(resolve(studentRoot, rel), 'utf8')
    expect(source, `${rel} must import shared vision-rules.ts`).toContain("from '../vision-rules.ts'")
  }
})

it('keeps paper exam responses containing [疑似错字] or [待核对] unscored for parent inspection', () => {
  expect(hasAmbiguousTranscriptionMarker('蓝[疑似错字]天')).toBe(true)
  expect(hasAmbiguousTranscriptionMarker('3[待核对]')).toBe(true)
  expect(hasAmbiguousTranscriptionMarker('标准答案')).toBe(false)

  const version: ExamVersion = {
    paperId: 'p1',
    title: '语文听写',
    subject: 'chinese',
    bookId: 'b1',
    scopeTitle: '第一单元',
    totalPoints: 20,
    firstMode: 'paper',
    rules: { kind: 'quiz', feedback: 'per-question', timeLimitMinutes: null, hintsAllowed: true },
    questions: [sampleQuestion('q1', 'dictation'), sampleQuestion('q2', 'dictation')],
  }

  const reviewed = parseExamTranscription({
    answers: [
      { questionId: 'q1', response: '蓝[疑似错字]天', visibility: 'readable', reason: '“蓝”字少一笔' },
      { questionId: 'q2', response: '标准答案', visibility: 'readable', reason: '' },
    ],
  }, version)

  // q1 must NOT be deterministically scored 0; it stays unreadable/null for parent visual review
  expect(reviewed[0]).toMatchObject({ questionId: 'q1', status: 'unreadable', score: null, response: '蓝[疑似错字]天' })
  expect(reviewed[1]).toMatchObject({ questionId: 'q2', status: 'correct', score: 10 })
})

it('aligns standard trailing-page and short mental-math crop geometry with printed A4 CSS', () => {
  // Print CSS is generated from the same EXAM_LAYOUT_GEOMETRY constants
  const css = examPrintGridCss()
  expect(css).toContain(`repeat(${EXAM_LAYOUT_GEOMETRY.standard.fixedRows},minmax(0,1fr))`)
  expect(css).toContain(`repeat(${EXAM_LAYOUT_GEOMETRY.mental.cols},minmax(0,1fr))`)

  // Standard trailing page with only 2 questions still uses 3 fixed equal rows in A4 print CSS:
  // Q1 sits in row 0 (y ~ 0.14..0.39), Q2 sits in row 1 (y ~ 0.39..0.64), NOT 0.50..0.90!
  const twoQuestionStandard: Pick<ExamVersion, 'questions' | 'pageRanges'> = {
    questions: [sampleQuestion('s1'), sampleQuestion('s2')],
    pageRanges: [{ start: 0, end: 2 }],
  }
  const s1 = examQuestionCropRect(twoQuestionStandard, 0)
  const s2 = examQuestionCropRect(twoQuestionStandard, 1)
  expect(s1.layout).toBe('standard')
  expect(s1.y).toBeCloseTo(0.125, 2)
  expect(s1.height).toBeCloseTo(0.28, 2)
  expect(s2.y).toBeCloseTo(0.375, 2)
  expect(s2.y + s2.height).toBeLessThan(0.70)

  // Short 6-question mental-math page (2 rows of 3) packs from top (align-content: start),
  // so row 1 stays near the upper half instead of stretching to y = 0.89 blank paper.
  const shortMental: Pick<ExamVersion, 'questions' | 'pageRanges'> = {
    questions: Array.from({ length: 6 }, (_, i) => sampleQuestion(`m${i}`, 'mental-math')),
    pageRanges: [{ start: 0, end: 6 }],
  }
  const m0 = examQuestionCropRect(shortMental, 0)
  const m3 = examQuestionCropRect(shortMental, 3)
  expect(m0.layout).toBe('mental')
  expect(m3.y).toBeLessThan(0.30)
  expect(m3.y + m3.height).toBeLessThan(0.45)
})
