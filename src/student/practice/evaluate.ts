/** Deterministic evaluation and progressive local hints shared by Host verification and the zero-wait PracticeRunner. */
import { parseColumnArithmetic } from '../exams/column-calc.ts'
import { evaluatePureArithmetic } from '../exams/math-check.ts'
import type { AnswerRules, ExamQuestion } from '../exams/schema.ts'
import { normalizedAnswer } from '../exams/scoring.ts'
import { phonicsFamilyKeys } from '../vocabulary/phonics.ts'
import type { PracticeCheckKind } from './schema.ts'

/** Deterministic evaluation result for a learner submission. */
export interface PracticeEvaluation {
  outcome: 'correct' | 'incorrect' | 'unknown'
  feedback: string
}

const DEFAULT_ENGLISH_RULES: AnswerRules = {
  caseSensitive: false,
  ignoreSpaces: true,
  ignorePunctuation: true,
  ignoreHyphen: false,
  contractionInsensitive: true,
  normalizeMathOperators: false,
  normalizeTrailingZeros: false,
  normalizeRemainder: false,
  equivalentFractionDecimal: false,
  normalizeUnitAlias: false,
}

const DEFAULT_CHINESE_RULES: AnswerRules = {
  caseSensitive: false,
  ignoreSpaces: true,
  ignorePunctuation: true,
  ignoreHyphen: false,
  contractionInsensitive: false,
  normalizeMathOperators: false,
  normalizeTrailingZeros: false,
  normalizeRemainder: false,
  equivalentFractionDecimal: false,
  normalizeUnitAlias: false,
}

const DEFAULT_MATH_RULES: AnswerRules = {
  caseSensitive: false,
  ignoreSpaces: true,
  ignorePunctuation: false,
  ignoreHyphen: false,
  contractionInsensitive: false,
  normalizeMathOperators: true,
  normalizeTrailingZeros: true,
  normalizeRemainder: true,
  equivalentFractionDecimal: true,
  normalizeUnitAlias: true,
}

function rulesFor(kind: PracticeCheckKind, override?: Partial<AnswerRules>): AnswerRules {
  const base = kind === 'english-spell' ? DEFAULT_ENGLISH_RULES
    : kind === 'chinese-dictate' ? DEFAULT_CHINESE_RULES
      : kind === 'math-expr' ? DEFAULT_MATH_RULES
        : DEFAULT_CHINESE_RULES
  return { ...base, ...override }
}

function dummyQuestion(rules: AnswerRules): ExamQuestion {
  return {
    id: 'practice-check',
    kind: 'fill',
    prompt: '',
    options: [],
    acceptedAnswers: [],
    maxPoints: 1,
    caseSensitive: rules.caseSensitive,
    normalizeSpaces: rules.ignoreSpaces,
    answerRules: rules,
    hint: '',
    rubric: '',
    concepts: [],
  }
}

const MATH_UNIT_ATOM = '(?:km2|m2|dm2|cm2|mm2|m3|dm3|cm3|km|dm|cm|mm|m|kg|mg|g|t|ml|l|min|h|s|[\\p{Script=Han}]{1,8})'
const MATH_UNIT = `${MATH_UNIT_ATOM}(?:/${MATH_UNIT_ATOM})?`
const MATH_NUMBER = '[+-]?\\d+(?:\\.\\d+)?(?:/[+-]?\\d+)?'
const MATH_PLAIN_NUMBER = new RegExp(`^${MATH_NUMBER}$`, 'u')
const MATH_QUANTITY = new RegExp(`^(${MATH_NUMBER})\\s*(?:\\(\\s*(${MATH_UNIT})\\s*\\)|(${MATH_UNIT}))?\\s*。?$`, 'u')

interface ParsedMathAnswer {
  value: string
  unit?: string
}

function canonicalMathNumber(raw: string, rules: AnswerRules): string | undefined {
  const normalized = normalizedAnswer(dummyQuestion(rules), raw)
  if (!normalized) return undefined
  if (rules.equivalentFractionDecimal) return normalized.startsWith('Q:') ? normalized : undefined
  if (!MATH_PLAIN_NUMBER.test(normalized) || /\/[+-]?0+$/u.test(normalized)) return undefined
  return normalized
}

