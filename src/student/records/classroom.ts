/** Course admissions, selected pages, recordings and classroom captures stored as relational rows. */
import { randomUUID } from 'node:crypto'
import { dirname } from 'node:path'
import { createHash } from 'node:crypto'
import type { DatabaseSync, SQLInputValue, SQLOutputValue } from 'node:sqlite'
import { z } from 'zod'
import { feedbackBindingSchema, feedbackCheckpointSchema, officialQuestionSchema, openmaicQuestionSchema, type OpenmaicInputObservation } from '../openmaic/feedback-schema.ts'
import { audioColumns, ensureAudioTables, lessonAudioFromRow, registerFileMetadata } from '../knowledge/audio-tables.ts'
import { migrateTables } from '../shared-io.ts'
import { materialBytes } from './textbooks.ts'
import { writeMaterialFile } from './course-files.ts'

export const classroomAnswersSchema = z.array(z.object({
  id: z.string(), question: z.string(), answer: z.union([z.string(), z.array(z.string())]), grade: z.number().nullable(),
  feedback: z.string(), correct: z.boolean().nullable().optional(), at: z.number().optional(),
}))
const capture = z.object({ binding: feedbackBindingSchema, stageId: z.string(), base: z.string(), learnerKey: z.string(),
  heads: feedbackCheckpointSchema.shape.attempts, questions: z.array(openmaicQuestionSchema) })
type Row = Record<string, SQLOutputValue>
type Admission = { learnerId: string; termId: string; subject: string; sessionId: string; createdAt: number }
const scope = ({ learnerId, termId }: Admission) => JSON.stringify({ learnerId, termId })
const hash = (value: string | Uint8Array) => createHash('sha256').update(value).digest('hex')

const text = (value: unknown): string | null => typeof value === 'string' ? value : null
const integer = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : null
const record = (value: unknown): Record<string, unknown> | undefined => value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined
const list = (value: unknown): unknown[] | undefined => Array.isArray(value) ? value : undefined
const flag = (value: unknown): number | null => typeof value === 'boolean' ? Number(value) : null
const parseStamp = (value: unknown): number | null => { if (typeof value !== 'string') return null; const at = Date.parse(value); return Number.isFinite(at) ? at : null }
const parseJson = (value: unknown): unknown => typeof value === 'string' ? JSON.parse(value) : value

const tables = `
CREATE TABLE IF NOT EXISTS interactive_courses(
  course_id TEXT PRIMARY KEY,
  term_id TEXT,
  learner_id TEXT,
  session_id TEXT,
  request_id TEXT,
  input_hash TEXT,
  book_id TEXT,
  directory_hash TEXT,
  lesson_id TEXT,
  unit_id INTEGER,
  unit_title TEXT,
  selection_mode TEXT,
  selection_requirement TEXT,
  has_selection_page_ids INTEGER NOT NULL DEFAULT 0 CHECK(has_selection_page_ids IN (0,1)),
  has_selection_audio_ids INTEGER NOT NULL DEFAULT 0 CHECK(has_selection_audio_ids IN (0,1)),
  title TEXT,
  lesson_title TEXT,
  requirement TEXT,
  approved_requirement_hash TEXT,
  subject TEXT,
  lesson_subject TEXT,
  source_path TEXT,
  source_hash TEXT,
  source_file_id TEXT REFERENCES files(file_id),
  status TEXT,
  base TEXT,
  lesson_learner_id TEXT,
  lesson_term_id TEXT,
  lesson_block_id TEXT,
  learner_key TEXT,
  job_id TEXT,
  poll_url TEXT,
  run_id TEXT,
  command_id TEXT,
  retryable INTEGER CHECK(retryable IN (0,1)),
  classroom_id TEXT,
  url TEXT,
  warning TEXT,
  error TEXT,
  objective_id TEXT,
  lesson_created_at TEXT,
  lesson_updated_at TEXT,
  results_seen INTEGER NOT NULL DEFAULT 0 CHECK(results_seen IN (0,1)),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS interactive_courses_owner ON interactive_courses(learner_id, term_id);
CREATE TABLE IF NOT EXISTS course_selection_pages(
  course_id TEXT NOT NULL REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  page_id TEXT NOT NULL,
  PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS course_pages(
  course_id TEXT NOT NULL REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  lesson_id TEXT,
  page_id TEXT,
  filename TEXT,
  image_file_id TEXT REFERENCES files(file_id),
  PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS course_audio(
  course_id TEXT NOT NULL REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  audio_id TEXT NOT NULL REFERENCES textbook_audio(audio_id),
  position INTEGER NOT NULL,
  PRIMARY KEY(course_id, audio_id),
  UNIQUE(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS lesson_audio_titles(
  course_id TEXT NOT NULL REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  title TEXT NOT NULL,
  PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS course_jobs(
  course_id TEXT PRIMARY KEY REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  key_order TEXT NOT NULL,
  learner_id TEXT, term_id TEXT, block_id TEXT, learner_key TEXT, base_url TEXT, requirement_hash TEXT,
  status TEXT, job_id TEXT, poll_url TEXT, classroom_id TEXT, url TEXT, warning TEXT, error TEXT,
  retryable INTEGER CHECK(retryable IN (0,1)),
  pending_retry_command_id TEXT, pending_retry_element_id TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS course_feedback(
  course_id TEXT PRIMARY KEY REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  binding_id TEXT, learner_id TEXT, term_id TEXT, block_id TEXT, goal_id TEXT, family_id TEXT,
  scope_id TEXT, description TEXT, modality TEXT, number_max INTEGER
) STRICT;
CREATE TABLE IF NOT EXISTS course_feedback_vocabulary(
  course_id TEXT NOT NULL REFERENCES course_feedback(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL, term TEXT NOT NULL, PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS course_checkpoint(
  course_id TEXT PRIMARY KEY REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  binding_id TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS course_checkpoint_attempts(
  course_id TEXT NOT NULL REFERENCES course_checkpoint(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL, attempt_id TEXT NOT NULL, seq INTEGER NOT NULL, PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS course_summary(
  course_id TEXT PRIMARY KEY REFERENCES interactive_courses(course_id) ON DELETE CASCADE,
  fetched_at TEXT, outline TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS course_summary_scenes(
  course_id TEXT NOT NULL REFERENCES course_summary(course_id) ON DELETE CASCADE,
  position INTEGER NOT NULL, title TEXT NOT NULL, summary TEXT, PRIMARY KEY(course_id, position)
) STRICT;
CREATE TABLE IF NOT EXISTS classroom_captures(
  course_id TEXT PRIMARY KEY REFERENCES interactive_courses(course_id), capture_key TEXT NOT NULL UNIQUE,
  binding TEXT NOT NULL, stage_id TEXT NOT NULL, base TEXT NOT NULL, learner_key TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS classroom_heads(
  course_id TEXT REFERENCES classroom_captures(course_id), position INTEGER, attempt TEXT NOT NULL, seq INTEGER NOT NULL,
  PRIMARY KEY(course_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS classroom_items(
  question_id TEXT PRIMARY KEY REFERENCES questions, course_id TEXT NOT NULL REFERENCES classroom_captures(course_id),
  position INTEGER NOT NULL, scene TEXT NOT NULL, slot TEXT NOT NULL, snapshot_hash TEXT NOT NULL,
  stage_revision INTEGER, scene_revision INTEGER, points REAL, comment_prompt TEXT, has_answer INTEGER,
  has_options INTEGER NOT NULL, multiple_keys INTEGER NOT NULL, extensions TEXT,
  UNIQUE(course_id,position), UNIQUE(course_id,scene,slot)
) STRICT;
CREATE TABLE IF NOT EXISTS question_options(
  question_id TEXT REFERENCES questions, position INTEGER, value TEXT NOT NULL, label TEXT NOT NULL, extensions TEXT,
  PRIMARY KEY(question_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS question_keys(
  question_id TEXT NOT NULL REFERENCES questions, part_id TEXT, position INTEGER NOT NULL, value TEXT NOT NULL
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS question_keys_whole ON question_keys(question_id, position) WHERE part_id IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS question_keys_part ON question_keys(question_id, part_id, position) WHERE part_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS classroom_responses(
  answer_id TEXT PRIMARY KEY REFERENCES answers, course_id TEXT NOT NULL REFERENCES interactive_courses(course_id), response_id TEXT NOT NULL,
  position INTEGER NOT NULL, multiple INTEGER NOT NULL, supplied_grade INTEGER NOT NULL, source_attempt TEXT, submission TEXT,
  UNIQUE(course_id,response_id), UNIQUE(course_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS answer_choices(
  answer_id TEXT REFERENCES answers, position INTEGER, value TEXT NOT NULL, PRIMARY KEY(answer_id,position)
) STRICT;`

