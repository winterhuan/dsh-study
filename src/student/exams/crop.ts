/** Deterministic A4 page-slot crop rectangles for per-question parent photo review. */
import { examPageRanges, type ExamQuestion, type ExamVersion } from './schema.ts'

/** Normalized (0–1) crop rectangle inside one upright A4 exam page photo. */
export interface ExamQuestionCrop {
  pageNumber: number
  x: number
  y: number
  width: number
  height: number
  layout: 'standard' | 'mental' | 'dictation' | 'recitation'
}

const BODY_TOP = 0.14
const BODY_BOTTOM = 0.89
const BODY_HEIGHT = BODY_BOTTOM - BODY_TOP
const PAD_X = 0.02
const PAD_Y = 0.015

function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v))
}

function pageLayout(slice: readonly ExamQuestion[]): ExamQuestionCrop['layout'] {
  if (slice.length > 3 && slice.every(item => item.kind === 'mental-math' && !item.subItems?.length)) return 'mental'
  if (slice.length > 0 && slice.every(item => item.kind === 'dictation')) return 'dictation'
  if (slice.length > 0 && slice.every(item => item.kind === 'recitation')) return 'recitation'
  return 'standard'
}

/** Compute the normalized A4 region for one question index using the fixed printed template geometry.
 * @param version - Sealed or draft ExamVersion.
 * @param questionIndex - 0-based index into `version.questions`.
 * @returns Normalized crop rectangle on the question's printed A4 page.
 */
export function examQuestionCropRect(version: Pick<ExamVersion, 'questions' | 'pageRanges'>, questionIndex: number): ExamQuestionCrop {
  const ranges = examPageRanges(version)
  const pageIdx = Math.max(0, ranges.findIndex(r => questionIndex >= r.start && questionIndex < r.end))
  const range = ranges[pageIdx] ?? { start: 0, end: version.questions.length }
  const slice = version.questions.slice(range.start, range.end)
  const offset = Math.max(0, questionIndex - range.start)
  const layout = pageLayout(slice)

  let cols = 1
  let rows = 3
  if (layout === 'mental') {
    cols = 3
    rows = Math.max(1, Math.ceil(slice.length / 3))
  } else if (layout === 'dictation') {
    cols = 2
    rows = 3
  } else if (layout === 'recitation') {
    cols = 1
    rows = 4
  } else {
    cols = 1
    rows = Math.max(1, Math.min(3, slice.length))
  }

  const col = offset % cols
  const row = Math.floor(offset / cols)
  const cellW = 1 / cols
  const cellH = BODY_HEIGHT / rows
  const x = clamp(col * cellW - PAD_X, 0, 1)
  const y = clamp(BODY_TOP + row * cellH - PAD_Y, 0, 1)
  const right = clamp((col + 1) * cellW + PAD_X, 0, 1)
  const bottom = clamp(BODY_TOP + (row + 1) * cellH + PAD_Y, 0, 1)

  return {
    pageNumber: pageIdx + 1,
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(Math.max(0.05, right - x).toFixed(4)),
    height: Number(Math.max(0.05, bottom - y).toFixed(4)),
    layout,
  }
}
