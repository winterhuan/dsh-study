/** Confirmed exam answers contribute one current evidence item per attempt and question. */
import { SessionId } from '@deepseek-ai/dsh-session'
import type { LearningEvidence } from '../profile/schema.ts'
import type { ExamStore } from './store.ts'

/** Regrades replace the same evidence identity; paper upload time is never an answer time. */
export function examEvidence(store: ExamStore, owner: string): LearningEvidence[] {
  return store.confirmed(owner).flatMap(({ attempt, sourceSessionId, version }) => {
    const hinted = new Set(attempt.hintedQuestionIds)
    const questionById = new Map(version.questions.map(item => [item.id, item] as const))
    return attempt.review.map(answer => {
      const question = questionById.get(answer.questionId)!, concept = question.concepts.length === 1 ? question.concepts[0] : undefined
      const at = attempt.mode === 'online' ? attempt.submittedAt ?? null : attempt.actualDate ? Date.parse(attempt.actualDate + 'T12:00:00') : null
      const usedHint = hinted.has(answer.questionId) || attempt.answers.some(item => item.questionId === answer.questionId && item.hintCount > 0)
      const wordbookEntryId = question.chineseSheet?.wordbookEntryId ?? question.englishSheet?.wordbookEntryId
      return {
        id: 'exam/' + attempt.id + '/' + question.id, at, sessionId: SessionId(sourceSessionId), title: concept?.conceptTitle ?? version.title,
        question: question.prompt, answer: answer.response, feedback: answer.reason, recording: false, source: 'exam',
        outcome: answer.status === 'correct' ? 'correct' : answer.status === 'partial' || answer.status === 'unreadable' ? 'unknown' : 'incorrect',
        hint: usedHint ? 'assisted' : attempt.mode === 'online' ? 'independent' : 'unknown',
        grade: answer.score,
        ...(question.workbookRef?.knowledgePointIds ? { knowledgePointIds: question.workbookRef.knowledgePointIds } : {}),
        ...(question.mistakeRef ? { mistakeRef: question.mistakeRef } : {}),
        examAttempt: { attemptId: attempt.id, questionId: question.id, versionId: attempt.versionId, paperId: attempt.paperId, code: attempt.code, maxPoints: question.maxPoints },
        ...(concept ? { exam: { attemptId: attempt.id, questionId: question.id, versionId: attempt.versionId, paperId: attempt.paperId, bookId: concept.bookId, ...(concept.pageId ? { pageId: concept.pageId } : {}), ...(concept.contentSha256 ? { contentSha256: concept.contentSha256 } : {}), ...(wordbookEntryId ? { wordbookEntryId } : {}), code: attempt.code, maxPoints: question.maxPoints, conceptId: concept.conceptId, lessonId: concept.lessonId, indexSha256: concept.indexSha256, conceptTitle: concept.conceptTitle } } : {}),
        ...(concept ? { conceptId: concept.conceptId, selection: { kind: 'passage' as const, bookId: concept.bookId, lessonId: concept.lessonId, indexSha256: concept.indexSha256 } } : question.mistakeRef ? { selection: { kind: 'mistake' as const, mistakeId: question.mistakeRef.mistakeId, revision: question.mistakeRef.revision } } : {}),
      } satisfies LearningEvidence
    })
  })
}
