import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { reviewedAnswerSchema, type ExamAnswerInput, type ExamAttemptView, type ExamPhoto, type ReviewedAnswer } from './schema.ts'

export const activityTables = `
CREATE TABLE IF NOT EXISTS paper_photos(
  photo_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts, page_number INTEGER NOT NULL,
  sha256 TEXT NOT NULL, media_type TEXT NOT NULL, relative_path TEXT NOT NULL UNIQUE,
  selected INTEGER NOT NULL CHECK(selected IN (0,1)), created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS paper_photo_page ON paper_photos(attempt_id,page_number,created_at);
CREATE TABLE IF NOT EXISTS paper_hints(
  request_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts, question_id TEXT NOT NULL, created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS paper_hint_slot ON paper_hints(attempt_id,question_id);
CREATE TABLE IF NOT EXISTS paper_operations(
  request_id TEXT PRIMARY KEY, input_hash TEXT NOT NULL, created_at INTEGER NOT NULL,
  attempt_id TEXT REFERENCES attempts, version_id TEXT, hint_slot TEXT,
  CHECK((attempt_id IS NULL)<>(version_id IS NULL))
) STRICT;
CREATE TABLE IF NOT EXISTS paper_generations(
  request_id TEXT PRIMARY KEY, input_hash TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('running','complete','failed')),
  version_id TEXT, created_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS paper_transcriptions(
  request_id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts, photo_hash TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('running','complete','unknown','superseded')), created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS paper_transcription_state ON paper_transcriptions(attempt_id,state,photo_hash);
CREATE TABLE IF NOT EXISTS paper_transcription_photos(
  request_id TEXT NOT NULL REFERENCES paper_transcriptions, position INTEGER NOT NULL,
  photo_id TEXT NOT NULL REFERENCES paper_photos, PRIMARY KEY(request_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_results(
  attempt_id TEXT PRIMARY KEY REFERENCES attempts, confirmed_at INTEGER NOT NULL, reviewer TEXT NOT NULL,
  total_points REAL
) STRICT;
CREATE TABLE IF NOT EXISTS paper_answer_order(
  answer_id TEXT PRIMARY KEY REFERENCES answers ON DELETE CASCADE, input_position INTEGER, review_position INTEGER
) STRICT;
CREATE TABLE IF NOT EXISTS paper_grade_history(
  id INTEGER PRIMARY KEY, answer_id TEXT NOT NULL REFERENCES answers,
  request_id TEXT NOT NULL, correction_id TEXT, phase TEXT NOT NULL CHECK(phase IN ('transcribed','before','after','confirmed','reviewed')),
  position INTEGER NOT NULL, at INTEGER NOT NULL, reviewer TEXT, response TEXT NOT NULL,
  status TEXT NOT NULL, score REAL, reason TEXT NOT NULL, first_status TEXT, first_response TEXT, corrected_response TEXT, marking TEXT,
  UNIQUE(answer_id,request_id,phase)
) STRICT;`

export function photoHash(photos: ExamPhoto[]) {
  return createHash('sha256').update(JSON.stringify(photos.map(p => [p.id, p.sha256, p.pageNumber]))).digest('hex')
}

export function reservePhotos(db: DatabaseSync, request: string, attempt: string, photos: ExamPhoto[], state: string, at: number) {
  db.prepare('INSERT INTO paper_transcriptions VALUES(?,?,?,?,?)').run(request, attempt, photoHash(photos), state, at)
  photos.forEach((photo, i) => db.prepare('INSERT INTO paper_transcription_photos VALUES(?,?,?)').run(request, i, photo.id))
}

export function evidenceColumns(e: ReviewedAnswer['responseEvidence']) {
  return [e?.firstResponseStatus ?? null, e?.firstResponse ?? null, e?.correctedResponse ?? null, e?.marking ?? null]
}

export function evidenceFields(row: Record<string, unknown>) {
  return row.first_status == null ? {} : { responseEvidence: {
    firstResponseStatus: row.first_status, firstResponse: row.first_response, correctedResponse: row.corrected_response,
    ...(row.marking != null && { marking: row.marking }),
  } }
}

export function rawResponse(response: string, evidence: ReviewedAnswer['responseEvidence']) {
  return evidence ? evidence.firstResponse : response || null
}

function ensureAnswer(db: DatabaseSync, attempt: string, slot: string) {
  const row = db.prepare('SELECT id FROM answers WHERE attempt_id=? AND slot=?').get(attempt,slot)
  if (!row) throw new Error('题目不属于本次试卷')
  return String(row.id)
}

