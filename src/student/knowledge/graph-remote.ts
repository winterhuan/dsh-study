import type { DatabaseSync } from 'node:sqlite'
import { runImmediateTransaction } from '../shared-io.ts'
import { changeRelation } from './graph.ts'
import { editPoint, mergePoint } from './graph-edit.ts'
import { graphCommandSchema, graphReplySchema, type GraphCommand, type GraphReply } from './graph-schema.ts'

// Rank before joining the point links: each answer contributes once to each explicitly linked point.
const evidence = `WITH evidence AS (
  SELECT a.id,a.question_id,a.judgment,a.response,a.answered_at,t.source,
    row_number() OVER (PARTITION BY a.question_id ORDER BY coalesce(a.answered_at,t.submitted_at,t.started_at) DESC,a.rowid DESC) AS recent
  FROM answers a JOIN attempts t ON t.id=a.attempt_id JOIN questions q ON q.id=a.question_id AND q.owner=t.owner
  WHERE t.owner=? AND a.confirmed=1 AND a.judgment IN ('correct','partial','wrong')
)`

function directory(db: DatabaseSync, owner: string) {
  const aliases = new Map<string,string[]>()
  for (const row of db.prepare('SELECT knowledge_point_id,name_key FROM knowledge_aliases WHERE owner=? ORDER BY name_key').all(owner)) {
    const id = String(row.knowledge_point_id)
    const names = aliases.get(id) ?? []
    names.push(String(row.name_key))
    aliases.set(id,names)
  }
  const nodes = db.prepare(`${evidence}
    SELECT k.id,k.name,k.subject_id AS subject,count(DISTINCT p.question_id) AS questions,
      count(*) FILTER(WHERE e.judgment='correct') AS correct, count(*) FILTER(WHERE e.judgment='wrong') AS wrong,
      count(*) FILTER(WHERE e.judgment='partial') AS partial, count(*) FILTER(WHERE e.recent=1 AND e.judgment<>'correct') AS retry
    FROM knowledge_points k LEFT JOIN question_knowledge_points p ON p.knowledge_point_id=k.id
    LEFT JOIN evidence e ON e.question_id=p.question_id WHERE k.owner=?
    GROUP BY k.id ORDER BY retry DESC,k.subject_id,k.name,k.id`).all(owner,owner)
  return nodes.map(row => ({ ...row, id: String(row.id), aliases: aliases.get(String(row.id)) ?? [] }))
}

function focusDetails(db: DatabaseSync, owner: string, id: string, offset: number) {
  const point = db.prepare('SELECT id,definition,example,explanation FROM knowledge_points WHERE owner=? AND id=?').get(owner,id)
  if (!point) throw new Error('找不到知识点')
  const lessons = db.prepare(`SELECT b.book_id AS bookId,b.title AS book,u.unit_id AS unitId,u.title AS unit,
      l.chapter_id AS lessonId,l.title AS lesson
    FROM lesson_knowledge_points p JOIN lessons l ON l.chapter_id=p.lesson_id JOIN textbooks b ON b.book_id=l.book_id
    LEFT JOIN units u ON u.unit_id=l.unit_id AND u.book_id=b.book_id
    WHERE p.knowledge_point_id=? AND l.retired_at IS NULL ORDER BY b.title,b.book_id,u.position,l.position,l.chapter_id`).all(id)
  const rows = db.prepare(`${evidence}, selected AS (
    SELECT q.id,coalesce(c.stem,q.stem) stem,q.type,coalesce(c.reference_answer,q.reference_answer) AS reference,q.explanation,q.created_at,
      CASE WHEN r.judgment IN ('wrong','partial') THEN 0 WHEN r.judgment IS NULL THEN 1 ELSE 2 END AS priority
    FROM question_knowledge_points p JOIN questions q ON q.id=p.question_id
    LEFT JOIN question_amendments c ON c.question_id=q.id
    LEFT JOIN evidence r ON r.question_id=q.id AND r.recent=1
    WHERE p.knowledge_point_id=? AND q.owner=? ORDER BY priority,q.created_at DESC,q.id LIMIT 20 OFFSET ?
  ) SELECT s.*,e.id AS answerId,e.source,e.answered_at AS answeredAt,e.response,e.judgment,m.id AS mistakeId
    FROM selected s LEFT JOIN evidence e ON e.question_id=s.id
    LEFT JOIN mistakes m ON m.answer_id=e.id AND m.status<>'revoked' AND e.judgment<>'correct'
    ORDER BY s.priority,s.created_at DESC,s.id,e.recent`).all(owner,id,owner,offset)
  const byId = new Map<string,{ id: string, stem: unknown, type: unknown, reference: unknown, explanation: unknown, answers: unknown[] }>()
  for (const row of rows) {
    const key = String(row.id)
    let question = byId.get(key)
    if (!question) {
      const { stem, type, reference, explanation } = row
      question = { id: key,stem,type,reference,explanation,answers: [] }
      byId.set(key,question)
    }
    if (row.answerId !== null) question.answers.push({ id: row.answerId, source: row.source, answeredAt: row.answeredAt,
      response: row.response, judgment: row.judgment, mistakeId: row.mistakeId })
  }
  return { ...point, lessons, questions: [...byId.values()], offset }
}

