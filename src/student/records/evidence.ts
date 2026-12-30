/** Resolve the current question links independently of archived paper and notebook citations. */
import type { DatabaseSync, SQLOutputValue } from 'node:sqlite'
import { SessionId } from '@deepseek-ai/dsh-session'
import type { StudentSessionId } from '../types.ts'
import type { LearningEvidence } from '../profile/schema.ts'
import { knowledgePointSchema, type KnowledgePoint } from '../knowledge/point.ts'

type Row = Record<string,SQLOutputValue>
const records = `SELECT a.*,t.owner,t.source,t.source_session_id,t.mode,t.attempt_code,t.paper_id,t.actual_date,t.submitted_at,
  coalesce(q.subject_id,p.subject_id) subject_id,coalesce(d.original_prompt,c.stem,q.stem,a.number) stem,
  coalesce(d.original_reference,c.reference_answer,q.reference_answer) reference,
  coalesce(p.title,s.title,b.title,q.stem) title, x.page_id,x.question_index,d.round,
  pc.request_id practice, cr.course_id,cr.response_id, om.id original,mc.revision original_revision, m.status consolidation
  FROM answers a JOIN attempts t ON t.id=a.attempt_id LEFT JOIN questions q ON q.id=a.question_id AND q.owner=t.owner
  LEFT JOIN question_amendments c ON c.question_id=q.id
  LEFT JOIN workbook_response_details d ON d.answer_id=a.id LEFT JOIN workbook_scan_slots x ON x.question_id=q.id
  LEFT JOIN workbook_sections s ON s.id=t.workbook_section_id
  LEFT JOIN papers p ON p.id=t.paper_id
  LEFT JOIN practice_context pc ON pc.attempt_id=t.id LEFT JOIN classroom_responses cr ON cr.answer_id=a.id
  LEFT JOIN review_activities ra ON ra.answer_id=a.id LEFT JOIN mistakes om ON om.answer_id=ra.original_answer_id AND om.status<>'revoked'
  LEFT JOIN mistake_current mc ON mc.key=om.key LEFT JOIN mistakes m ON m.answer_id=a.id AND m.status<>'revoked'
  LEFT JOIN mistake_batches b ON b.id=m.batch_id
  WHERE t.owner=? AND ((a.confirmed=1 AND a.judgment IN ('wrong','partial','correct'))
    OR (a.judgment='unknown' AND (pc.attempt_id IS NOT NULL OR cr.answer_id IS NOT NULL)))`

function evidenceId(r: Row) {
  if (r.course_id) return `course/${r.course_id}/${r.response_id}`
  if (r.practice) return 'practice/'+r.practice
  if (r.source === 'generated' || r.attempt_code) return `exam/${r.attempt_id}/${r.slot}`
  if (r.source === 'workbook' && r.page_id != null) return `workbook/${r.page_id}/${r.round}/${r.question_index}`
  return 'answer/'+r.id
}

function pointsForQuestions(db: DatabaseSync, owner: string) {
  const points = new Map<string, KnowledgePoint[]>()
  for (const row of db.prepare(`SELECT p.question_id,k.id,k.name,k.subject_id subject FROM question_knowledge_points p
    JOIN knowledge_points k ON k.id=p.knowledge_point_id WHERE k.owner=? ORDER BY p.question_id,p.position`).all(owner)) {
    const id = String(row.question_id), list = points.get(id) ?? []
    list.push(knowledgePointSchema.parse({id:row.id,name:row.name,subject:row.subject}))
    points.set(id,list)
  }
  return points
}

/** Navigation contexts preserve the existing selection and reward IDs, never the grade or attribution. */
export function recordEvidence(db: DatabaseSync, owner: string, session: StudentSessionId, contexts: LearningEvidence[]) {
  const context = new Map(contexts.map(item => [item.id,item])), points = pointsForQuestions(db,owner)
  const rows: LearningEvidence[] = []
  for (const r of db.prepare(records).all(owner)) {
    const id = evidenceId(r), meta = context.get(id), questionId = String(r.question_id)
    const linked = points.get(questionId)
    const source = meta?.source ?? (r.source === 'workbook' || r.source === 'school' || r.source === 'standalone' ? r.source : 'practice')
    const row: LearningEvidence = {
      ...meta,id, answerId:String(r.id),...(r.question_id != null && {questionId}),attemptId:String(r.attempt_id),subject:String(r.subject_id),
      activity:String(r.source), source, sessionId:r.source_session_id ? SessionId(String(r.source_session_id)) : session,
      ...(r.source_session_id ? {} : {workspaceRecord:true}),
      at:meta ? meta.at : r.answered_at === null ? null : Number(r.answered_at),
      title:linked?.map(p=>p.name).join(' · ') || meta?.title || String(r.title),
      question:meta?.question ?? String(r.stem),answer:r.course_id ? meta?.answer ?? '' : String(r.response ?? ''),
      feedback:String(r.feedback ?? r.reference ?? ''), recording:!!meta?.recording,
      outcome:r.judgment==='correct' ? 'correct' : r.judgment==='unknown' ? 'unknown' : 'incorrect',
      hint:meta?.hint ?? (r.mode==='bank' ? 'independent' : 'unknown'), assessed:!!r.confirmed,
      judgment:String(r.judgment), ...(r.score !== null && {grade:Number(r.score)}),
      ...(r.corrected_response != null && {correction:String(r.corrected_response)}),
      ...(r.consolidation && {consolidation:String(r.consolidation)}),
      ...(linked && {knowledgePoints:linked}),
    }
    if (r.original && !row.mistakeRef && r.mode==='bank') row.mistakeRef = {
      mistakeId:String(r.original),revision:Number(r.original_revision),mode:r.source==='variant'?'variant':'redo',
    }
    if (!linked) delete row.knowledgePoints
    delete row.knowledgePointIds
    rows.push(row)
  }
  return rows
}
