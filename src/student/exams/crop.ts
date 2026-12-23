/** Deterministic A4 page-slot crop rectangles for per-question parent photo review. */
import { examPageRanges, type ExamVersion } from './schema.ts'
import { computeExamSlotRect, detectExamPageLayout, type ExamPageLayout } from './layout-geometry.ts'

/** Normalized (0–1) crop rectangle inside one upright A4 exam page photo. */
export interface ExamQuestionCrop {
  pageNumber: number
  x: number
  y: number
  width: number
  height: number
  layout: ExamPageLayout
}

/** Compute the normalized A4 region for one question index using the shared printed template geometry.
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
  const layout = detectExamPageLayout(slice)
  const slot = computeExamSlotRect(layout, slice.length, offset)
  return { pageNumber: pageIdx + 1, ...slot, layout }
}
