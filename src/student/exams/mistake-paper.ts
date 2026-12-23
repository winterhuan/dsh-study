/** Build math mistake redo drafts (zero-LLM) and variant consolidation drafts from confirmed math mistakes. */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { z } from 'zod'
import { assist } from '../tutoring/assist.ts'
import { resolveStudyModel } from '../fast-model/service.ts'
import type { Mistake } from '../mistakes/schema.ts'
import {
  examQuestionKindSchema,
  examVersionSchema,
  mathDiagramSchema,
  rubricStepSchema,
  type ExamConcept,
  type ExamQuestion,
  type ExamVersion,
  type MistakeExamRequest,
} from './schema.ts'

/** One confirmed math mistake paired with its resolved current textbook concept reference. */
export interface MistakePaperItem {
  mistake: Mistake
  concept: ExamConcept
  sourceTitle: string
}

const MATH_DEFAULT_RULES = {
  caseSensitive: false,
  ignoreSpaces: true,
  ignorePunctuation: false,
  ignoreHyphen: false,
  contractionInsensitive: false,
  normalizeMathOperators: true,
  normalizeTrailingZeros: true,
  normalizeRemainder: true,
  equivalentFractionDecimal: false,
  normalizeUnitAlias: false,
} as const

const ENGLISH_DEFAULT_RULES = {
  caseSensitive: false,
  ignoreSpaces: true,
  ignorePunctuation: true,
  ignoreHyphen: true,
  contractionInsensitive: true,
  normalizeMathOperators: false,
  normalizeTrailingZeros: false,
  normalizeRemainder: false,
  equivalentFractionDecimal: false,
  normalizeUnitAlias: false,
} as const

function inferMathQuestionKind(stem: string): ExamQuestion['kind'] {
  if (/竖式|脱式/u.test(stem)) return 'written-calculation'
  if (stem.length >= 28 || /问[:：]|一共|还剩|原来|多少[个盆米元只本页]/u.test(stem)) return 'word-problem'
  return 'calculation'
}

function inferEnglishQuestionKind(stem: string, reference: string): ExamQuestion['kind'] {
  if (/_{2,}|\(\s*\)|（\s*）/u.test(stem)) return 'fill'
  if (reference.split(/\s+/u).filter(Boolean).length >= 5 || /仿写|改写|回答|write|answer/iu.test(stem)) return 'short-answer'
  return 'fill'
}

/** Build a zero-LLM redo paper draft directly from confirmed math or English mistakes while hiding prior wrong answers.
 * @param request - Validated mistake exam request (`mode: 'redo'`).
 * @param items - Confirmed mistakes with resolved textbook concepts from the same active book.
 * @param subject - Subject of the mistake set (`'math'` by default for backward compatibility).
 * @returns Validated ExamVersion draft ready for parent review and sealing.
 */
export function buildMistakeRedoDraft(request: MistakeExamRequest, items: readonly MistakePaperItem[], subject: 'math' | 'english' = 'math'): ExamVersion {
  if (!items.length) throw new Error(subject === 'english' ? '请至少选择 1 道已确认的英语错题' : '请至少选择 1 道已确认的数学错题')
  const bookId = items[0]!.concept.bookId
  const questions: ExamQuestion[] = items.map((item, index) => {
    const ref = item.mistake.reference.trim()
    const kind = subject === 'english' ? inferEnglishQuestionKind(item.mistake.stem, ref) : inferMathQuestionKind(item.mistake.stem)
    const acceptedAnswers = ref ? ref.split(/\r?\n|\s*\/\s*/u).map(s => s.trim()).filter(Boolean).slice(0, 10) : ['[待家长补充标准答案]']
    const tagsNote = item.mistake.errorTags.length ? `（原错因：${item.mistake.errorTags.join('、')}）` : ''
    const defaultHint = subject === 'english'
      ? '先核对句意、人称、单复数或时态，再逐字母检查拼写与大小写'
      : '先圈画已知条件与运算符号，完成后记得验算'
    return {
      id: `r${index + 1}`,
      kind,
      prompt: item.mistake.stem.trim(),
      options: [],
      maxPoints: request.pointsPerQuestion,
      acceptedAnswers: acceptedAnswers.length ? acceptedAnswers : ['[待家长补充标准答案]'],
      hint: item.mistake.note.trim() ? `易错提醒：${item.mistake.note.trim().slice(0, 200)}` : defaultHint,
      normalizeSpaces: true,
      caseSensitive: false,
      answerRules: subject === 'english' ? { ...ENGLISH_DEFAULT_RULES } : { ...MATH_DEFAULT_RULES },
      rubric: `${ref ? `参考答案：${ref}。` : '请家长在封版前核对补充标准答案。'}${tagsNote}原来源：${item.sourceTitle}`,
      concepts: [item.concept],
    }
  })
  const totalPoints = Math.round(questions.reduce((acc, q) => acc + q.maxPoints, 0) * 100) / 100
  return examVersionSchema.parse({
    paperId: request.paperId,
    title: request.title,
    subject,
    bookId,
    firstMode: request.firstMode,
    scopeTitle: subject === 'english' ? `英语错题重做（${questions.length} 题）` : `数学错题重做（${questions.length} 题）`,
    rules: request.rules,
    questions,
    totalPoints,
  })
}