const tableExists = (db: DatabaseSync, name: string) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name)
const insertRow = (db: DatabaseSync, table: string, values: Record<string, SQLOutputValue>) => {
  const columns = Object.keys(values)
  db.prepare(`INSERT INTO ${table}(${columns.join(',')}) VALUES(${columns.map(() => '?').join(',')})`)
    .run(...columns.map(column => values[column]! as SQLInputValue))
}

function dirName(id: string) { return /^[a-zA-Z0-9_-]{1,80}$/u.test(id) ? id : hash(id).slice(0, 40) }
function fileName(name: string, fallback: string) {
  return name.length > 0 && name.length <= 120 && name !== '.' && name !== '..' && !/[\\/:\0\r\n]/u.test(name) ? name : fallback
}
function imageMediaType(name: string) {
  const extension = name.split('.').at(-1)?.toLowerCase()
  return extension === 'webp' ? 'image/webp' : extension === 'png' ? 'image/png' : extension === 'jpg' || extension === 'jpeg' ? 'image/jpeg' : extension === 'gif' ? 'image/gif' : 'application/octet-stream'
}
function putMaterial(db: DatabaseSync, workspace: string, path: string, bytes: Buffer, mediaType: string, createdAt: number): string {
  writeMaterialFile(workspace, path, bytes)
  return registerFileMetadata(db, { path, sha256: hash(bytes), byteLength: bytes.length, mediaType, createdAt })
}

function readAdmission(db: DatabaseSync, id: string): Admission {
  const course = db.prepare('SELECT learner_id,term_id,subject,session_id,created_at FROM interactive_courses WHERE course_id=?').get(id)
  if (!course) throw new Error('Course not found.')
  return { learnerId: String(course.learner_id ?? ''), termId: String(course.term_id ?? ''), subject: String(course.subject ?? ''), sessionId: String(course.session_id ?? ''), createdAt: Number(course.created_at ?? 0) }
}