function fromMistake(db: DatabaseSync, owner: string, mistakeId: string) {
  const rows = db.prepare(`SELECT p.knowledge_point_id AS id FROM mistakes m
    JOIN answers a ON a.id=m.answer_id JOIN attempts t ON t.id=a.attempt_id JOIN questions q ON q.id=a.question_id AND q.owner=t.owner
    LEFT JOIN question_knowledge_points p ON p.question_id=q.id
    WHERE m.id=? AND t.owner=? AND a.confirmed=1 AND a.judgment IN ('wrong','partial') AND m.status<>'revoked'
    ORDER BY p.position`).all(mistakeId,owner)
  if (!rows.length) throw new Error('找不到已确认的错题')
  return rows.flatMap(r => r.id === null ? [] : [String(r.id)])
}

function readGraph(db: DatabaseSync, owner: string, command: GraphCommand): GraphReply {
  const nodes = directory(db,owner)
  const edges = db.prepare(`SELECT r.knowledge_point_id AS "from",r.related_point_id AS "to",r.relation_type AS type
    FROM knowledge_point_relations r JOIN knowledge_points a ON a.id=r.knowledge_point_id
    JOIN knowledge_points b ON b.id=r.related_point_id AND b.owner=a.owner AND b.subject_id=a.subject_id
    WHERE a.owner=? ORDER BY r.relation_type,r.knowledge_point_id,r.related_point_id`).all(owner)
  const mistakePointIds = command.action === 'mistake' ? fromMistake(db,owner,command.mistakeId) : []
  let id = command.action === 'mistake' ? mistakePointIds[0] : command.pointId ?? nodes[0]?.id
  if (id && command.action === 'browse') {
    const target = db.prepare('SELECT knowledge_point_id FROM merged_knowledge_points WHERE old_id=? AND owner=?').get(id,owner)
    if (target) id = String(target.knowledge_point_id)
  }
  const offset = command.action === 'browse' ? command.offset ?? 0 : 0
  return graphReplySchema.parse({ nodes,edges,mistakePointIds,focus: id ? focusDetails(db,owner,id,offset) : null })
}

/** The host derives owner from the authorized session, never from a wire field. */
export function graphCommand(db: DatabaseSync, owner: string, request: GraphCommand): GraphReply {
  const command = graphCommandSchema.parse(request)
  if (command.action === 'browse' || command.action === 'mistake') return readGraph(db,owner,command)
  const write = () => {
    if (command.action === 'edit') editPoint(db,owner,command)
    else if (command.action === 'merge') mergePoint(db,owner,command.pointId,command.aliasId)
    else {
      const { incoming, pointId, otherId, type, add } = command
      changeRelation(db,owner,incoming ? otherId : pointId,incoming ? pointId : otherId,type,add)
    }
    return readGraph(db,owner,command)
  }
  if (!db.isTransaction) return runImmediateTransaction(db,write)
  db.exec('SAVEPOINT graph_command')
  try {
    const result = write()
    db.exec('RELEASE graph_command')
    return result
  } catch (error) {
    db.exec('ROLLBACK TO graph_command; RELEASE graph_command')
    throw error
  }
}
