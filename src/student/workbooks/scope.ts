import type { WorkbookAssignment, WorkbookPage } from './schema.ts'

/** Explicit placements override the scan default for just the selected question. */
export function assignedScope(page: WorkbookPage, index: number): WorkbookAssignment {
  const override = page.assignments?.[index]
  if (override) return override
  if (page.lessons.length) return {kind:'lessons',lessons:page.lessons}
  if (/(?:期末|期中|\bfinal\b|\bmid[ -]?term\b)/iu.test(page.title)) {
    return {kind:'whole',title:page.title.trim()}
  }
  return {kind:'pending'}
}

/** Validate and translate every lesson mentioned by the scan or any individual assignment. */
export function referencedLessons(page: WorkbookPage) {
  const extra = page.assignments?.flatMap(item => item?.kind === 'lessons' ? item.lessons : []) ?? []
  return [...new Set([...page.lessons, ...extra])]
}

/** Navigation follows each question's resolved placement, including assignments outside the original scope. */
export function placedLessons(page: WorkbookPage) {
  return page.questionLessons ? [...new Set(page.questionLessons.flat())] : page.lessons
}