function insertQuestion(db: DatabaseSync, course: Admission, type: string, stem: string, key?: string, explanation?: string) {
  const id = randomUUID()
  db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,explanation,created_at) VALUES(?,?,?,?,?,?,?,?)`)
    .run(id,scope(course),course.subject,type,stem,key ?? null,explanation ?? null,course.createdAt)
  return id
}

const extraFields = (fields: object) => Object.keys(fields).length ? JSON.stringify(fields) : null

function saveCapture(db: DatabaseSync, key: string, raw: unknown) {
  const value = capture.parse(raw), id = value.binding.blockId, course = readAdmission(db,id)
  if (course.learnerId !== value.binding.learnerId || course.termId !== value.binding.termId) throw new Error('Course owner changed.')
  const prior = db.prepare('SELECT capture_key FROM classroom_captures WHERE course_id=?').get(id)
  if (prior?.capture_key === key) return
  if (prior) throw new Error('Conflicting classroom capture.')
  db.prepare('INSERT INTO classroom_captures VALUES(?,?,?,?,?,?)').run(id,key,JSON.stringify(value.binding),value.stageId,value.base,value.learnerKey)
  value.heads.forEach((head,i) => db.prepare('INSERT INTO classroom_heads VALUES(?,?,?,?)').run(id,i,head.attemptId,head.seq))
  value.questions.forEach((item,i) => {
    const { id: slot, type, question, options, answer, analysis, points, commentPrompt, hasAnswer, ...extra } = officialQuestionSchema.parse(item.snapshot)
    if (item.bindingId !== value.binding.bindingId || slot !== item.questionId) throw new Error('Conflicting classroom question ID.')
    const q = insertQuestion(db,course,type,question,typeof answer === 'string' ? answer : undefined,analysis)
    const rev = item.revision.kind === 'manifest' ? item.revision : undefined
    db.prepare('INSERT INTO classroom_items VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(q,id,i,item.sceneId,slot,item.snapshotHash,
      rev?.stageRev ?? null,rev?.sceneRev ?? null,points ?? null,commentPrompt ?? null,hasAnswer === undefined ? null : Number(hasAnswer),
      Number(!!options),Number(Array.isArray(answer)),extraFields(extra))
    options?.forEach(({value,label,...fields},j) => db.prepare('INSERT INTO question_options VALUES(?,?,?,?,?)').run(q,j,value,label,extraFields(fields)))
    if (Array.isArray(answer)) answer.forEach((v,j) => db.prepare('INSERT INTO question_keys(question_id,part_id,position,value) VALUES(?,NULL,?,?)').run(q,j,v))
  })
}

function choices(db: DatabaseSync, questionId: string) {
  return db.prepare('SELECT value,label,extensions FROM question_options WHERE question_id=? ORDER BY position').all(questionId)
    .map(row => ({value:String(row.value),label:String(row.label),...JSON.parse(String(row.extensions ?? '{}')) as Record<string,unknown>}))
}

/** Return the exact provider DTO, including extension fields and empty option lists. */
export function courseCapture(db: DatabaseSync, key: string, raw?: unknown) {
  if (raw !== undefined) migrateTables(db,() => saveCapture(db,key,raw))
  const header = db.prepare('SELECT * FROM classroom_captures WHERE capture_key=?').get(key)
  if (!header) return undefined
  const binding = feedbackBindingSchema.parse(JSON.parse(String(header.binding))), id = binding.blockId
  const heads = db.prepare('SELECT attempt AS attemptId,seq FROM classroom_heads WHERE course_id=? ORDER BY position').all(id)
  const questions = db.prepare(`SELECT * FROM classroom_items i JOIN questions q ON q.id=i.question_id
    WHERE course_id=? ORDER BY position`).all(id).map(r => ({
    bindingId:binding.bindingId,sceneId:r.scene,questionId:r.slot,snapshotHash:r.snapshot_hash,
    revision:r.stage_revision === null ? {kind:'unavailable'} : {kind:'manifest',stageRev:r.stage_revision,sceneRev:r.scene_revision},
    snapshot:{ id:r.slot,type:r.type,question:r.stem,
      ...(r.has_options && {options:choices(db,String(r.question_id))}),
      ...(r.multiple_keys ? {answer:db.prepare('SELECT value FROM question_keys WHERE question_id=? AND part_id IS NULL ORDER BY position').all(r.question_id!).map(x=>x.value)}
        : r.reference_answer !== null && {answer:r.reference_answer}),
      ...(r.explanation !== null && {analysis:r.explanation}), ...(r.comment_prompt !== null && {commentPrompt:r.comment_prompt}),
      ...(r.has_answer !== null && {hasAnswer:!!r.has_answer}), ...(r.points !== null && {points:r.points}),
      ...JSON.parse(String(r.extensions ?? '{}')) as Record<string,unknown> },
  }))
  return capture.parse({binding,stageId:header.stage_id,base:header.base,learnerKey:header.learner_key,heads,questions})
}

function prompt(db: DatabaseSync, row: Row) {
  return [String(row.stem), ...choices(db,String(row.question_id)).map(o => `${o.value}. ${o.label}`)].join('\n')
}

export function courseResults(db: DatabaseSync, id: string) {
  const items = db.prepare(`SELECT c.*,a.*,q.stem FROM classroom_responses c JOIN answers a ON a.id=c.answer_id
    JOIN questions q ON q.id=a.question_id WHERE c.course_id=? ORDER BY c.position`).all(id)
  return classroomAnswersSchema.parse(items.map(r => ({
    id:r.response_id, question:prompt(db,r),grade:r.score,feedback:r.feedback,
    answer:r.multiple ? db.prepare('SELECT value FROM answer_choices WHERE answer_id=? ORDER BY position').all(r.answer_id!).map(x=>x.value) : r.response,
    ...(r.answered_at !== null && {at:r.answered_at}),
    ...(r.supplied_grade && {correct:r.judgment==='unknown' ? null : r.judgment==='correct'}),
  })))
}

/** Old caches contain the complete rendering and submission time, but no provider attempt key. */
export function saveCourseResults(db: DatabaseSync, id: string, raw: unknown, observations: OpenmaicInputObservation[] = []) {
  const rows = classroomAnswersSchema.parse(raw)
  const sources = new Map(observations.map(r=>[r.responseId,r.source]))
  migrateTables(db,() => {
    const course = readAdmission(db,id)
    const items = db.prepare(`SELECT i.*,q.stem FROM classroom_items i JOIN questions q ON q.id=i.question_id WHERE course_id=?`).all(id)
      .map(row => ({row, text:prompt(db,row)}))
    const previous = new Map(courseResults(db,id).map(row=>[row.id,row]))
    const activities = new Map<string,string>()
    for (const [i,r] of rows.entries()) {
      const source = sources.get(r.id), prior = previous.get(r.id)
      const judgment = r.correct == null ? 'unknown' : r.correct ? 'correct' : 'wrong'
      if (prior) {
        if (JSON.stringify(prior.answer) !== JSON.stringify(r.answer) || prior.at !== r.at || r.question !== prior.question) throw new Error('The original classroom answer changed.')
        db.prepare(`UPDATE answers SET judgment=?,score=?,feedback=?,confirmed=? WHERE id=(SELECT answer_id FROM classroom_responses WHERE course_id=? AND response_id=?)`)
          .run(judgment,r.grade,r.feedback,Number(r.correct!=null),id,r.id)
        db.prepare('UPDATE classroom_responses SET supplied_grade=? WHERE course_id=? AND response_id=?').run(Number(r.correct!==undefined),id,r.id)
        continue
      }
      const matching = items.filter(({row,text}) => text === r.question && (!source || row.scene === source.sceneId && row.slot === source.questionId))
      const q = matching.length === 1 ? String(matching[0]!.row.question_id) : insertQuestion(db,course,'classroom',r.question)
      const group = source?.attemptId ? 'attempt/'+source.attemptId : r.at !== undefined ? 'time/'+r.at : 'response/'+r.id
      let attempt = activities.get(group)
      if (!attempt && source?.attemptId) {
        const earlier = db.prepare(`SELECT a.attempt_id FROM answers a JOIN classroom_responses c ON c.answer_id=a.id
          WHERE c.course_id=? AND c.source_attempt=?`).get(id,source.attemptId)
        if (earlier) attempt = String(earlier.attempt_id)
      }
      if (!attempt) {
        attempt = randomUUID()
        db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,source,started_at,submitted_at,status,source_session_id)
          VALUES(?,?,?,?,'course',?,?,'submitted',?)`).run(attempt,scope(course),course.learnerId,course.termId,r.at ?? course.createdAt,r.at ?? null,course.sessionId)
      }
      activities.set(group,attempt)
      const answer = randomUUID(), multiple = Array.isArray(r.answer)
      db.prepare(`INSERT INTO answers(id,attempt_id,question_id,slot,position,response,judgment,score,grading,answered_at,feedback,confirmed)
        VALUES(?,?,?,?,?,?,?,?,'classroom',?,?,?)`).run(answer,attempt,q,r.id,i,typeof r.answer==='string'?r.answer:null,judgment,r.grade,r.at??null,r.feedback,Number(r.correct!=null))
      db.prepare('INSERT INTO classroom_responses VALUES(?,?,?,?,?,?,?,?)').run(answer,id,r.id,i,Number(multiple),Number(r.correct!==undefined),source?.attemptId??null,source?.submission.id??null)
      if (Array.isArray(r.answer)) r.answer.forEach((value,j) => db.prepare('INSERT INTO answer_choices VALUES(?,?,?)').run(answer,j,value))
    }
    db.prepare('UPDATE interactive_courses SET results_seen=1 WHERE course_id=?').run(id)
  })
}