/** Parse a normalized `math-expr` string into an arithmetically verified numeric value and optional unit. */
function parseMathAnswer(normalized: string, rules: AnswerRules): ParsedMathAnswer | undefined {
  if (!normalized) return undefined
  if (normalized.startsWith('Q:')) return { value: normalized }
  if (normalized.includes('=')) {
    const parts = normalized.split('=').map(part => part.trim())
    if (parts.length < 2 || parts.some(part => !part)) return undefined
    const rhs = parts[parts.length - 1]!.match(MATH_QUANTITY)
    if (!rhs) return undefined
    const value = canonicalMathNumber(rhs[1]!, rules)
    if (!value) return undefined
    for (let i = 0; i < parts.length - 1; i += 1) {
      const side = parts[i]!
      const evaluated = evaluatePureArithmetic(side) ?? (MATH_PLAIN_NUMBER.test(side) ? side : undefined)
      if (!evaluated || canonicalMathNumber(evaluated, rules) !== value) return undefined
    }
    const unit = rhs[2] ?? rhs[3]
    return unit ? { value, unit } : { value }
  }
  const computed = evaluatePureArithmetic(normalized)
  if (computed) {
    const value = canonicalMathNumber(computed, rules)
    return value ? { value } : undefined
  }
  const quantity = normalized.match(MATH_QUANTITY)
  if (!quantity) return undefined
  const value = canonicalMathNumber(quantity[1]!, rules)
  if (!value) return undefined
  const unit = quantity[2] ?? quantity[3]
  return unit ? { value, unit } : { value }
}

/** Normalize one answer string using the shared exam scoring rules.
 * @param kind - Deterministic check category.
 * @param value - Raw learner or reference answer.
 * @param override - Optional per-item rule overrides.
 * @returns Canonical normalized string.
 */
export function normalizePracticeAnswer(kind: PracticeCheckKind, value: string, override?: Partial<AnswerRules>): string {
  const rules = rulesFor(kind, override)
  const normalized = normalizedAnswer(dummyQuestion(rules), value)
  if (kind === 'math-expr') {
    const parsed = parseMathAnswer(normalized, rules)
    if (parsed) return parsed.unit ? `${parsed.value}|${parsed.unit}` : parsed.value
  }
  return normalized
}

/** Deterministically check an objective learner answer; audio-only or self-check items stay honest.
 * @param input - Learner answer, check mode, accepted answers and optional self-review outcome.
 * @returns Honest outcome and concise deterministic feedback.
 */
export function evaluatePracticeAnswer(input: {
  answer: string
  recording?: boolean
  checkKind: PracticeCheckKind
  acceptedAnswers?: readonly string[]
  answerRules?: Partial<AnswerRules>
  selfOutcome?: 'correct' | 'incorrect' | 'unknown'
}): PracticeEvaluation {
  const trimmed = input.answer.trim()
  if (!trimmed && input.recording) {
    return { outcome: 'unknown', feedback: '已记录本次跟读录音；语音不自动判分，请回放自查或请老师听读指导。' }
  }
  if (!trimmed) {
    return { outcome: 'unknown', feedback: '尚未填写作答内容。' }
  }
  const accepted = (input.acceptedAnswers ?? []).map(item => item.trim()).filter(Boolean)
  if (input.checkKind === 'self-check' || !accepted.length) {
    const outcome = input.selfOutcome ?? 'unknown'
    return {
      outcome,
      feedback: outcome === 'correct'
        ? '已记录自查通过。'
        : outcome === 'incorrect'
          ? '已记录待巩固，可点「请老师讲这题」继续补讲。'
          : '已记录真实作答，等待核对或老师点评。',
    }
  }
  const actual = normalizePracticeAnswer(input.checkKind, trimmed, input.answerRules)
  let matched = accepted.some(candidate => normalizePracticeAnswer(input.checkKind, candidate, input.answerRules) === actual)
  if (!matched && input.checkKind === 'math-expr') {
    const rules = rulesFor('math-expr', input.answerRules)
    const actualParsed = parseMathAnswer(normalizedAnswer(dummyQuestion(rules), trimmed), rules)
    if (actualParsed?.unit) {
      const candidateParsed = accepted
        .map(candidate => parseMathAnswer(normalizedAnswer(dummyQuestion(rules), candidate), rules))
        .filter((item): item is ParsedMathAnswer => item !== undefined)
      const expectedUnits = new Set(candidateParsed.map(item => item.unit).filter((unit): unit is string => Boolean(unit)))
      if (expectedUnits.size === 0 || expectedUnits.has(actualParsed.unit)) {
        matched = candidateParsed.some(candidate => !candidate.unit && candidate.value === actualParsed.value)
      }
    }
  }
  if (matched) {
    return { outcome: 'correct', feedback: '答对了！' }
  }
  if (input.checkKind === 'english-spell') {
    const target = accepted[0]!
    return { outcome: 'incorrect', feedback: englishSpellDiffHint(trimmed, target) }
  }
  if (input.checkKind === 'chinese-dictate') {
    return { outcome: 'incorrect', feedback: '字形或个别汉字有出入，先看看提示再试一次，或点击「请老师讲这题」。' }
  }
  if (input.checkKind === 'math-expr') {
    return { outcome: 'incorrect', feedback: '结果还不一致，检查一下运算顺序、进退位或单位，再试一次。' }
  }
  return { outcome: 'incorrect', feedback: '答案还不一致，可以看看最小提示再试一次。' }
}

