/** Single source of truth for printed A4 exam page layouts and per-question crop geometry. */
import type { ExamQuestion } from './schema.ts'

/** Printed A4 grid layout variant shared between CSS rendering and server/client crop coordinates. */
export type ExamPageLayout = 'standard' | 'mental' | 'dictation' | 'recitation'

/** Fixed A4 body bounds and layout row/column counts matching the printed exam stylesheet. */
export const EXAM_LAYOUT_GEOMETRY = {
  bodyTop: 0.14,
  bodyBottom: 0.89,
  padX: 0.02,
  padY: 0.015,
  standard: { cols: 1, fixedRows: 3 },
  dictation: { cols: 2, fixedRows: 3 },
  recitation: { cols: 1, fixedRows: 4 },
  mental: { cols: 3, maxRowStep: 0.115 },
} as const

/** Determine which A4 grid layout a page slice uses for both printing and photo cropping. */
export function detectExamPageLayout(slice: readonly ExamQuestion[]): ExamPageLayout {
  if (slice.length > 3 && slice.every(item => item.kind === 'mental-math' && !item.subItems?.length)) return 'mental'
  if (slice.length > 0 && slice.every(item => item.kind === 'dictation')) return 'dictation'
  if (slice.length > 0 && slice.every(item => item.kind === 'recitation')) return 'recitation'
  return 'standard'
}

function clamp(v: number, min = 0, max = 1): number {
  return Math.max(min, Math.min(max, v))
}

/** Compute normalized (0-1) crop coordinates for one question slot inside an upright A4 page photo. */
export function computeExamSlotRect(
  layout: ExamPageLayout,
  sliceLength: number,
  offset: number,
): { x: number; y: number; width: number; height: number } {
  const { bodyTop, bodyBottom, padX, padY } = EXAM_LAYOUT_GEOMETRY
  const bodyHeight = bodyBottom - bodyTop
  let cols: number
  let cellH: number

  if (layout === 'mental') {
    cols = EXAM_LAYOUT_GEOMETRY.mental.cols
    const actualRows = Math.max(1, Math.ceil(sliceLength / cols))
    // Mental-math pages pack rows from the top (align-content: start); cap single-row step so short pages do not drift onto blank paper.
    cellH = Math.min(bodyHeight / actualRows, EXAM_LAYOUT_GEOMETRY.mental.maxRowStep)
  } else if (layout === 'dictation') {
    cols = EXAM_LAYOUT_GEOMETRY.dictation.cols
    cellH = bodyHeight / EXAM_LAYOUT_GEOMETRY.dictation.fixedRows
  } else if (layout === 'recitation') {
    cols = EXAM_LAYOUT_GEOMETRY.recitation.cols
    cellH = bodyHeight / EXAM_LAYOUT_GEOMETRY.recitation.fixedRows
  } else {
    // Standard pages always allocate 3 equal rows in CSS even on 1- or 2-question trailing pages.
    cols = EXAM_LAYOUT_GEOMETRY.standard.cols
    cellH = bodyHeight / EXAM_LAYOUT_GEOMETRY.standard.fixedRows
  }

  const col = offset % cols
  const row = Math.floor(offset / cols)
  const cellW = 1 / cols
  const x = clamp(col * cellW - padX, 0, 1)
  const y = clamp(bodyTop + row * cellH - padY, 0, 1)
  const right = clamp((col + 1) * cellW + padX, 0, 1)
  const bottom = clamp(bodyTop + (row + 1) * cellH + padY, 0, 1)

  return {
    x: Number(x.toFixed(4)),
    y: Number(y.toFixed(4)),
    width: Number(Math.max(0.05, right - x).toFixed(4)),
    height: Number(Math.max(0.05, bottom - y).toFixed(4)),
  }
}

/** Generate the A4 print CSS grid rules directly from EXAM_LAYOUT_GEOMETRY so print and crop stay coupled. */
export function examPrintGridCss(): string {
  const { standard, dictation, recitation, mental } = EXAM_LAYOUT_GEOMETRY
  return [
    `[data-exam-layout="standard"]{display:grid;grid-template-rows:repeat(${standard.fixedRows},minmax(0,1fr));gap:6mm}`,
    `[data-exam-layout="dictation"]{display:grid;grid-template-columns:repeat(${dictation.cols},minmax(0,1fr));grid-template-rows:repeat(${dictation.fixedRows},minmax(0,1fr));gap:5mm 6mm}`,
    `[data-exam-layout="recitation"]{display:grid;grid-template-rows:repeat(${recitation.fixedRows},minmax(0,1fr));gap:5mm}`,
    `[data-exam-layout="mental"],[data-exam-subgrid="mental"]{display:grid;grid-template-columns:repeat(${mental.cols},minmax(0,1fr));align-content:start;gap:5mm 6mm}`,
  ].join('')
}
