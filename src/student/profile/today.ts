/** Choose one current lesson per subject without assigning work from a catalog alone. */
import type { LearningProfileView, LearningTopic } from './schema.ts'
import { lessonTopicKey, progressSuggestedTopic } from './derive.ts'

/** A suggested lesson retains its reason so the learner can check why it appeared. */
export function todayLessons({ profile, topics }: Pick<LearningProfileView, 'profile' | 'topics'>, resumes: { bookId: string; lessonId: string; indexSha256?: string | undefined }[] = []) {
  const resumed = new Set(resumes.map(row => lessonTopicKey(row.bookId, row.indexSha256 ?? '', row.lessonId)))
  const lessons = topics.filter(row => !row.activityKind && !row.conceptId && row.selection?.kind === 'passage')
  const completed = profile.completedLessons ?? {}
  const plan: { lesson: LearningTopic; reason: 'assigned' | 'school' | 'next' }[] = []
  const workbooks: LearningTopic[] = []
  for (const subject of new Set(lessons.map(row => row.subject))) {
    const rows = lessons.filter(row => row.subject === subject)
    const previous = rows.filter(row => completed[row.id]).sort((a, b) => completed[b.id]! - completed[a.id]!)[0]
    const assigned = rows.find(row => row.id === profile.currentLessons?.[subject])
    const candidates = rows.filter(row => !completed[row.id] && !resumed.has(row.id) && !row.textbook?.courses.some(id => profile.courseProgress?.[id]))
    const school = progressSuggestedTopic(candidates, profile.fields)
    const source = previous?.selection
    const next = source?.kind === 'passage' && previous?.textbook ? candidates.filter(row =>
      row.selection?.kind === 'passage' && row.selection.bookId === source.bookId && row.selection.indexSha256 === source.indexSha256 &&
      row.textbook && row.textbook.order > previous.textbook!.order).sort((a, b) => a.textbook!.order - b.textbook!.order)[0] : undefined
    const lesson = assigned ?? school ?? next
    if (lesson) plan.push({ lesson, reason: assigned ? 'assigned' : school ? 'school' : 'next' })
    const workbook = [lesson, ...rows.filter(row => resumed.has(row.id)), previous, ...rows.filter(row => row.textbook?.courses.some(id => profile.courseProgress?.[id]) || row.evidenceCount > 0)]
      .find(row => row?.textbook?.remaining)
    if (workbook) workbooks.push(workbook)
  }
  return { plan, workbooks }
}