/** Build a non-spoiler spelling hint showing length/prefix mismatch without revealing the full word. */
function englishSpellDiffHint(attempt: string, target: string): string {
  const a = attempt.trim().toLowerCase()
  const b = target.trim().toLowerCase()
  if (a.length !== b.length) {
    return `拼写字母数不太一样（目标共 ${b.length} 个字符），再读一遍发音试试。`
  }
  let diffs = 0
  for (let i = 0; i < b.length; i += 1) {
    if (a[i] !== b[i]) diffs += 1
  }
  return diffs === 1
    ? '很接近了！只有 1 个字母不太一样，再核对一遍拼写。'
    : `有 ${diffs} 处字母不太一样，可以先听读音或查看拼读提示。`
}

/** Build progressive non-spoiler local hints for an English vocabulary term.
 * @param term - Target English word or phrase.
 * @param sentence - Optional confirmed textbook sentence containing the term.
 * @returns Ordered hints from smallest phonics cue to masked sentence context.
 */
export function buildEnglishWordHints(term: string, sentence?: string): { hints: string[]; phonics: string[] } {
  const clean = term.trim()
  const phonics = phonicsFamilyKeys(clean)
  const hints: string[] = []
  if (phonics.length) {
    hints.push(`自然拼读线索：注意字母组合 ${phonics.join(' / ')}`)
  }
  if (clean.length >= 2) {
    const masked = clean.split(/\s+/u).map(part => {
      if (part.length <= 2) return part[0] + '_'
      return part[0] + '_'.repeat(Math.max(1, part.length - 2)) + part[part.length - 1]
    }).join(' ')
    hints.push(`首尾字母与长度提示：${masked}（共 ${clean.length} 个字符）`)
  }
  if (sentence?.trim()) {
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
    const cloze = sentence.replace(new RegExp(escaped, 'giu'), '______')
    if (cloze !== sentence) hints.push(`课本原句语境：${cloze}`)
  }
  return { hints: hints.slice(0, 3), phonics }
}

/** Build progressive non-spoiler local hints for a Chinese wordbook entry.
 * @param term - Target Chinese word or character.
 * @param pinyin - Optional verified textbook pinyin.
 * @param meaning - Optional explanation.
 * @param sentence - Optional confirmed textbook sentence.
 * @returns Ordered non-spoiler hints.
 */
export function buildChineseWordHints(term: string, pinyin?: string, meaning?: string, sentence?: string): string[] {
  const clean = term.trim()
  const hints: string[] = []
  if (pinyin?.trim()) hints.push(`核对拼音线索：${pinyin.trim()}（共 ${clean.length} 字）`)
  else hints.push(`字数提示：共 ${clean.length} 个字`)
  if (meaning?.trim()) hints.push(`词义线索：${meaning.trim()}`)
  if (sentence?.trim()) {
    const escaped = clean.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')
    const cloze = sentence.replace(new RegExp(escaped, 'gu'), '（　）'.repeat(Math.min(4, Math.max(1, clean.length))))
    if (cloze !== sentence) hints.push(`课本原句：${cloze}`)
  }
  return hints.slice(0, 3)
}