export function onlineInput(db: DatabaseSync, attempt: string, answer: ExamAnswerInput) {
  const id = ensureAnswer(db, attempt, answer.questionId)
  db.prepare('UPDATE answers SET response=?,answered_at=? WHERE id=?').run(answer.response, answer.updatedAt, id)
  db.prepare(`INSERT INTO paper_answer_order(answer_id,input_position)
    SELECT ?,COUNT(*) FROM paper_answer_order o JOIN answers a ON a.id=o.answer_id WHERE a.attempt_id=? AND o.input_position IS NOT NULL
    ON CONFLICT(answer_id) DO UPDATE SET input_position=COALESCE(input_position,excluded.input_position)`).run(id, attempt)
}

export function readInputs(db: DatabaseSync, attempt: string): ExamAnswerInput[] {
  return db.prepare(`SELECT slot,response,answered_at FROM answers a JOIN paper_answer_order o ON o.answer_id=a.id
    WHERE a.attempt_id=? AND o.input_position IS NOT NULL ORDER BY input_position`).all(attempt).map(r => ({
    questionId: String(r.slot), response: String(r.response ?? ''), updatedAt: Number(r.answered_at), hintCount: 0,
  }))
}

export function readReview(db: DatabaseSync, attempt: string): ReviewedAnswer[] {
  return db.prepare(`SELECT a.* FROM answers a JOIN paper_answer_order o ON o.answer_id=a.id
    WHERE a.attempt_id=? AND o.review_position IS NOT NULL ORDER BY review_position`).all(attempt).map(r => reviewedAnswerSchema.parse({
    questionId: r.slot, response: r.display_response ?? '', status: r.judgment === 'wrong' ? 'incorrect' : r.judgment,
    score: r.score, reason: r.feedback, ...evidenceFields(r),
  }))
}

export function writeReview(db: DatabaseSync, attempt: string, rows: ReviewedAnswer[], method: string) {
  const update = db.prepare(`UPDATE answers SET display_response=?,judgment=?,score=?,feedback=?,grading=?,
    first_status=?,first_response=?,corrected_response=?,marking=?,
    response=CASE WHEN answered_at IS NULL AND confirmed=0 THEN ? ELSE response END WHERE id=?`)
  rows.forEach((r, i) => {
    const id = ensureAnswer(db, attempt, r.questionId)
    update.run(r.response, r.status === 'incorrect' ? 'wrong' : r.status, r.score, r.reason, method,
      ...evidenceColumns(r.responseEvidence), rawResponse(r.response, r.responseEvidence), id)
    db.prepare(`INSERT INTO paper_answer_order(answer_id,review_position) VALUES(?,?)
      ON CONFLICT(answer_id) DO UPDATE SET review_position=excluded.review_position`).run(id, i)
  })
}

export function archiveGrades(db: DatabaseSync, attempt: string, request: string, phase: 'before' | 'after' | 'transcribed' | 'confirmed' | 'reviewed',
  rows: ReviewedAnswer[], at: number, reviewer?: string, correction?: string) {
  const insert = db.prepare(`INSERT INTO paper_grade_history(answer_id,request_id,correction_id,phase,position,at,reviewer,response,status,score,reason,first_status,first_response,corrected_response,marking)
    VALUES((SELECT id FROM answers WHERE attempt_id=? AND slot=?),?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  rows.forEach((r, i) => insert.run(attempt, r.questionId, request, correction ?? null, phase, i, at, reviewer ?? null,
    r.response, r.status, r.score, r.reason, ...evidenceColumns(r.responseEvidence)))
}

export function recordResult(db: DatabaseSync, attempt: string, score: number, at: number, reviewer: string) {
  const total = db.prepare('SELECT COALESCE(SUM(max_points),0) AS total FROM answers WHERE attempt_id=?').get(attempt)
  db.prepare(`INSERT INTO paper_results(attempt_id,confirmed_at,reviewer,total_points) VALUES(?,?,?,?)
    ON CONFLICT(attempt_id) DO UPDATE SET confirmed_at=excluded.confirmed_at,reviewer=excluded.reviewer,total_points=excluded.total_points`).run(attempt, at, reviewer, Number(total?.total ?? 0))
  db.prepare("UPDATE attempts SET status='confirmed',total_score=? WHERE id=?").run(score, attempt)
  db.prepare("UPDATE answers SET confirmed=1,grading='parent' WHERE attempt_id=?").run(attempt)
}

export function readResult(db: DatabaseSync, attempt: string): ExamAttemptView['result'] {
  const r = db.prepare(`SELECT a.total_score,COALESCE(r.total_points,p.total_score) AS total_points,r.confirmed_at,r.reviewer FROM paper_results r
    JOIN attempts a ON a.id=r.attempt_id JOIN papers p ON p.id=a.paper_id WHERE r.attempt_id=?`).get(attempt)
  if (r) return { score: Number(r.total_score), totalPoints: Number(r.total_points), confirmedAt: Number(r.confirmed_at), reviewerSessionId: String(r.reviewer) }
}
