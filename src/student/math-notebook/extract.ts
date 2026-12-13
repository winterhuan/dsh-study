/** Conservative candidate extraction from confirmed math textbook Markdown. */
import {
  inferMathNotebookCategory,
  normalizeMathNotebookTitle,
  validMathNotebookTitle,
  type MathNotebookCategory,
  type MathNotebookSource,
} from './schema.ts'

/** One unconfirmed candidate extracted from a math textbook page for parent review. */
export interface ExtractedMathNotebookCandidate {
  title: string
  category: MathNotebookCategory
  expression: string
  example: string
  source: MathNotebookSource
  alreadySaved?: boolean
}

const SECTION_HEADING = /^#{2,3}\s+(.+)$/u
const FORMULA_SECTIONS = /^(?:概念与公式|整理和复习|小结|规律|公式|运算律|单位换算)$/u
const PITFALL_HINT = /(?:注意|易错|切忌|不要忘记|容易错)/u
const UNIT_LINE = /(?:1\s*(?:千米|米|分米|厘米|毫米|吨|千克|克|时|分|元|角|公顷|平方米|平方分米|平方厘米|立方米|立方分米|立方厘米|升|毫升|km|m|dm|cm|mm|t|kg|g|L|mL)\s*[=＝]\s*\d+)/u
const EQUATION_LINE = /(?:[=＝]|\\frac|\$\$?[^$]+\$\$?)/u

function stripMarkdown(line: string): string {
  return line
    .replace(/^[-*+]\s+/u, '')
    .replace(/^\d+[.、)]\s+/u, '')
    .replace(/^>\s*/u, '')
    .replace(/\*\*(.+?)\*\*/gu, '$1')
    .trim()
}

function splitTitleAndBody(clean: string): { title: string; expression: string } {
  const colon = clean.match(/^([^：:]{2,40})[：:]\s*(.+)$/u)
  if (colon) return { title: colon[1]!.trim().slice(0, 80), expression: colon[2]!.trim().slice(0, 1000) }
  const eq = clean.indexOf('=')
  const fullEq = clean.indexOf('＝')
  const splitAt = eq > 0 && fullEq > 0 ? Math.min(eq, fullEq) : Math.max(eq, fullEq)
  if (splitAt > 1 && splitAt <= 40) {
    return { title: clean.slice(0, splitAt).trim().slice(0, 80), expression: clean.slice(0, 1000) }
  }
  return { title: clean.slice(0, 48).trim(), expression: clean.slice(0, 1000) }
}

/** Extract conservative math formula, unit, method and pitfall candidates without calling a model.
 * @param markdown - Confirmed math textbook page Markdown.
 * @param source - Verified page source identity without excerpt.
 * @returns Deduplicated candidate list capped at 60 items per page.
 */
export function extractMathNotebookFromMarkdown(
  markdown: string,
  source: Omit<MathNotebookSource, 'excerpt'>,
): ExtractedMathNotebookCandidate[] {
  const lines = markdown.split(/\r?\n/u)
  const results: ExtractedMathNotebookCandidate[] = []
  const seen = new Set<string>()
  let inTargetSection = false

  function push(title: string, category: MathNotebookCategory, expression: string, rawLine: string) {
    const cleanTitle = title.trim().slice(0, 80)
    if (!validMathNotebookTitle(cleanTitle)) return
    const key = `${category}:${normalizeMathNotebookTitle(cleanTitle)}`
    if (seen.has(key) || results.length >= 60) return
    seen.add(key)
    results.push({
      title: cleanTitle,
      category,
      expression: expression.trim().slice(0, 1000),
      example: '',
      source: { ...source, excerpt: rawLine.trim().slice(0, 500) },
    })
  }

  for (const raw of lines) {
    const trimmed = raw.trim()
    if (!trimmed || trimmed.startsWith('![') || trimmed.startsWith('---')) continue
    const heading = trimmed.match(SECTION_HEADING)
    if (heading) {
      inTargetSection = FORMULA_SECTIONS.test(heading[1]!.trim())
      continue
    }
    const clean = stripMarkdown(trimmed)
    if (clean.length < 3 || clean.length > 500) continue
    if (clean.includes('□') || clean.includes('（  ）') || /[？?]$/u.test(clean)) continue

    if (UNIT_LINE.test(clean)) {
      const { title, expression } = splitTitleAndBody(clean)
      push(title, 'unit', expression, clean)
      continue
    }
    if (inTargetSection) {
      const { title, expression } = splitTitleAndBody(clean)
      const category = inferMathNotebookCategory(clean)
      push(title, category, expression, clean)
      continue
    }
    if (PITFALL_HINT.test(clean) && clean.length >= 6) {
      const { title, expression } = splitTitleAndBody(clean)
      push(title, 'pitfall', expression, clean)
      continue
    }
    if (EQUATION_LINE.test(clean) && /(?:周长|面积|体积|公式|交换律|结合律|分配律|商不变|性质|关系)/u.test(clean)) {
      const { title, expression } = splitTitleAndBody(clean)
      push(title, 'formula', expression, clean)
    }
  }
  return results
}
