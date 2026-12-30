import type { DatabaseSync } from 'node:sqlite'
import { knowledgePointSchema } from '../knowledge/point.ts'
import type { MistakeRecord } from './schema.ts'

/** Read-only sync metadata belongs to the answer, outside the editable mistake form. */
export function mistakeRecord(db: DatabaseSync, key: string): MistakeRecord {
  const row = db.prepare(`SELECT q.id, q.review_status, a.id AS answer_id, t.source, m.status FROM mistakes m
    JOIN answers a ON a.id=m.answer_id JOIN attempts t ON t.id=a.attempt_id JOIN questions q ON q.id=a.question_id
    WHERE m.key=?`).get(key)
  if (!row) throw new Error('错题缺少关联作答')
  const points = db.prepare(`SELECT k.id,k.subject_id AS subject,k.name FROM question_knowledge_points p
    JOIN knowledge_points k ON k.id=p.knowledge_point_id WHERE p.question_id=? ORDER BY p.position`).all(row.id!)
  return { questionId: String(row.id), answerId: String(row.answer_id), source: String(row.source),
    status: String(row.status), reviewStatus: String(row.review_status), points: points.map(p => knowledgePointSchema.parse(p)) }
}

/** A single revision may be visible through multiple answers. Keep each sync cursor unique and the retry receipt intact. */
export function publishQuestionChange(db: DatabaseSync, entityId: string, change: 'links' | 'content' | 'progress', except?: string) {
  if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name='mistake_clock'").get()) return
  const rows = db.prepare(`SELECT c.key,c.revision,m.confirmed FROM answers a JOIN mistakes m ON m.answer_id=a.id
    JOIN mistake_current c ON c.key=m.key WHERE ${change === 'progress' ? 'a.id' : 'a.question_id'}=? AND c.deleted=0 AND c.key<>? ORDER BY c.key`).all(entityId,except ?? '')
  for (const row of rows) {
    const revision = db.prepare('UPDATE mistake_clock SET value=value+1 WHERE id=1 RETURNING value').get()!.value!
    const key = String(row.key)
    if (row.confirmed && change !== 'content') {
      db.prepare('UPDATE mistake_link_revisions SET current_revision=? WHERE key=? AND current_revision=?').run(revision,key,row.revision!)
      db.prepare('INSERT INTO mistake_link_revisions VALUES(?,?,?)').run(key,revision,row.revision!)
    } else db.prepare('DELETE FROM mistake_link_revisions WHERE key=?').run(key)
    db.prepare('UPDATE mistake_current SET revision=? WHERE key=?').run(revision,key)
  }
}
