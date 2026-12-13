/** Source-backed question generation; all output remains an editable parent-review draft. */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import { z } from 'zod'
import { assist } from '../tutoring/assist.ts'
import { examQuestionKindSchema, examQuestionSchema, mathDiagramSchema, rubricStepSchema, type ExamGenerationRequest, type ExamQuestion, type ExamConcept } from './schema.ts'

/** Verified textbook content and the exact concept reference retained by each question. */
export interface ExamGenerationMaterial { reference: ExamConcept; definition: string; example: string; text: string }
const candidateSchema = z.object({ questions: z.array(z.object({
  kind: examQuestionKindSchema,
  prompt: z.string().trim().min(1).max(4000), options: z.array(z.string().trim().min(1).max(400)).max(12),
  acceptedAnswers: z.array(z.string().trim().min(1).max(400)).min(1).max(20),
  hint: z.string().max(2000), rubric: z.string().trim().min(1).max(2000), conceptId: z.string().min(1).max(80),
  mathDiagram: mathDiagramSchema.optional(),
  rubricSteps: z.array(rubricStepSchema).min(1).max(8).optional(),
}).strict()).min(1).max(50) }).strict()

/** Validate model output against the parent's count, kinds and verified source set. */
export function parseExamQuestions(value: unknown, input: ExamGenerationRequest, materials: ExamGenerationMaterial[]): ExamQuestion[] {
  const candidate = candidateSchema.parse(value), concepts = new Map(materials.map(item => [item.reference.conceptId, item]))
  if (candidate.questions.length !== input.questionCount || candidate.questions.some(question => !input.questionKinds.includes(question.kind) || !concepts.has(question.conceptId))) throw new Error('生成题目与所选范围或题量不符，请重试')
  const basePoints = Math.floor(input.totalPoints / input.questionCount * 100) / 100
  const isMath = input.subject === 'math'
  return candidate.questions.map(({ conceptId, rubricSteps, mathDiagram, ...question }, index) => {
    const maxPoints = index === candidate.questions.length - 1 ? Math.round((input.totalPoints - basePoints * index) * 100) / 100 : basePoints
    const normalizedSteps = rubricSteps && Math.abs(rubricSteps.reduce((acc, s) => acc + s.points, 0) - maxPoints) <= 0.01 ? rubricSteps : undefined
    const mathCalcKind = isMath && (question.kind === 'calculation' || question.kind === 'mental-math' || question.kind === 'written-calculation' || question.kind === 'word-problem')
    return examQuestionSchema.parse({
      id: `q${index + 1}`, ...question,
      ...(isMath && mathDiagram ? { mathDiagram } : {}),
      ...(normalizedSteps ? { rubricSteps: normalizedSteps } : {}),
      maxPoints,
      normalizeSpaces: true, caseSensitive: false,
      answerRules: {
        caseSensitive: false,
        ignoreSpaces: true,
        ignorePunctuation: input.subject === 'english',
        ignoreHyphen: input.subject === 'english',
        contractionInsensitive: input.subject === 'english',
        ...(mathCalcKind ? { normalizeMathOperators: true, normalizeTrailingZeros: true, normalizeRemainder: true, equivalentFractionDecimal: false, normalizeUnitAlias: false } : {}),
      },
      concepts: [concepts.get(conceptId)!.reference],
    })
  })
}

/** Generate through the existing restricted assistance session and retain its native log. */
export async function generateExamQuestions(ctx: Context, agent: Agent, input: ExamGenerationRequest, materials: ExamGenerationMaterial[], timeoutMs: number, signal: AbortSignal): Promise<ExamQuestion[]> {
  const mathGuidance = input.subject === 'math'
    ? ' For math papers: keep all numbers strictly within the textbook grade level (never produce out-of-scope negative results or unrounded repeating decimals without stating rounding), use clean LaTeX for fractions and operators, and write step-by-step arithmetic verification in rubric so every accepted answer is double-checked. When a visual figure helps (clock time, number line, unit-square grid, labeled shape, bar model or bar chart), attach a deterministic mathDiagram JSON object instead of referencing unseen images. For word-problem items, provide clear step breakdown (equation setup, calculation, unit and statement) in rubric.'
    : ''
  return assist(ctx, agent, {
    title: `试卷草稿 · ${input.title}`, timeoutMs,
    instructions: 'Create age-appropriate questions from the supplied verified textbook concepts and excerpts. Return JSON {questions:[{kind,prompt,options,acceptedAnswers,hint,rubric,conceptId}]}. Use exactly the requested count and question kinds, with one supplied conceptId per question. Accepted answers must be supported by the source. Use short prompts and no unseen diagrams, essays, handwriting judgments or complex partial-credit steps. Single choice: 2–5 distinct options and exactly one accepted answer copied from an option. Other kinds: options is empty. True-false: accept true or false in the source language. For fill-in answers, include common spelling variants that the source supports. Supply a concise scoring guide and a hint that does not reveal the answer.' + mathGuidance + ' This is a draft for a parent to review, not an assessment of a learner.',
    content: [{ type: 'text', text: JSON.stringify({ request: { title: input.title, subject: input.subject, scopeTitle: input.scopeTitle, rules: input.rules, questionKinds: input.questionKinds, questionCount: input.questionCount }, concepts: materials }) }],
    parse: value => parseExamQuestions(value, input, materials),
  }, signal)
}
