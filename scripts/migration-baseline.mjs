import { readDiagnosis } from '../lib/types/student/mistakes/diagnosis-store.js'
/** Read-only, per-record comparison with a pre-v5 Study backup. No learner content is printed. */
import assert from 'node:assert/strict'
import { isDeepStrictEqual } from 'node:util'
import { DatabaseSync } from 'node:sqlite'
import { captureSchema, mistakeSchema } from '../lib/types/student/mistakes/schema.js'
import { PreviousMistakes } from '../lib/types/student/mistakes/legacy.js'
import { readV3Directory } from '../lib/types/student/records/legacy-directory.js'
import { readDirectory } from '../lib/types/student/records/directory.js'
import { legacyScans } from '../lib/types/student/workbooks/legacy-scans.js'

export const rows = (db,sql,...args) => db.prepare(sql).all(...args)
export const count = (db,sql,...args) => Number(db.prepare('SELECT count(*) n FROM '+sql).get(...args).n)
export const version = db => db.prepare('PRAGMA user_version').get().user_version
export const exists = (db,name) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name)
export const optional = (db,name) => exists(db,name) ? rows(db,'SELECT * FROM '+name+' ORDER BY rowid') : []
export const equal = (a,b,name) => {
  if (isDeepStrictEqual(a,b)) return
  const differences = Object.keys({...a,...b}).filter(k=>!isDeepStrictEqual(a?.[k],b?.[k]))
  throw new Error(`${name} differs (${differences.slice(0,4).join(', ')})`)
}

export function indexes(db) {
  const v = version(db)
  if (v===4) db.exec(`CREATE TEMP VIEW IF NOT EXISTS textbooks AS SELECT * FROM books;
    CREATE TEMP VIEW IF NOT EXISTS lessons AS SELECT * FROM chapters;
    CREATE TEMP VIEW IF NOT EXISTS units AS SELECT * FROM textbook_units`)
  const books = rows(db,`SELECT * FROM ${v>=5?'textbooks':'books'} WHERE directory_hash IS NOT NULL ORDER BY book_id`)
  return books.map(b=>b.index_json ? JSON.parse(b.index_json) : v===3 ? readV3Directory(db,b.book_id,b.directory_hash) : readDirectory(db,b.book_id))
}
export function references(path) {
  if (!path) return []
  const db = new DatabaseSync(path,{readOnly:true})
  try { return indexes(db) } finally { db.close() }
}

function oldMistakes(db) {
  const reader = new PreviousMistakes(db)
  return optional(db,'mistake_current').map(r=>{
    if (!('body' in r)) return {...r,value:r.deleted?null:reader.read(r.key)}
    const value = r.body ? JSON.parse(r.body) : null
    if (value?.workbookSource) delete value.workbookSource.skill
    const schema = r.key.startsWith('batch/') ? captureSchema : mistakeSchema
    return {...r,value:value && schema.parse(value)}
  })
}
export function baseline(db) {
  const v = version(db)
  assert([2,3,4].includes(v),'Pass a v2, v3 or v4 backup')
  const scans = !exists(db,'workbook_pages') ? [] : rows(db,'PRAGMA table_info(workbook_pages)').some(r=>r.name==='body')
    ? rows(db,'SELECT body FROM workbook_pages').map(r=>JSON.parse(r.body)) : legacyScans(db)
  return {
    version:v, indexes:indexes(db), scans, mistakes:oldMistakes(db),
    diagnosis:optional(db,'mistake_diagnosis_jobs').map(r=>({at:r.updated_at,job:JSON.parse(r.payload)})),
    textbooks:optional(db,'books'), courses:optional(db,'interactive_courses'),
    practice:optional(db,'practice_attempts'), versions:optional(db,'exam_versions'), exams:optional(db,'exam_attempts'),
    workbooks:optional(db,'workbooks'), generated:optional(db,'exam_papers'), school:optional(db,'school_papers'),
    hints:optional(db,'exam_hints'), operations:optional(db,'exam_operations'), generations:optional(db,'exam_generations'),
    attachments:optional(db,'files'), photos:optional(db,'exam_photos'),
  }
}

