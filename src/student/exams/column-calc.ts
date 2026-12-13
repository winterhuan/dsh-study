/** Deterministic parser and step-level diagnostic helper for primary column arithmetic. */

/** Parsed two-operand primary column arithmetic problem (`a + b`, `a - b` or `a × b`). */
export interface ColumnProblem {
  operator: '+' | '-' | '×'
  a: number
  b: number
  expected: number
  /** Columns from left to right (e.g. ['百', '十', '个']). */
  places: string[]
  /** Expected carry (`+`/`×`) or borrow (`-`) flags per column index (same length as `places`). */
  expectedMarks: boolean[]
  /** Expected final digits left-to-right (empty string for leading blank). */
  expectedDigits: string[]
}

/** Structured learner submission captured from the interactive column-arithmetic grid. */
export interface ColumnWorkState {
  digits: string[]
  marks: boolean[]
}

/** Deterministic step diagnosis returned for parent review or tutoring hints (never a final grade). */
export interface ColumnDiagnosis {
  finalValue: string
  isCorrect: boolean
  notes: string[]
}

const PLACE_NAMES = ['万', '千', '百', '十', '个'] as const

/** Extract a positive integer column arithmetic problem (`+`, `-`, `×`) from a question prompt when unambiguous. */
export function parseColumnArithmetic(prompt: string): ColumnProblem | undefined {
  const cleaned = prompt
    .replace(/\\times/gu, '×')
    .replace(/[$]/gu, '')
    .replace(/[＋]/gu, '+')
    .replace(/[－−–—]/gu, '-')
    .replace(/[＊*·]/gu, '×')
    .trim()
  const match = cleaned.match(/(\d{2,4})\s*([+\-×])\s*(\d{1,4})/u)
  if (!match) return undefined
  const a = Number(match[1]), b = Number(match[3])
  const op = match[2] as '+' | '-' | '×'
  if (!Number.isInteger(a) || !Number.isInteger(b)) return undefined
  if (op === '-' && a < b) return undefined
  if (op === '×' && b > 9) return undefined // Single-digit multiplier fits one-row primary column grid cleanly.
  const expected = op === '+' ? a + b : op === '-' ? a - b : a * b
  if (expected > 99999) return undefined

  const width = Math.max(String(a).length, String(b).length, String(expected).length)
  if (width > 5) return undefined
  const places = PLACE_NAMES.slice(PLACE_NAMES.length - width)
  const aDigits = String(a).padStart(width, '0').split('').map(Number)
  const bDigits = String(b).padStart(width, '0').split('').map(Number)
  const expectedStr = String(expected).padStart(width, ' ')
  const expectedDigits = expectedStr.split('').map(ch => ch.trim())
  const expectedMarks = Array.from({ length: width }, () => false)

  if (op === '+') {
    let carry = 0
    for (let i = width - 1; i >= 0; i -= 1) {
      const sum = aDigits[i]! + bDigits[i]! + carry
      carry = sum >= 10 ? 1 : 0
      if (carry && i > 0) expectedMarks[i - 1] = true
    }
  } else if (op === '-') {
    let borrow = 0
    for (let i = width - 1; i >= 0; i -= 1) {
      const diff = aDigits[i]! - borrow - bDigits[i]!
      if (diff < 0) {
        borrow = 1
        if (i > 0) expectedMarks[i - 1] = true
      } else {
        borrow = 0
      }
    }
  } else {
    let carry = 0
    for (let i = width - 1; i >= 0; i -= 1) {
      const prod = aDigits[i]! * b + carry
      carry = Math.floor(prod / 10)
      if (carry > 0 && i > 0) expectedMarks[i - 1] = true
    }
  }
  return { operator: op, a, b, expected, places, expectedMarks, expectedDigits }
}

/** Serialize column grid input into a readable single-line answer preserving carry/borrow notes. */
export function formatColumnWorkAnswer(problem: ColumnProblem, state: ColumnWorkState): string {
  const raw = state.digits.map(d => d.trim()).join('').replace(/^0+(?=\d)/u, '')
  if (!raw) return ''
  const markedPlaces = problem.places.filter((_, idx) => state.marks[idx])
  if (!markedPlaces.length) return raw
  const markLabel = problem.operator === '-' ? '退位点' : '进位'
  return `${raw} [${markLabel}:${markedPlaces.join('、')}]`
}

/** Parse a previously serialized column work answer back into digit and mark arrays. */
export function parseColumnWorkAnswer(problem: ColumnProblem, text: string): ColumnWorkState {
  const width = problem.places.length
  const digits = Array.from({ length: width }, () => '')
  const marks = Array.from({ length: width }, () => false)
  const main = text.split('[')[0]?.trim() ?? ''
  const cleanDigits = main.replace(/[^0-9]/gu, '')
  if (cleanDigits) {
    const padded = cleanDigits.slice(-width).padStart(width, ' ')
    for (let i = 0; i < width; i += 1) digits[i] = padded[i]!.trim()
  }
  const bracket = text.match(/\[(?:退位点|进位):([^\]]+)\]/u)
  if (bracket) {
    const names = bracket[1]!.split(/[、,，\s]+/u)
    for (let i = 0; i < width; i += 1) if (names.includes(problem.places[i]!)) marks[i] = true
  }
  return { digits, marks }
}

/** Deterministically pinpoint carry/borrow or place-value mistakes in a learner's column arithmetic attempt. */
export function diagnoseColumnWork(problem: ColumnProblem, state: ColumnWorkState): ColumnDiagnosis {
  const finalValue = state.digits.map(d => d.trim()).join('').replace(/^0+(?=\d)/u, '')
  const notes: string[] = []
  if (!finalValue) return { finalValue: '', isCorrect: false, notes: ['尚未填写竖式各位数字'] }
  const numeric = Number(finalValue)
  if (numeric === problem.expected) return { finalValue, isCorrect: true, notes: ['竖式结果与算理一致'] }

  const width = problem.places.length
  const padded = finalValue.padStart(width, ' ').split('').map(ch => ch.trim())
  for (let i = width - 1; i >= 0; i -= 1) {
    const place = problem.places[i]!
    const got = padded[i] ?? ''
    const exp = problem.expectedDigits[i] ?? ''
    if (got === exp) continue
    if (problem.operator === '+' && problem.expectedMarks[i] && Number(got || '0') === (Number(exp || '0') + 9) % 10) {
      notes.push(`${place}位可能忘了加上前一位的进位 1`)
    } else if (problem.operator === '-' && problem.expectedMarks[i] && Number(got || '0') === (Number(exp || '0') + 1) % 10) {
      notes.push(`${place}位退位后可能忘了先减 1`)
    } else if (problem.operator === '×' && problem.expectedMarks[i]) {
      notes.push(`${place}位乘积或加上进位时有误`)
    } else {
      notes.push(`${place}位数字与正确结果不一致（当前填 ${got || '空'}）`)
    }
  }
  if (!notes.length) notes.push('最终得数与标准答案不一致，请逐位核对')
  return { finalValue, isCorrect: false, notes }
}