function lessonValues(value: Record<string, unknown>): Record<string, SQLOutputValue> {
  return {
    status: text(value.status),
    lesson_created_at: text(value.createdAt),
    lesson_updated_at: text(value.updatedAt),
    lesson_title: text(value.title),
    requirement: text(value.requirement),
    approved_requirement_hash: text(value.approvedRequirementHash),
    lesson_subject: text(value.subject),
    objective_id: text(value.objectiveId),
    base: text(value.base),
    lesson_learner_id: text(value.learnerId),
    lesson_term_id: text(value.termId),
    lesson_block_id: text(value.blockId),
    learner_key: text(value.learnerKey),
    job_id: text(value.jobId),
    poll_url: text(value.pollUrl),
    run_id: text(value.runId),
    command_id: text(value.commandId),
    retryable: flag(value.retryable),
    classroom_id: text(value.classroomId),
    url: text(value.url),
    warning: text(value.warning),
    error: text(value.error),
  }
}

function saveLessonExtras(db: DatabaseSync, courseId: string, value: Record<string, unknown>): void {
  db.prepare('DELETE FROM lesson_audio_titles WHERE course_id=?').run(courseId)
  db.prepare('DELETE FROM course_feedback_vocabulary WHERE course_id=?').run(courseId)
  db.prepare('DELETE FROM course_feedback WHERE course_id=?').run(courseId)
  db.prepare('DELETE FROM course_checkpoint_attempts WHERE course_id=?').run(courseId)
  db.prepare('DELETE FROM course_checkpoint WHERE course_id=?').run(courseId)
  db.prepare('DELETE FROM course_summary_scenes WHERE course_id=?').run(courseId)
  db.prepare('DELETE FROM course_summary WHERE course_id=?').run(courseId)
  list(value.audioTitles)?.forEach((title, position) => {
    if (typeof title === 'string') db.prepare('INSERT INTO lesson_audio_titles VALUES(?,?,?)').run(courseId, position, title)
  })
  const feedback = record(value.feedback)
  if (feedback) {
    const bind = record(feedback.scope) ?? {}
    db.prepare(`INSERT INTO course_feedback(course_id,binding_id,learner_id,term_id,block_id,goal_id,family_id,scope_id,description,modality,number_max)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(courseId, text(feedback.bindingId), text(feedback.learnerId), text(feedback.termId), text(feedback.blockId),
      text(feedback.goalId), text(feedback.familyId), text(bind.id), text(bind.description), text(bind.modality), integer(bind.numberMax))
    list(bind.vocabulary)?.forEach((term, position) => {
      if (typeof term === 'string') db.prepare('INSERT INTO course_feedback_vocabulary VALUES(?,?,?)').run(courseId, position, term)
    })
  }
  const checkpoint = record(value.checkpoint)
  if (checkpoint) {
    db.prepare('INSERT INTO course_checkpoint VALUES(?,?)').run(courseId, text(checkpoint.bindingId))
    list(checkpoint.attempts)?.forEach((attempt, position) => {
      const entry = record(attempt)
      if (entry && typeof entry.attemptId === 'string' && typeof entry.seq === 'number') db.prepare('INSERT INTO course_checkpoint_attempts VALUES(?,?,?,?)').run(courseId, position, entry.attemptId, Math.trunc(entry.seq))
    })
  }
  const summary = record(value.summary)
  if (summary) {
    db.prepare('INSERT INTO course_summary VALUES(?,?,?)').run(courseId, text(summary.fetchedAt), text(summary.outline))
    list(summary.scenes)?.forEach((scene, position) => {
      const entry = record(scene)
      if (entry && typeof entry.title === 'string') db.prepare('INSERT INTO course_summary_scenes VALUES(?,?,?,?)').run(courseId, position, entry.title, text(entry.summary))
    })
  }
}

const jobColumns: Record<string, string> = {
  learnerId: 'learner_id', termId: 'term_id', blockId: 'block_id', learnerKey: 'learner_key', baseUrl: 'base_url',
  requirementHash: 'requirement_hash', status: 'status', jobId: 'job_id', pollUrl: 'poll_url', classroomId: 'classroom_id',
  url: 'url', warning: 'warning', error: 'error',
}
const canonicalJobKeys = ['learnerId', 'termId', 'blockId', 'learnerKey', 'baseUrl', 'requirementHash', 'status', 'jobId', 'pollUrl', 'classroomId', 'url', 'warning', 'error', 'retryable', 'pendingRetry']

function saveJobRow(db: DatabaseSync, courseId: string, payload: unknown): void {
  db.prepare('DELETE FROM course_jobs WHERE course_id=?').run(courseId)
  const job = record(payload)
  if (!job) throw new Error('Invalid course generation job.')
  const pending = record(job.pendingRetry)
  const values: Record<string, SQLOutputValue> = {
    course_id: courseId, key_order: Object.keys(job).join('\n'),
    retryable: flag(job.retryable),
    pending_retry_command_id: pending ? text(pending.commandId) : null,
    pending_retry_element_id: pending ? text(pending.elementId) : null,
  }
  for (const [key, column] of Object.entries(jobColumns)) values[column] = text(job[key])
  insertRow(db, 'course_jobs', values)
}

function jobFromRow(db: DatabaseSync, courseId: string): string | null {
  const row = db.prepare('SELECT * FROM course_jobs WHERE course_id=?').get(courseId)
  if (!row) return null
  const getters: Record<string, () => unknown> = {
    retryable: () => { const value = integer(row.retryable); return value === null ? undefined : value !== 0 },
    pendingRetry: () => {
      const commandId = text(row.pending_retry_command_id)
      if (commandId === null) return undefined
      const elementId = text(row.pending_retry_element_id)
      return { commandId, ...(elementId === null ? {} : { elementId }) }
    },
  }
  for (const [key, column] of Object.entries(jobColumns)) getters[key] = () => { const value = text(row[column]); return value === null ? undefined : value }
  const order = String(row.key_order ?? '').split('\n').filter(Boolean)
  const out: Record<string, unknown> = {}
  for (const key of new Set([...order, ...canonicalJobKeys])) {
    const value = getters[key]?.()
    if (value !== undefined) out[key] = value
  }
  return JSON.stringify(out)
}

function feedbackFromRow(db: DatabaseSync, row: Row): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const bindingId = text(row.binding_id); if (bindingId !== null) out.bindingId = bindingId
  const learnerId = text(row.learner_id); if (learnerId !== null) out.learnerId = learnerId
  const termId = text(row.term_id); if (termId !== null) out.termId = termId
  const blockId = text(row.block_id); if (blockId !== null) out.blockId = blockId
  const goalId = text(row.goal_id); if (goalId !== null) out.goalId = goalId
  const familyId = text(row.family_id); if (familyId !== null) out.familyId = familyId
  const scopeValue: Record<string, unknown> = {}
  const scopeId = text(row.scope_id); if (scopeId !== null) scopeValue.id = scopeId
  const description = text(row.description); if (description !== null) scopeValue.description = description
  const modality = text(row.modality); if (modality !== null) scopeValue.modality = modality
  const numberMax = integer(row.number_max); if (numberMax !== null) scopeValue.numberMax = numberMax
  const vocabulary = db.prepare('SELECT term FROM course_feedback_vocabulary WHERE course_id=? ORDER BY position').all(String(row.course_id)).map(item => String(item.term))
  if (vocabulary.length) scopeValue.vocabulary = vocabulary
  if (Object.keys(scopeValue).length) out.scope = scopeValue
  return out
}

function checkpointFromRow(db: DatabaseSync, row: Row): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const bindingId = text(row.binding_id); if (bindingId !== null) out.bindingId = bindingId
  out.attempts = db.prepare('SELECT attempt_id,seq FROM course_checkpoint_attempts WHERE course_id=? ORDER BY position').all(String(row.course_id))
    .map(item => ({ attemptId: String(item.attempt_id), seq: Number(item.seq) }))
  return out
}

function summaryFromRow(db: DatabaseSync, row: Row): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  const fetchedAt = text(row.fetched_at); if (fetchedAt !== null) out.fetchedAt = fetchedAt
  const outline = text(row.outline); if (outline !== null) out.outline = outline
  out.scenes = db.prepare('SELECT title,summary FROM course_summary_scenes WHERE course_id=? ORDER BY position').all(String(row.course_id))
    .map(item => ({ title: String(item.title), ...(item.summary === null ? {} : { summary: String(item.summary) }) }))
  return out
}

function courseAudio(db: DatabaseSync, courseId: string) {
  return db.prepare(`SELECT ${audioColumns} FROM course_audio c JOIN textbook_audio a ON a.audio_id=c.audio_id
    JOIN files f ON f.file_id=a.file_id WHERE c.course_id=? ORDER BY c.position`).all(courseId).map(row => lessonAudioFromRow(db, row))
}

function sourceLessonId(bookId: string | null, lessonId: string): string {
  return bookId !== null && lessonId.startsWith(bookId + ':') ? lessonId.slice(bookId.length + 1) : lessonId
}

function lessonFromRow(db: DatabaseSync, row: Row): string {
  const id = String(row.course_id)
  const out: Record<string, unknown> = {}
  const titles = db.prepare('SELECT title FROM lesson_audio_titles WHERE course_id=? ORDER BY position').all(id).map(item => String(item.title))
  const feedback = db.prepare('SELECT * FROM course_feedback WHERE course_id=?').get(id)
  const checkpoint = db.prepare('SELECT * FROM course_checkpoint WHERE course_id=?').get(id)
  const summary = db.prepare('SELECT * FROM course_summary WHERE course_id=?').get(id)
  const status = text(row.status), createdAt = text(row.lesson_created_at), updatedAt = text(row.lesson_updated_at)
  const title = text(row.lesson_title), requirement = text(row.requirement), approved = text(row.approved_requirement_hash)
  const subject = text(row.lesson_subject), objectiveId = text(row.objective_id), base = text(row.base)
  const learnerId = text(row.lesson_learner_id), termId = text(row.lesson_term_id), blockId = text(row.lesson_block_id)
  const learnerKey = text(row.learner_key), jobId = text(row.job_id), pollUrl = text(row.poll_url), runId = text(row.run_id)
  const commandId = text(row.command_id), retryable = integer(row.retryable), classroomId = text(row.classroom_id)
  const url = text(row.url), warning = text(row.warning), error = text(row.error)
  if ([status, createdAt, updatedAt, title, requirement, approved, subject, objectiveId, base, learnerId, termId, blockId, learnerKey,
    jobId, pollUrl, runId, commandId, retryable, classroomId, url, warning, error].every(value => value === null) && !titles.length && !feedback && !checkpoint && !summary) return '{}'
  out.id = id
  if (status !== null) out.status = status
  if (createdAt !== null) out.createdAt = createdAt
  if (updatedAt !== null) out.updatedAt = updatedAt
  if (title !== null) out.title = title
  if (requirement !== null) out.requirement = requirement
  if (approved !== null) out.approvedRequirementHash = approved
  if (subject !== null) out.subject = subject
  if (titles.length) out.audioTitles = titles
  if (objectiveId !== null) out.objectiveId = objectiveId
  if (base !== null) out.base = base
  if (learnerId !== null) out.learnerId = learnerId
  if (termId !== null) out.termId = termId
  if (blockId !== null) out.blockId = blockId
  if (learnerKey !== null) out.learnerKey = learnerKey
  if (jobId !== null) out.jobId = jobId
  if (pollUrl !== null) out.pollUrl = pollUrl
  if (runId !== null) out.runId = runId
  if (commandId !== null) out.commandId = commandId
  if (retryable !== null) out.retryable = retryable !== 0
  if (classroomId !== null) out.classroomId = classroomId
  if (url !== null) out.url = url
  if (warning !== null) out.warning = warning
  if (error !== null) out.error = error
  if (feedback) out.feedback = feedbackFromRow(db, feedback)
  if (checkpoint) out.checkpoint = checkpointFromRow(db, checkpoint)
  if (summary) out.summary = summaryFromRow(db, summary)
  return JSON.stringify(out)
}

function admissionFromRow(db: DatabaseSync, row: Row): string {
  const id = String(row.course_id)
  const selection: Record<string, unknown> = {}
  const bookId = text(row.book_id), directoryHash = text(row.directory_hash), lessonId = text(row.lesson_id)
  if (bookId !== null) selection.bookId = bookId
  if (directoryHash !== null) selection.indexSha256 = directoryHash
  if (lessonId !== null) selection.target = { lessonId: sourceLessonId(bookId, lessonId) }
  else { const unit = text(row.unit_title); if (unit !== null) selection.target = { unit } }
  const mode = text(row.selection_mode), requirement = text(row.selection_requirement)
  if (mode !== null) selection.mode = mode
  if (requirement !== null) selection.requirement = requirement
  if (Number(row.has_selection_page_ids ?? 0)) selection.pageIds = db.prepare('SELECT page_id FROM course_selection_pages WHERE course_id=? ORDER BY position').all(id).map(item => String(item.page_id))
  if (Number(row.has_selection_audio_ids ?? 0)) selection.audioIds = db.prepare('SELECT audio_id FROM course_audio WHERE course_id=? ORDER BY position').all(id).map(item => String(item.audio_id))
  const out: Record<string, unknown> = { id }
  const requestId = text(row.request_id), inputHash = text(row.input_hash), sessionId = text(row.session_id)
  const learnerId = text(row.learner_id), termId = text(row.term_id), title = text(row.title), subject = text(row.subject)
  const sourcePath = text(row.source_path), sourceHash = text(row.source_hash)
  if (requestId !== null) out.requestId = requestId
  if (inputHash !== null) out.hash = inputHash
  if (sessionId !== null) out.sessionId = sessionId
  if (learnerId !== null) out.learnerId = learnerId
  if (termId !== null) out.termId = termId
  if (Object.keys(selection).length) out.selection = selection
  if (title !== null) out.title = title
  if (subject !== null) out.subject = subject
  if (sourcePath !== null) out.sourcePath = sourcePath
  if (sourceHash !== null) out.sourceHash = sourceHash
  const audio = courseAudio(db, id)
  if (audio.length) out.audio = audio
  out.lessonId = id
  const createdAt = integer(row.created_at)
  if (createdAt !== null) out.createdAt = createdAt
  return JSON.stringify(out)
}

function courseImages(db: DatabaseSync, workspace: string, courseId: string): string {
  const rows = db.prepare(`SELECT p.filename,f.relative_path FROM course_pages p JOIN files f ON f.file_id=p.image_file_id
    WHERE p.course_id=? AND p.image_file_id IS NOT NULL ORDER BY p.position`).all(courseId)
  return JSON.stringify(rows.map(row => ({ filename: String(row.filename), data: materialBytes(workspace, String(row.relative_path)).toString('base64') })))
}

function ensureCourseAudio(db: DatabaseSync, snapshot: Record<string, unknown>, createdAt: number): boolean {
  const id = text(snapshot.id)
  if (!id) return false
  if (db.prepare('SELECT 1 FROM textbook_audio WHERE audio_id=?').get(id)) return true
  const bookId = text(snapshot.bookId), lessonId = text(snapshot.lessonId), path = text(snapshot.path)
  const sha256 = text(snapshot.sha256), mediaType = text(snapshot.mediaType), byteLength = integer(snapshot.byteLength)
  const duration = typeof snapshot.duration === 'number' && Number.isFinite(snapshot.duration) ? snapshot.duration : null
  if (!bookId || !lessonId || !path || !sha256 || !mediaType || byteLength === null || duration === null) return false
  const audioCreated = integer(snapshot.createdAt) ?? createdAt
  const fileId = registerFileMetadata(db, { path, sha256, byteLength, mediaType, createdAt: audioCreated })
  db.prepare(`INSERT INTO textbook_audio(audio_id,lesson_id,file_id,title,description,filename,duration_seconds,created_at,retired_at)
    VALUES(?,?,?,?,?,?,?,?,?)`).run(id, `${bookId}:${lessonId}`, fileId, text(snapshot.title) ?? '', text(snapshot.description) ?? '',
    text(snapshot.filename) ?? '', duration, audioCreated, audioCreated)
  list(snapshot.pageIds)?.forEach((pageId, position) => {
    if (typeof pageId === 'string') db.prepare('INSERT INTO audio_pages VALUES(?,?,?)').run(id, position, pageId)
  })
  return true
}

function resolveLesson(db: DatabaseSync, bookId: string | null, sourceLesson: string | null): string | null {
  if (sourceLesson === null) return null
  if (bookId === null || !tableExists(db, 'lessons')) return sourceLesson
  const candidate = sourceLesson.startsWith(bookId + ':') ? sourceLesson : `${bookId}:${sourceLesson}`
  return db.prepare('SELECT 1 FROM lessons WHERE chapter_id=? AND book_id=?').get(candidate, bookId) ? candidate : sourceLesson
}

function resolveUnit(db: DatabaseSync, bookId: string | null, unitTitle: string | null): number | null {
  if (bookId === null || unitTitle === null || !tableExists(db, 'units')) return null
  const row = db.prepare('SELECT unit_id FROM units WHERE book_id=? AND title=?').get(bookId, unitTitle)
  return row ? Number(row.unit_id) : null
}

function selectedPages(db: DatabaseSync, bookId: string | null, sourceLesson: string | null, unitTitle: string | null, pageIds: string[] | undefined): { lesson_id: string; page_id: string }[] {
  if (bookId === null || !tableExists(db, 'lessons') || !tableExists(db, 'chapter_pages')) return []
  let lessons: Row[] = []
  if (sourceLesson !== null) {
    const candidate = sourceLesson.startsWith(bookId + ':') ? sourceLesson : `${bookId}:${sourceLesson}`
    const row = db.prepare('SELECT chapter_id FROM lessons WHERE chapter_id=? AND book_id=?').get(candidate, bookId)
    if (row) lessons = [row]
  } else if (unitTitle !== null) {
    const unit = db.prepare('SELECT unit_id FROM units WHERE book_id=? AND title=?').get(bookId, unitTitle)
    if (unit) lessons = db.prepare('SELECT chapter_id FROM lessons WHERE unit_id=? AND retired_at IS NULL ORDER BY position').all(Number(unit.unit_id))
  }
  const selected = pageIds ? new Set(pageIds) : undefined, pages: { lesson_id: string; page_id: string }[] = []
  for (const lesson of lessons) {
    for (const page of db.prepare('SELECT page_id FROM chapter_pages WHERE book_id=? AND chapter_id=? ORDER BY position').all(bookId, String(lesson.chapter_id))) {
      const pageId = String(page.page_id)
      if (!selected || selected.has(pageId)) pages.push({ lesson_id: String(lesson.chapter_id), page_id: pageId })
    }
  }
  return pages
}

function insertPages(db: DatabaseSync, workspace: string, courseId: string, createdAt: number, bookId: string | null, sourceLesson: string | null,
  unitTitle: string | null, pageIds: string[] | undefined, images: unknown[]): void {
  const pages = selectedPages(db, bookId, sourceLesson, unitTitle, pageIds)
  const count = Math.max(pages.length, images.length)
  for (let position = 0; position < count; position++) {
    const page = pages[position], image = record(images[position])
    let filename: string | null = null, fileId: string | null = null
    if (image) {
      const original = text(image.filename) ?? `page-${position}.webp`
      const bytes = Buffer.from(typeof image.data === 'string' ? image.data : '', 'base64')
      const path = `.study/courses/${dirName(courseId)}/pages/${position}/${fileName(original, `image-${position}.bin`)}`
      fileId = putMaterial(db, workspace, path, bytes, imageMediaType(original), createdAt)
      filename = original
    }
    db.prepare('INSERT INTO course_pages(course_id,position,lesson_id,page_id,filename,image_file_id) VALUES(?,?,?,?,?,?)')
      .run(courseId, position, page?.lesson_id ?? null, page?.page_id ?? null, filename, fileId)
  }
}

interface CourseRowInput {
  id: string
  admission: unknown
  source: unknown
  lesson: unknown
  images: unknown
  job?: unknown
  resultsSeen?: number
}

function insertCourseRow(db: DatabaseSync, workspace: string, input: CourseRowInput): void {
  const id = input.id
  const admission = record(input.admission) ?? {}, selection = record(admission.selection) ?? {}, target = record(selection.target) ?? {}
  const lesson = record(input.lesson) ?? {}, images = list(input.images) ?? []
  const bookId = text(selection.bookId), sourceLesson = text(target.lessonId), unitTitle = text(target.unit)
  const createdAt = integer(admission.createdAt) ?? parseStamp(lesson.createdAt) ?? Date.now()
  const updatedAt = parseStamp(lesson.updatedAt) ?? createdAt
  const source = typeof input.source === 'string' ? input.source : input.source === undefined || input.source === null ? '' : String(input.source)
  const sourceFile = putMaterial(db, workspace, `.study/courses/${dirName(id)}/source.md`, Buffer.from(source, 'utf8'), 'text/markdown', createdAt)
  const pageIds = list(selection.pageIds)?.filter((item): item is string => typeof item === 'string')
  insertRow(db, 'interactive_courses', {
    course_id: id,
    term_id: text(admission.termId), learner_id: text(admission.learnerId), session_id: text(admission.sessionId),
    request_id: text(admission.requestId), input_hash: text(admission.hash),
    book_id: bookId, directory_hash: text(selection.indexSha256),
    lesson_id: resolveLesson(db, bookId, sourceLesson), unit_id: resolveUnit(db, bookId, unitTitle), unit_title: unitTitle,
    selection_mode: text(selection.mode), selection_requirement: text(selection.requirement),
    has_selection_page_ids: pageIds === undefined ? 0 : 1, has_selection_audio_ids: list(selection.audioIds) === undefined ? 0 : 1,
    title: text(admission.title), subject: text(admission.subject), source_path: text(admission.sourcePath), source_hash: text(admission.sourceHash),
    source_file_id: sourceFile, results_seen: input.resultsSeen ? 1 : 0, created_at: createdAt, updated_at: updatedAt,
    ...lessonValues(lesson),
  })
  if (pageIds) pageIds.forEach((pageId, position) => db.prepare('INSERT INTO course_selection_pages VALUES(?,?,?)').run(id, position, pageId))
  let audioPosition = 0
  for (const item of list(admission.audio) ?? []) {
    const snapshot = record(item); if (!snapshot) continue
    const audioId = text(snapshot.id); if (!audioId || !ensureCourseAudio(db, snapshot, createdAt)) continue
    db.prepare('INSERT INTO course_audio(course_id,audio_id,position) VALUES(?,?,?)').run(id, audioId, audioPosition++)
  }
  saveLessonExtras(db, id, lesson)
  insertPages(db, workspace, id, createdAt, bookId, sourceLesson, unitTitle, pageIds, images)
  if (input.job !== undefined && input.job !== null) saveJobRow(db, id, input.job)
}

function saveLesson(db: DatabaseSync, id: string, raw: unknown): void {
  if (!db.prepare('SELECT 1 FROM interactive_courses WHERE course_id=?').get(id)) throw new Error('Course not found.')
  const value = record(raw) ?? {}
  const values = lessonValues(value)
  const columns = Object.keys(values)
  const updatedAt = parseStamp(value.updatedAt) ?? Date.now()
  db.prepare(`UPDATE interactive_courses SET ${columns.map(column => `${column}=?`).join(',')}, updated_at=? WHERE course_id=?`)
    .run(...columns.map(column => values[column]! as SQLInputValue), updatedAt, id)
  saveLessonExtras(db, id, value)
}

function migrateLegacyQuestionTables(db: DatabaseSync): void {
  const exists = (name: string) => tableExists(db, name)
  const options = exists('question_choices') ? db.prepare('SELECT * FROM question_choices ORDER BY rowid').all() : []
  const keys = exists('question_reference_parts') ? db.prepare('SELECT * FROM question_reference_parts ORDER BY rowid').all() : []
  db.exec(tables)
  for (const row of options) {
    db.prepare('INSERT OR IGNORE INTO question_options(question_id,position,value,label,extensions) VALUES(?,?,?,?,?)')
      .run(row.question_id as SQLInputValue, row.position as SQLInputValue, row.value as SQLInputValue, row.label as SQLInputValue, (row.extensions ?? null) as SQLInputValue)
  }
  for (const row of keys) {
    db.prepare('INSERT OR IGNORE INTO question_keys(question_id,part_id,position,value) VALUES(?,NULL,?,?)')
      .run(row.question_id as SQLInputValue, row.position as SQLInputValue, row.value as SQLInputValue)
  }
  db.exec('DROP TABLE IF EXISTS question_choices; DROP TABLE IF EXISTS question_reference_parts;')
}

function migrateLegacyCourses(db: DatabaseSync, workspace: string, columns: string[]): void {
  const rows = db.prepare('SELECT * FROM interactive_courses ORDER BY rowid').all()
  const hasCapture = columns.includes('capture')
  const child = (name: string) => !hasCapture && tableExists(db, name) ? db.prepare(`SELECT * FROM ${name} ORDER BY rowid`).all() : []
  const captures = child('classroom_captures'), heads = child('classroom_heads'), items = child('classroom_items')
  const options = child('question_choices'), keys = child('question_reference_parts'), responses = child('classroom_responses')
  db.exec(`DROP TABLE IF EXISTS classroom_heads; DROP TABLE IF EXISTS classroom_items; DROP TABLE IF EXISTS classroom_responses;
    DROP TABLE IF EXISTS classroom_captures; DROP TABLE IF EXISTS question_choices; DROP TABLE IF EXISTS question_reference_parts;
    DROP TABLE IF EXISTS interactive_courses;`)
  db.exec(tables)
  for (const row of rows) {
    const id = String(row.id)
    const admission = parseJson(row.admission), lesson = parseJson(row.lesson)
    const images = row.images === null || row.images === undefined ? [] : parseJson(row.images)
    const job = row.job === null || row.job === undefined ? undefined : parseJson(row.job)
    insertCourseRow(db, workspace, { id, admission, source: row.source, lesson, images, job, resultsSeen: hasCapture ? 0 : Number(row.results_seen ?? 0) })
    if (hasCapture) {
      if (row.capture !== null && row.capture !== undefined) saveCapture(db, String(row.capture_key), parseJson(row.capture))
      if (row.result !== null && row.result !== undefined) saveCourseResults(db, id, parseJson(row.result))
    }
  }
  if (!hasCapture) {
    for (const row of captures) {
      db.prepare('INSERT INTO classroom_captures(course_id,capture_key,binding,stage_id,base,learner_key) VALUES(?,?,?,?,?,?)')
        .run(row.course_id as SQLInputValue, row.capture_key as SQLInputValue, row.binding as SQLInputValue, row.stage_id as SQLInputValue, row.base as SQLInputValue, row.learner_key as SQLInputValue)
    }
    for (const row of heads) {
      db.prepare('INSERT INTO classroom_heads(course_id,position,attempt,seq) VALUES(?,?,?,?)')
        .run(row.course_id as SQLInputValue, row.position as SQLInputValue, row.attempt as SQLInputValue, row.seq as SQLInputValue)
    }
    for (const row of items) {
      db.prepare(`INSERT INTO classroom_items(question_id,course_id,position,scene,slot,snapshot_hash,stage_revision,scene_revision,points,comment_prompt,has_answer,has_options,multiple_keys,extensions)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(row.question_id as SQLInputValue, row.course_id as SQLInputValue, row.position as SQLInputValue,
        row.scene as SQLInputValue, row.slot as SQLInputValue, row.snapshot_hash as SQLInputValue, (row.stage_revision ?? null) as SQLInputValue,
        (row.scene_revision ?? null) as SQLInputValue, (row.points ?? null) as SQLInputValue, (row.comment_prompt ?? null) as SQLInputValue,
        (row.has_answer ?? null) as SQLInputValue, row.has_options as SQLInputValue, row.multiple_keys as SQLInputValue, (row.extensions ?? null) as SQLInputValue)
    }
    for (const row of options) {
      db.prepare('INSERT INTO question_options(question_id,position,value,label,extensions) VALUES(?,?,?,?,?)')
        .run(row.question_id as SQLInputValue, row.position as SQLInputValue, row.value as SQLInputValue, row.label as SQLInputValue, (row.extensions ?? null) as SQLInputValue)
    }
    for (const row of keys) {
      db.prepare('INSERT INTO question_keys(question_id,part_id,position,value) VALUES(?,NULL,?,?)')
        .run(row.question_id as SQLInputValue, row.position as SQLInputValue, row.value as SQLInputValue)
    }
    for (const row of responses) {
      db.prepare('INSERT INTO classroom_responses(answer_id,course_id,response_id,position,multiple,supplied_grade,source_attempt,submission) VALUES(?,?,?,?,?,?,?,?)')
        .run(row.answer_id as SQLInputValue, row.course_id as SQLInputValue, row.response_id as SQLInputValue, row.position as SQLInputValue,
        row.multiple as SQLInputValue, row.supplied_grade as SQLInputValue, (row.source_attempt ?? null) as SQLInputValue, (row.submission ?? null) as SQLInputValue)
    }
  }
}

