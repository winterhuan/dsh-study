import { parseColumnArithmetic } from '../../exams/column-calc.ts'
import type { Translate } from '../locales.ts'

/** Only give a local hint for an isolated expression, not numbers inside a word problem. */
export function firstStep(question: string, t: Translate): string | undefined {
  const expression = question.trim().replace(/^(?:请)?(?:用竖式计算|计算|算一算|求值|calculate)[:：\s]*/iu, '')
  if (!/^\d{2,4}\s*[+＋\-－−×*]\s*\d{1,4}\s*[=＝?？_。]*$/u.test(expression)) return
  const problem = parseColumnArithmetic(expression)
  if (!problem) return
  const { a, b, operator } = problem
  if (operator === '-' && a % 10 > 0 && b % 10 > a % 10) {
    return t('compBorrow').replace('{a}', String(a)).replace('{round}', String(a - a % 10))
  }
  return t(operator === '×' ? 'compTimes' : 'compOnes')
}