function compareScans(before,actual,db) {
  const saved = new Map(actual.map(p=>[p.id,p]))
  assert.equal(saved.size,before.scans.length)
  const source = db.prepare(`SELECT a.*,t.source_session_id FROM workbook_answer_sources s JOIN answers a ON a.id=s.answer_id
    JOIN attempts t ON t.id=a.attempt_id WHERE s.workbook_id=? AND s.page_id=? AND s.question_index=? AND s.round=?`)
  const seen = new Set()
  for (const [n,old] of before.scans.entries()) {
    const page = saved.get(old.id)
    assert(page,'Missing workbook scan '+n)
    for (const key of ['workbookId','number','photos','title','state','round','date','submitted','archived']) {
      if (key in old) equal(page[key],old[key],`Scan ${n} ${key}`)
    }
    equal(page.lessons,old.lessons,`Lesson scope ${n}`)
    if (page.indexHash !== old.indexHash) {
      const current = db.prepare(`SELECT t.directory_hash FROM workbook_scans s
        JOIN workbooks w ON w.id=s.workbook JOIN textbooks t ON t.book_id=w.textbook_id WHERE s.id=?`).get(old.id)
      equal(page.indexHash,current?.directory_hash,`Current directory hash ${n}`)
    }
    const originals = structuredClone(page.questions)
    assert.equal(page.results.length,old.results.length)
    for (const [i,r] of old.results.entries()) {
      const {links:oldLinks,...raw} = r, {links,...result} = page.results[i]
      const restated = structuredClone(result)
      const answers = source.all(old.workbookId,old.id,r.index,r.round)
      assert.equal(answers.length,1,`Scan ${n} result ${i} origin`)
      const a = answers[0]
      assert(!seen.has(a.id),'One answer mapped twice')
      seen.add(a.id)
      let initial = a.judgment
      if (a.judgment!==r.question.status) {
        const prior = db.prepare(`SELECT h.judgment FROM answer_grade_history h JOIN mistakes m USING(answer_id)
          WHERE h.answer_id=? AND h.revision=1 AND m.confirmed=1`).get(a.id)
        equal([a.judgment,prior?.judgment],['partial','wrong'],'Prior binary grade '+i)
        initial = prior.judgment
        restated.question.status = initial
        if ((page.questionRounds?.[r.index]??page.round)===r.round) originals[r.index].status = initial
      }
      equal(restated,raw,`Scan ${n} result ${i}`)
      equal([initial,a.response,a.answered_at,a.source_session_id],
        [r.question.status,r.question.responseEvidence ? r.question.responseEvidence.firstResponse : r.question.response,r.at,r.sessionId],`Scan ${n} answer ${i}`)
    }
    equal(originals,old.questions,'Transcription '+n)
  }
  assert.equal(seen.size,count(db,"answers a JOIN attempts t ON t.id=a.attempt_id WHERE t.source='workbook' AND a.confirmed=1"))
}

function compareMistakes(before,records,db) {
  assert.equal(before.mistakes.length,count(db,'mistake_current'))
  for (const [i,r] of before.mistakes.entries()) {
    const saved = records.mistakes.row(r.key)
    assert(saved,`Missing sync record ${i}`)
    equal(saved.operationId,r.operation_id,'Sync operation '+i)
    assert(saved.revision>=r.revision,'Sync revision regressed')
    if (!r.value || !('stem' in r.value)) { equal(saved.value,r.value,'Batch or deletion '+i); continue }
    const {links:prior,workbookSource:oldWorkbook,...old} = r.value
    const {links,workbookSource,...question} = saved.value
    equal(question,old,'Mistake '+i)
    if (oldWorkbook) for (const key of ['workbookId','pageId','index','round']) equal(workbookSource?.[key],oldWorkbook[key],'Original workbook '+i)
    assert.equal(links.length,prior.length,'Mistake citations '+i)
    for (const [j,ref] of prior.entries()) {
      const next = links[j]
      equal([next.bookId,next.pageId,next.contentSha256],[ref.bookId,ref.pageId,ref.contentSha256],`Mistake ${i} source ${j}`)
      if (ref.conceptId) assert(next.conceptId,'Missing knowledge point citation')
    }
    const trace = db.prepare(`SELECT t.source,a.response,a.corrected_response,a.id FROM mistakes m JOIN answers a ON a.id=m.answer_id
      JOIN attempts t ON t.id=a.attempt_id JOIN questions q ON q.id=a.question_id AND q.owner=t.owner WHERE m.id=?`).get(old.id)
    assert(trace,'Missing answer for mistake '+i)
    if (trace.source==='standalone' && old.responseEvidence) {
      equal([trace.response,trace.corrected_response],[old.responseEvidence.firstResponse,old.responseEvidence.correctedResponse],'Original answer '+i)
    }
  }
}

