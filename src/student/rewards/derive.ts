/** Stable material/question identity prevents replay awards across sessions and source revisions. */
import type { LearningEvidence } from '../profile/schema.ts'
import type { RewardKind } from './schema.ts'

function material(row: LearningEvidence): string | null {
  const selection = row.selection
  if (!selection && row.courseMaterial) return JSON.stringify(['unit', row.courseMaterial.bookId, row.courseMaterial.unit])
  if (!selection) return row.courseId ? JSON.stringify(['course', row.courseId]) : null
  switch (selection.kind) {
    case 'roleplay':
    case 'recitation':
    case 'writing':
    case 'math-example':
    case 'math-variant':
    case 'lesson-explainer':
    case 'passage': return JSON.stringify(['lesson', selection.bookId, selection.lessonId])
    case 'audio': return JSON.stringify(['audio', selection.bookId, selection.lessonId, selection.audioId])
    case 'mistake': return JSON.stringify(['mistake', selection.mistakeId])
    case 'vocabulary': return JSON.stringify(['vocabulary', selection.bookId, selection.lessonId, [...selection.entryIds].sort()])
    case 'chinese-wordbook': return JSON.stringify(['chinese-wordbook', selection.bookId, selection.lessonId, [...selection.entryIds].sort()])
    case 'math-notebook': return JSON.stringify(['math-notebook', selection.bookId, selection.lessonId, [...selection.entryIds].sort()])
    case 'mistakes': return JSON.stringify(['mistakes', selection.questions.map(item => item.mistakeId).sort()])
  }
}
/** No source, question, answer or known timestamp means no reward identity. */
export function rewardQuestion(row: LearningEvidence): string | null {
  const source = material(row), question = row.question.normalize('NFKC').replace(/\s+/gu, ' ').trim()
  return source && question && (row.answer.trim() || row.recording) && row.at !== null ? JSON.stringify([source, question]) : null
}
/** A memory requires explicit concept identity, unchanged material and a distinct earlier independent answer. */
export function rewardKind(row: LearningEvidence, evidence: LearningEvidence[]): RewardKind {
  if (row.outcome !== 'correct') return 'try'
  const at = row.at
  if (row.hint === 'independent' && at !== null && row.conceptId && row.selection && 'indexSha256' in row.selection) {
    const revision = row.selection.indexSha256
    if (evidence.some(prior => prior.conceptId === row.conceptId && prior.selection && 'indexSha256' in prior.selection && prior.selection.indexSha256 === revision &&
      material(prior) === material(row) && rewardQuestion(prior) !== null && rewardQuestion(prior) !== rewardQuestion(row) &&
      prior.outcome === 'correct' && prior.hint === 'independent' && prior.at !== null && at - prior.at >= 86_400_000)) return 'remember'
  }
  return row.hint === 'unknown' ? 'try' : 'progress'
}
