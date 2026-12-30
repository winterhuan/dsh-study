import { randomUUID } from 'node:crypto'
import type { DatabaseSync, SQLOutputValue } from 'node:sqlite'
import { ownerParts } from '../records/learning.ts'
import type { WorkbookPage, WorkbookQuestion } from './schema.ts'

type Result = WorkbookPage['results'][number]
type Row = Record<string,SQLOutputValue>
export interface Activity {
  id?: string
  session: string
  operation: 'draft'|'submit'|'grade'|'retake'
  indices: Set<number>
}

export function beginActivity(db:DatabaseSync, owner:string, section:string, session:string|null, mode:string, status:string, at:number|null, date:string) {
  const {learnerId,termId} = ownerParts(owner), id = randomUUID()
  db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,workbook_section_id,started_at,
    submitted_at,status,source_session_id,mode,actual_date) VALUES(?,?,?,?,'workbook',?,?,?,?,?,?,?)`)
    .run(id,owner,learnerId,termId,section,at ?? Date.now(),status==='draft'?null:at,status,session,mode,date||null)
  return id
}

export function storeResponse(db:DatabaseSync, attempt:string, id:string, questionId:string, position:number,
  q:WorkbookQuestion, round:number, source:string, sequence:number|null, at:number|null) {
  const evidence = q.responseEvidence, confirmed = sequence !== null
  const response = evidence ? evidence.firstResponse : q.status==='unclear' ? null : q.response
  const judgment = q.status==='unclear' ? 'unreadable' : q.status
  db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,response,display_response,judgment,grading,answered_at,
    first_status,first_response,corrected_response,marking,confirmed,number) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET attempt_id=excluded.attempt_id,response=excluded.response,display_response=excluded.display_response,
    judgment=excluded.judgment,grading=excluded.grading,answered_at=excluded.answered_at,first_status=excluded.first_status,
    first_response=excluded.first_response,corrected_response=excluded.corrected_response,marking=excluded.marking,
    confirmed=excluded.confirmed,number=excluded.number WHERE answers.confirmed=0`)
    .run(id,attempt,questionId,questionId,position,response,q.response,judgment,confirmed?(q.teacher===q.status?'teacher':'parent'):null,
      at,evidence?.firstResponseStatus??null,evidence?.firstResponse??null,evidence?.correctedResponse??null,evidence?.marking??null,Number(confirmed),q.number)
  db.prepare(`INSERT INTO workbook_response_details VALUES(?,?,?,?,?,?,?,?,1)
    ON CONFLICT(answer_id) DO UPDATE SET source_id=excluded.source_id,sequence=excluded.sequence,teacher=excluded.teacher,
    original_prompt=excluded.original_prompt,original_reference=excluded.original_reference,original_hint=excluded.original_hint`)
    .run(id,round,source,sequence,q.teacher,confirmed?q.prompt:null,confirmed?q.reference:null,confirmed?q.skillHint??null:null)
}

export function storeLinks(db:DatabaseSync, id:string, result:Result) {
  db.prepare('DELETE FROM workbook_response_links WHERE answer_id=?').run(id)
  const add = db.prepare('INSERT INTO workbook_response_links VALUES(?,?,?,?,?,?,?,?,?)')
  result.links.forEach((l,i) => add.run(id,i,l.bookId,l.pageId,l.lessonId??null,l.conceptId??null,l.indexSha256??null,l.contentSha256,l.label))
}

export function response(row: Row, a?: Row) {
  return {
    number:row.number,prompt:row.prompt,reference:row.reference ?? '',response:a?.display_response ?? '',teacher:a?.teacher ?? 'none',
    status:a?.judgment==='unreadable'?'unclear':a?.judgment??'blank',
    ...(row.skill_hint==null?{}:{skillHint:row.skill_hint}),
    ...(a?.first_status==null?{}:{responseEvidence:{firstResponseStatus:a.first_status,firstResponse:a.first_response,correctedResponse:a.corrected_response,
      ...(a.marking===null?{}:{marking:a.marking})}}),
  }
}

export function readResult(a: Row, links: Row[]) {
  return {index:a.question_index,round:a.round,at:a.answered_at,sessionId:a.source_session_id,sourceId:a.source_id,online:a.mode==='online',
    question:response({number:a.number!,prompt:a.original_prompt!,reference:a.original_reference!,skill_hint:a.original_hint!},a),
    links:links.map(l=>({bookId:l.book_id,pageId:l.textbook_page_id,label:l.label,contentSha256:l.content_sha256,
      ...(l.lesson_id===null?{}:{lessonId:l.lesson_id}),...(l.concept_id===null?{}:{conceptId:l.concept_id}),
      ...(l.index_sha256===null?{}:{indexSha256:l.index_sha256})}))}
}