const variantCandidateSchema = z.object({
  questions: z.array(z.object({
    kind: examQuestionKindSchema,
    prompt: z.string().trim().min(1).max(4000),
    options: z.array(z.string().trim().min(1).max(400)).max(12).default([]),
    acceptedAnswers: z.array(z.string().trim().min(1).max(400)).min(1).max(20),
    hint: z.string().max(2000).default(''),
    rubric: z.string().trim().min(1).max(2000),
    sourceIndex: z.number().int().min(0).max(19),
    mathDiagram: mathDiagramSchema.optional(),
    rubricSteps: z.array(rubricStepSchema).min(1).max(8).optional(),
  }).strict()).min(1).max(20),
}).strict()

/** Generate a transfer-variant consolidation draft from confirmed math or English mistakes through a restricted native session. */
export async function generateMistakeVariantDraft(
  ctx: Context,
  agent: Agent,
  request: MistakeExamRequest,
  items: readonly MistakePaperItem[],
  timeoutMs: number,
  signal: AbortSignal,
  subject: 'math' | 'english' = 'math',
): Promise<ExamVersion> {
  if (!items.length) throw new Error(subject === 'english' ? '请至少选择 1 道已确认的英语错题' : '请至少选择 1 道已确认的数学错题')
  const bookId = items[0]!.concept.bookId
  const instructions = subject === 'english'
    ? 'Create ONE fresh transfer-variant primary English question for EACH supplied mistake (same count, matching sourceIndex 0..N-1). ' +
      'Preserve the core English grammar, sentence pattern, vocabulary or spelling focus reflected in errorTags, but change the subject pronoun, daily-life context, time expression or lexical slot using age-appropriate primary vocabulary so the learner cannot rely on memorizing the old answer. ' +
      'Never reference unseen images or introduce out-of-scope advanced vocabulary. Double-check acceptedAnswers and include supported contraction or spelling variants when appropriate. ' +
      'Return JSON {questions:[{kind,prompt,options,acceptedAnswers,hint,rubric,sourceIndex,rubricSteps?}]}. ' +
      'Valid kinds: single-choice, true-false, fill, short-answer. Non-single-choice questions must have empty options.'
    : 'Create ONE fresh transfer-variant primary math question for EACH supplied mistake (same count, matching sourceIndex 0..N-1). ' +
      'Preserve the core math concept and the exact error trap reflected in errorTags, but change numbers and context to grade-appropriate values so the learner cannot rely on memorizing the old answer. ' +
      'Never include out-of-scope negative results or unrounded repeating decimals. Use clean LaTeX ($...$) for formulas. ' +
      'You may attach an optional deterministic mathDiagram JSON (clock, number-line, grid-shape, labeled-shape, bar-model or bar-chart) when a diagram clarifies the question; never reference unseen images. ' +
      'Write step-by-step arithmetic verification in rubric and double-check acceptedAnswers. Return JSON {questions:[{kind,prompt,options,acceptedAnswers,hint,rubric,sourceIndex,mathDiagram?,rubricSteps?}]}. ' +
      'Valid kinds: single-choice, true-false, fill, calculation, mental-math, written-calculation, word-problem. Non-single-choice questions must have empty options.'
  const route = resolveStudyModel(ctx, agent, 'exam')
  const questions = await assist(ctx, agent, {
    title: `${subject === 'english' ? '英语' : '数学'}错题变式卷 · ${request.title}`,
    timeoutMs,
    ...(route ? { route } : {}),
    instructions,
    content: [{
      type: 'text',
      text: JSON.stringify({
        title: request.title,
        subject,
        pointsPerQuestion: request.pointsPerQuestion,
        mistakes: items.map((item, index) => ({
          sourceIndex: index,
          stem: item.mistake.stem,
          errorTags: item.mistake.errorTags,
          conceptTitle: item.concept.conceptTitle,
        })),
      }),
    }],
    parse(value) {
      const parsed = variantCandidateSchema.parse(value)
      if (parsed.questions.length !== items.length) throw new Error('变式卷题量与所选错题数量不符，请重试')
      return parsed.questions.map((q, index) => {
        const mapped = items[q.sourceIndex] ?? items[index]!
        const normalizedSteps = q.rubricSteps && Math.abs(q.rubricSteps.reduce((s, step) => s + step.points, 0) - request.pointsPerQuestion) <= 0.01 ? q.rubricSteps : undefined
        return {
          id: `v${index + 1}`,
          kind: q.kind,
          prompt: q.prompt,
          options: q.kind === 'single-choice' ? q.options : [],
          maxPoints: request.pointsPerQuestion,
          acceptedAnswers: q.acceptedAnswers,
          hint: q.hint,
          normalizeSpaces: true,
          caseSensitive: false,
          answerRules: subject === 'english' ? { ...ENGLISH_DEFAULT_RULES } : { ...MATH_DEFAULT_RULES },
          ...(subject === 'math' && q.mathDiagram ? { mathDiagram: q.mathDiagram } : {}),
          ...(normalizedSteps ? { rubricSteps: normalizedSteps } : {}),
          rubric: q.rubric,
          concepts: [mapped.concept],
        } satisfies ExamQuestion
      })
    },
  }, signal)
  const totalPoints = Math.round(questions.reduce((acc, q) => acc + q.maxPoints, 0) * 100) / 100
  return examVersionSchema.parse({
    paperId: request.paperId,
    title: request.title,
    subject,
    bookId,
    firstMode: request.firstMode,
    scopeTitle: subject === 'english' ? `英语错题变式巩固（${questions.length} 题）` : `数学错题变式巩固（${questions.length} 题）`,
    rules: request.rules,
    questions,
    totalPoints,
  })
}