export function compare(before,records,db) {
  const jobs = rows(db,'SELECT owner,updated_at FROM mistake_diagnosis_jobs')
  equal(jobs.length,before.diagnosis.length,'Recovered diagnosis jobs')
  if (jobs.length) {
    equal(jobs[0].updated_at,before.diagnosis[0].at,'Diagnosis timestamp')
    equal(readDiagnosis(db,jobs[0].owner),before.diagnosis[0].job,'Diagnosis inputs and review results')
  }
  const owner = JSON.stringify(records.courseOwner())
  equal(indexes(db),before.indexes,'Reviewed directories')
  const files = new Map(optional(db,'files').map(file => [file.file_id,file]))
  for (const [i,file] of before.attachments.entries()) equal(files.get(file.file_id),file,'Material metadata '+i)
  for (const [i,old] of before.textbooks.entries()) {
    const b = db.prepare('SELECT * FROM textbooks WHERE book_id=?').get(old.book_id)
    equal([b.subject_id,b.title,b.edition,b.expected_pages,b.directory_hash,b.directory_revision],
      [old.subject,old.title,old.edition,old.expected_pages,old.directory_hash,old.directory_revision],'Textbook '+i)
  }
  const snapshot = records.workbooks.snapshot(owner)
  assert.equal(snapshot.books.length,before.workbooks.length)
  compareScans(before,snapshot.pages,db)
  compareMistakes(before,records,db)
  const practice = new Map(records.practice.list(owner,-1).map(r=>[r.id,r]))
  assert.equal(practice.size,before.practice.length)
  for (const [i,p] of before.practice.entries()) equal(practice.get(p.id),JSON.parse(p.body),'Practice '+i)
  for (const [i,r] of before.courses.entries()) {
    const current = records.interactive(r.id)
    equal(JSON.parse(current.result),JSON.parse(r.result),'Course answers '+i)
    if (r.capture) equal(records.questionCapture(r.capture_key),JSON.parse(r.capture),'Course items '+i)
    for (const name of ['source','admission','lesson','job','images']) if (name in r) equal(current[name],r[name],'Course '+name+' '+i)
  }
  assert.equal(count(db,"papers WHERE source='school'"),before.school.length)
  assert.equal(count(db,"papers WHERE source='generated'"),before.generated.length)
  assert.equal(count(db,"attempts WHERE source='generated'"),before.exams.length)
  for (const [i,v] of before.versions.entries()) equal(records.exams.getVersion(v.version_id,owner).version,JSON.parse(v.body),'Paper '+i)
  for (const [i,r] of before.exams.entries()) {
    const current = records.exams.getAttempt(r.attempt_id,owner)
    equal(current.review,JSON.parse(r.review_json ?? '[]'),'Review '+i)
    equal(current.result??null,JSON.parse(r.result_json),'Grade '+i)
    const original = JSON.parse(r.answers_json ?? '[]')
    const contents = items => items.map(({questionId,response,updatedAt})=>({questionId,response,updatedAt}))
    equal(contents(current.answers),contents(original),'Exam answers '+i)
    assert.equal(current.state,r.state)
  }
  for (const t of ['hints','operations','generations','photos']) assert.equal(count(db,'paper_'+t),before[t].length,t)
  return snapshot
}