/** Build progressive local hints for a math notebook entry or objective mistake.
 * @param stem - Question stem or math formula title.
 * @param opts - Optional note, excerpt, or formula expression.
 * @returns Ordered non-spoiler first-step hints.
 */
export function buildMathHints(stem: string, opts?: { note?: string; excerpt?: string; expression?: string }): string[] {
  const hints: string[] = []
  const col = parseColumnArithmetic(stem)
  if (col) {
    if (col.operator === '-' && col.a % 10 > 0 && col.b % 10 > col.a % 10) {
      hints.push(`先看个位不够减：把 ${col.a} 拆成 ${col.a - col.a % 10} 和 ${col.a % 10}，想一想向十位借 1 后个位是多少？`)
    } else if (col.operator === '×') {
      hints.push('先对齐数位，从低位乘起，注意每次进位。')
    } else {
      hints.push('先对齐个位和十位，从个位算起，检查有没有进位或退位。')
    }
  }
  if (opts?.excerpt?.trim()) hints.push(`课本提示：${opts.excerpt.trim().slice(0, 120)}`)
  if (opts?.note?.trim()) hints.push(`易错提醒：${opts.note.trim().slice(0, 120)}`)
  if (!hints.length && opts?.expression?.trim()) {
    const firstPart = opts.expression.split(/[=＝:：]/u)[0]?.trim()
    if (firstPart && firstPart !== opts.expression.trim()) {
      hints.push(`先回想等式左边「${firstPart}」对应的关系或进率。`)
    }
  }
  return hints.slice(0, 3)
}

/** Decide whether a mistake's reference answer can be objectively checked locally.
 * @param reference - Confirmed reference answer string from the mistake store.
 * @param subject - Mistake subject.
 * @returns Check kind and accepted answers when deterministically checkable, else self-check.
 */
export function classifyMistakeCheck(reference: string, subject: 'chinese' | 'math' | 'english' | 'other'): {
  checkKind: PracticeCheckKind
  acceptedAnswers: string[]
} {
  const clean = reference.trim()
  if (!clean || clean.length > 80 || /\n/u.test(clean)) {
    return { checkKind: 'self-check', acceptedAnswers: [] }
  }
  if (subject === 'math') {
    if (/^[+-]?\d+(?:\.\d+)?(?:\s*\/\s*\d+)?(?:\s*(?:cm2|m2|dm2|km2|mm2|cm3|m3|dm3|cm|dm|mm|km|m|kg|mg|g|t|ml|l|h|min|s|元|角|分|个|本|只|人|辆|棵|米|厘米|分米|毫米|千米|公里|千克|克|吨|升|毫升|小时|分钟|秒|平方厘米|平方分米|平方米|平方千米))?$/iu.test(clean) || evaluatePureArithmetic(clean)) {
      return { checkKind: 'math-expr', acceptedAnswers: [clean] }
    }
    if (/^[A-Da-d]$|^(?:对|错|√|×|true|false)$/iu.test(clean)) {
      return { checkKind: 'exact', acceptedAnswers: [clean] }
    }
    return { checkKind: 'self-check', acceptedAnswers: [] }
  }
  if (subject === 'english') {
    if (/^[A-Za-z][A-Za-z0-9\s'’.,?!-]{0,60}$/u.test(clean) && clean.split(/\s+/u).length <= 6) {
      return { checkKind: 'english-spell', acceptedAnswers: [clean] }
    }
    return { checkKind: 'self-check', acceptedAnswers: [] }
  }
  if (subject === 'chinese') {
    if (/^[\p{Script=Han}A-Za-z0-9，。？！、；：""''（）\s]{1,24}$/u.test(clean) && !/[；。].+[；。]/u.test(clean)) {
      return { checkKind: 'chinese-dictate', acceptedAnswers: [clean] }
    }
    return { checkKind: 'self-check', acceptedAnswers: [] }
  }
  return { checkKind: 'self-check', acceptedAnswers: [] }
}