function defaultWorkspace(db: DatabaseSync): string {
  const location = db.location()
  if (!location || location === ':memory:') throw new Error('A workspace is required to restore course material files.')
  return dirname(location)
}

/** Create the relational course tables and migrate legacy single-table or v5 course rows in place. */
export function ensureCourses(db: DatabaseSync, workspace?: string): void {
  migrateTables(db, () => {
    ensureAudioTables(db)
    if (!tableExists(db, 'interactive_courses')) { db.exec(tables); return }
    const columns = db.prepare('PRAGMA table_info(interactive_courses)').all().map(row => String(row.name))
    if (columns.includes('admission')) {
      migrateLegacyCourses(db, workspace ?? defaultWorkspace(db), columns)
      return
    }
    migrateLegacyQuestionTables(db)
  })
}

/** Relational course storage used by the record store's legacy interactive methods. */
export class CourseStore {
  constructor(private readonly db: DatabaseSync, readonly workspace: string) {
    ensureCourses(db, workspace)
  }
  admit(id: string, admission: unknown, source: string, lesson: unknown, images: { filename: string; data: string }[] = []): void {
    migrateTables(this.db, () => insertCourseRow(this.db, this.workspace, { id, admission, source, lesson, images }))
  }
  interactive(id: string): Record<string, unknown> | undefined {
    const row = this.db.prepare('SELECT * FROM interactive_courses WHERE course_id=?').get(id)
    if (!row) return
    const sourceFile = text(row.source_file_id)
    let source = ''
    if (sourceFile !== null) {
      const file = this.db.prepare('SELECT relative_path FROM files WHERE file_id=?').get(sourceFile)
      if (!file) throw new Error('Missing course source file.')
      source = materialBytes(this.workspace, String(file.relative_path)).toString('utf8')
    }
    const resultsSeen = Number(row.results_seen ?? 0)
    return {
      id: String(row.course_id), admission: admissionFromRow(this.db, row), source, lesson: lessonFromRow(this.db, row),
      job: jobFromRow(this.db, id), images: courseImages(this.db, this.workspace, id), results_seen: resultsSeen,
      result: resultsSeen ? JSON.stringify(courseResults(this.db, id)) : null,
    }
  }
  cards(owner: { learnerId: string; termId: string }): Record<string, unknown>[] {
    return this.db.prepare('SELECT * FROM interactive_courses WHERE learner_id=? AND term_id=? ORDER BY rowid DESC LIMIT 80').all(owner.learnerId, owner.termId)
      .map(row => ({ admission: admissionFromRow(this.db, row), lesson: lessonFromRow(this.db, row) }))
  }
  /** All cached classroom evidence for the active learner; card limits do not discard history. */
  evidence(owner: { learnerId: string; termId: string }): { admission: string; answers: z.infer<typeof classroomAnswersSchema> }[] {
    return this.db.prepare('SELECT * FROM interactive_courses WHERE results_seen=1 AND learner_id=? AND term_id=? ORDER BY rowid').all(owner.learnerId, owner.termId)
      .map(row => ({ admission: admissionFromRow(this.db, row), answers: courseResults(this.db, String(row.course_id)) }))
  }
  save(id: string, column: 'lesson' | 'result', value: unknown, observations?: OpenmaicInputObservation[]): void {
    if (column === 'result') return saveCourseResults(this.db, id, value, observations)
    migrateTables(this.db, () => saveLesson(this.db, id, value))
  }
  /** Drop cached upload image payloads once a course has reached ready state. */
  clearImages(id: string): void {
    this.db.prepare('UPDATE course_pages SET image_file_id=NULL WHERE course_id=?').run(id)
  }
  /** Read or save bounded provider job metadata for the admitted course. */
  job(id: string, payload?: unknown): unknown {
    if (!this.db.prepare('SELECT 1 FROM interactive_courses WHERE course_id=?').get(id)) throw new Error('Unknown course generation job.')
    if (payload !== undefined) {
      migrateTables(this.db, () => saveJobRow(this.db, id, payload))
      return payload
    }
    const saved = jobFromRow(this.db, id)
    return saved === null ? undefined : JSON.parse(saved)
  }
  /** Claim the original question capture once for its course. */
  questionCapture(key: string, payload?: unknown): unknown {
    return courseCapture(this.db, key, payload)
  }
}
