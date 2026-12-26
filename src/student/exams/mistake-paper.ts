/** Build math/English mistake redo drafts (zero-LLM) and variant consolidation drafts from confirmed mistakes. */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { z } from 'zod'
import { assist } from '../tutoring/assist.ts'
import type { Mistake } from '../mistakes/schema.ts'
import {
  examQuestionKindSchema,
  examVersionSchema,
  inferExamQuestionKind,
  mathDiagramSchema,
  rubricStepSchema,
  SUBJECT_ANSWER_RULES,
  type ExamConcept,
  type ExamQuestion,
  type ExamVersion,
  type MistakeExamRequest,
} from './schema.ts'

/** One confirmed mistake paired with its resolved current textbook concept reference. */
export interface MistakePaperItem {
  revision?: number
  mistake: Mistake
  concept?: ExamConcept
  /** Active subject book used as the paper context when the mistake has no reliable concept link. */
  bookId?: string
  sourceTitle: string
}

function finalizeMistakePaper(request: MistakeExamRequest, subject: 'math' | 'english', bookId: string, label: string, questions: ExamQuestion[]): ExamVersion {
  const totalPoints = Math.round(questions.reduce((acc, q) => acc + q.maxPoints, 0) * 100) / 100
  return examVersionSchema.parse({
    paperId: request.paperId, title: request.title, subject, bookId, firstMode: request.firstMode,
    scopeTitle: `${subject === 'english' ? '英语' : '数学'}${label}（${questions.length} 题）`,
    rules: request.rules, questions, totalPoints,
  })
}

/** Build a zero-LLM redo paper draft directly from confirmed math or English mistakes while hiding prior wrong answers.
 * @param request - Validated mistake exam request (`mode: 'redo'`).
 * @param items - Confirmed mistakes with resolved textbook concepts from the same active book.
 * @param subject - Subject of the mistake set (`'math'` by default for backward compatibility).
 * @returns Validated ExamVersion draft ready for parent review and sealing.
 */
export function buildMistakeRedoDraft(request: MistakeExamRequest, items: readonly MistakePaperItem[], subject: 'math' | 'english' = 'math'): ExamVersion {
  if (!items.length) throw new Error(subject === 'english' ? '请至少选择 1 道已确认的英语错题' : '请至少选择 1 道已确认的数学错题')
  const defaultHint = subject === 'english'
    ? '先核对句意、人称、单复数或时态，再逐字母检查拼写与大小写'
    : '先圈画已知条件与运算符号，完成后记得验算'
  const questions: ExamQuestion[] = items.map((item, index) => {
    const parts = item.mistake.parts
    const splitAccepted = (value: string) => value.split(/\s*\/\s*/u).map(answer => answer.trim()).filter(Boolean).slice(0, 20)
    const groups = parts?.length && parts.every(part => part.reference.trim()) ? parts.map(part => splitAccepted(part.reference)) : undefined
    const ref = groups ? groups.map(group => group.join(' / ')).join(', ') : item.mistake.reference.trim()
    const acceptedAnswers = groups ? groups.map(group => group[0]!) : splitAccepted(ref)
    const tagsNote = item.mistake.errorTags.length ? `（原错因：${item.mistake.errorTags.join('、')}）` : ''
    return {
      id: `r${index + 1}`,
      ...(item.revision ? { mistakeRef: { mistakeId: item.mistake.id, revision: item.revision, mode: 'redo' as const } } : {}),
      kind: parts?.length ? 'fill' : inferExamQuestionKind(subject, item.mistake.stem, ref),
      prompt: item.mistake.stem.trim(),
      options: [],
      maxPoints: request.pointsPerQuestion,
      acceptedAnswers: acceptedAnswers.length ? acceptedAnswers : ['[待家长补充标准答案]'],
      ...(groups ? { subItems: groups.map((answers, partIndex) => ({ id: `p${partIndex + 1}`, prompt: `第 ${partIndex + 1} 空`, acceptedAnswers: answers })) } : {}),
      hint: defaultHint,
      normalizeSpaces: true,
      caseSensitive: false,
      answerRules: { ...SUBJECT_ANSWER_RULES[subject] },
      rubric: `${ref ? `参考答案：${ref}。` : '请家长在封版前核对补充标准答案。'}${tagsNote}原来源：${item.sourceTitle}`,
      concepts: item.concept ? [item.concept] : [],
    }
  })
  const bookId = items.find(item => item.concept)?.concept?.bookId ?? items.find(item => item.bookId)?.bookId
  if (!bookId) throw new Error('错题重做试卷缺少教材上下文')
  return finalizeMistakePaper(request, subject, bookId, '错题重做', questions)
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
  const questions = await assist(ctx, agent, {
    title: `${subject === 'english' ? '英语' : '数学'}错题变式卷 · ${request.title}`,
    timeoutMs,
    instructions,
    content: [{
      type: 'text',
      text: JSON.stringify({
        title: request.title, subject, pointsPerQuestion: request.pointsPerQuestion,
        mistakes: items.map((item, index) => ({ sourceIndex: index, stem: item.mistake.stem, errorTags: item.mistake.errorTags, ...(item.concept ? { conceptTitle: item.concept.conceptTitle } : {}) })),
      }),
    }],
    parse(value) {
      const parsed = variantCandidateSchema.parse(value)
      if (parsed.questions.length !== items.length) throw new Error('变式卷题量与所选错题数量不符，请重试')
      if (new Set(parsed.questions.map(q => q.sourceIndex)).size !== items.length || parsed.questions.some(q => !items[q.sourceIndex])) throw new Error('变式题须逐一对应所选错题')
      return parsed.questions.map((q, index) => {
        const mapped = items[q.sourceIndex]!
        const normalizedSteps = q.rubricSteps && Math.abs(q.rubricSteps.reduce((s, step) => s + step.points, 0) - request.pointsPerQuestion) <= 0.01 ? q.rubricSteps : undefined
        return {
          id: `v${index + 1}`, kind: q.kind, prompt: q.prompt, options: q.kind === 'single-choice' ? q.options : [],
          maxPoints: request.pointsPerQuestion, acceptedAnswers: q.acceptedAnswers, hint: q.hint, normalizeSpaces: true, caseSensitive: false,
          answerRules: { ...SUBJECT_ANSWER_RULES[subject] },
          ...(subject === 'math' && q.mathDiagram ? { mathDiagram: q.mathDiagram } : {}),
          ...(normalizedSteps ? { rubricSteps: normalizedSteps } : {}),
          ...(mapped.revision ? { mistakeRef: { mistakeId: mapped.mistake.id, revision: mapped.revision, mode: 'variant' as const } } : {}),
          rubric: q.rubric, concepts: mapped.concept ? [mapped.concept] : [],
        } satisfies ExamQuestion
      })
    },
  }, signal)
  const bookId = items.find(item => item.concept)?.concept?.bookId ?? items.find(item => item.bookId)?.bookId
  if (!bookId) throw new Error('错题变式试卷缺少教材上下文')
  return finalizeMistakePaper(request, subject, bookId, '错题变式巩固', questions)
}
