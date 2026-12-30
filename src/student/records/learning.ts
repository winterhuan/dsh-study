/** Shared SQLite operations for workbook, paper, independent and review questions. */
import type { DatabaseSync } from 'node:sqlite'
import { z } from 'zod'
import { migrateTables } from '../shared-io.ts'
import { learningSchema, subjects } from './learning-schema.ts'

const scope = z.object({ learnerId: z.string().min(1), termId: z.string().min(1) })

/** Decode the learner and term at the storage boundary. Earlier standalone stores had opaque owner IDs. */
export function ownerParts(owner: string) {
  return owner.startsWith('{') ? scope.parse(JSON.parse(owner)) : { learnerId: owner, termId: 'default' }
}

/** Initialize shared tables on the workspace transaction. */
export function ensureLearningCore(db: DatabaseSync): void {
  db.exec(subjects + learningSchema)
  const exists = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?")
  for (const [table,key] of [['question_candidates','knowledge_point_id'],['question_suggestions','name']] as const) {
    if (exists.get(table)) db.exec(`INSERT INTO question_proposals(question_id,${key},reason,created_at)
      SELECT question_id,${key},reason,created_at FROM ${table}; DROP TABLE ${table}`)
  }
  db.exec('DROP TRIGGER IF EXISTS preserve_answer_material')
  if (exists.get('answer_material') && !db.prepare('SELECT 1 FROM answer_material LIMIT 1').get()) db.exec('DROP TABLE answer_material')
}

export interface PointTarget {
  knowledgePointId: string
  lessonId?: string | undefined
  conceptId?: string | undefined
}

/** Clear proposals when their source text changes or an explicit decision supersedes them. */
export function clearQuestionSuggestions(db: DatabaseSync, questionId: string) {
  db.prepare('DELETE FROM question_proposals WHERE question_id=?').run(questionId)
}

/** Replace a single question's complete decision. A null review time means it has not been reviewed. */
export function replaceQuestionPoints(db: DatabaseSync, questionId: string, targets: readonly PointTarget[], reviewedAt: number | null): void {
  if (targets.length > 20 || (targets.length && reviewedAt === null)) throw new Error('请核对知识点数量和确认状态')
  const status = reviewedAt === null ? 'pending' : targets.length ? 'linked' : 'no-match'
  migrateTables(db, () => {
    const prior = db.prepare('SELECT review_status,reviewed_at FROM questions WHERE id=?').get(questionId)
    if (!prior) throw new Error('找不到题目')
    if (prior.review_status === status && prior.reviewed_at === reviewedAt) {
      const rows = db.prepare('SELECT * FROM question_knowledge_points WHERE question_id=? ORDER BY position').all(questionId)
      if (rows.length === targets.length && rows.every((r,i) => r.knowledge_point_id === targets[i]!.knowledgePointId &&
        r.lesson_id === (targets[i]!.lessonId ?? null) && r.concept_id === (targets[i]!.conceptId ?? null))) return
    }
    db.prepare('DELETE FROM question_knowledge_points WHERE question_id=?').run(questionId)
    const insert = db.prepare('INSERT INTO question_knowledge_points(question_id,knowledge_point_id,position,lesson_id,concept_id) VALUES(?,?,?,?,?)')
    targets.forEach((target,i) => insert.run(questionId, target.knowledgePointId, i, target.lessonId ?? null, target.conceptId ?? null))
    db.prepare('UPDATE questions SET review_status=?, reviewed_at=?, revision=revision+1 WHERE id=?').run(status,reviewedAt,questionId)
    clearQuestionSuggestions(db,questionId)
  })
}
