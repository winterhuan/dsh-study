/** Fixed-version answer matching shared by online submissions and transcribed paper answers. */
import type { ExamQuestion, ReviewedAnswer } from './schema.ts'

/** Only the sealed rules determine a suggestion; final results require parent confirmation. */
export function normalizedAnswer(question: ExamQuestion, value: string): string {
  const rules = question.answerRules ?? { caseSensitive: question.caseSensitive, ignoreSpaces: question.normalizeSpaces, ignorePunctuation: false, ignoreHyphen: false, contractionInsensitive: false }
  let text = value.normalize('NFKC').trim()
  if (!rules.caseSensitive) text = text.toLowerCase()
  if (rules.contractionInsensitive) text = text.replace(/['’]/gu, '')
  if (rules.ignoreHyphen) text = text.replace(/[-‐‑‒–—]/gu, ' ')
  if (rules.ignorePunctuation) text = text.replace(/[.,;:!?"“”‘’()[\]{}]/gu, ' ')
  return rules.ignoreSpaces ? text.replace(/\s+/gu, '') : text.replace(/\s+/gu, ' ').trim()
}

/** Only the sealed rules determine a suggestion; final results require parent confirmation. */
export function scoreExamAnswer(question: ExamQuestion, response: string): ReviewedAnswer {
  if (!response.trim()) return { questionId: question.id, response, status: 'blank', score: 0, reason: '已确认未作答' }
  const normalize = (value: string) => normalizedAnswer(question, value)
  const matches = question.acceptedAnswers.some(value => normalize(value) === normalize(response))
  return { questionId: question.id, response, status: matches ? 'correct' : 'incorrect', score: matches ? question.maxPoints : 0,
    reason: matches ? '符合固定版本的可接受答案' : '未匹配固定版本的可接受答案，请核对' }
}
