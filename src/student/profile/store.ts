/** Protected profile edits use optimistic revisions; assessments refer to native attempts. */
import type { DatabaseSync } from 'node:sqlite'
import { ownerParts } from '../records/learning.ts'
import { termId } from '../records/identity.ts'
import { migrateTables } from '../shared-io.ts'
import { personalProfileSchema, assessmentSchema, profileCommandSchema, type PersonalProfile, type ProfileCommand, type LearningAssessment } from './schema.ts'

const schema = `CREATE TABLE IF NOT EXISTS learning_profiles (
  term_id TEXT PRIMARY KEY REFERENCES terms(term_id),
  preferred_name TEXT NOT NULL DEFAULT '',
  grade_label TEXT NOT NULL DEFAULT '',
  goal TEXT NOT NULL DEFAULT '',
  progress_note TEXT NOT NULL DEFAULT '',
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision >= 0),
  updated_at INTEGER NOT NULL DEFAULT 0 CHECK(updated_at >= 0)
) STRICT;
CREATE TABLE IF NOT EXISTS profile_notes (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  note_id TEXT NOT NULL,
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY(term_id, note_id)
) STRICT;
CREATE TABLE IF NOT EXISTS course_progress (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  course_id TEXT NOT NULL,
  state TEXT CHECK(state IN ('active','done')),
  opened_at INTEGER,
  synced_at INTEGER,
  open_seq INTEGER CHECK(open_seq IS NULL OR open_seq > 0),
  PRIMARY KEY(term_id, course_id)
) STRICT;
CREATE INDEX IF NOT EXISTS course_progress_recent ON course_progress(term_id, open_seq DESC);
CREATE TABLE IF NOT EXISTS lesson_progress (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  subject_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  directory_hash TEXT,
  state TEXT NOT NULL CHECK(state IN ('active','done')),
  completed_at INTEGER,
  PRIMARY KEY(term_id, subject_id, lesson_id),
  CHECK((state = 'done') = (completed_at IS NOT NULL))
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS lesson_progress_one_active ON lesson_progress(term_id, subject_id) WHERE state = 'active';
CREATE TABLE IF NOT EXISTS learning_assessments (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  session_id TEXT NOT NULL,
  native_attempt_id TEXT NOT NULL,
  outcome TEXT NOT NULL CHECK(outcome IN ('correct','incorrect','unknown')),
  hint TEXT NOT NULL CHECK(hint IN ('independent','assisted','unknown')),
  reason TEXT NOT NULL,
  concept_id TEXT,
  target_id TEXT,
  PRIMARY KEY(term_id, session_id, native_attempt_id)
) STRICT;`

type ProfileRow = { preferred_name: string; grade_label: string; goal: string; progress_note: string; revision: number }
type NoteRow = { note_id: string; text: string; created_at: number }
type CourseRow = { course_id: string; state: string | null; opened_at: number | null; synced_at: number | null; open_seq: number | null }
type LessonRow = { subject_id: string; lesson_id: string; directory_hash: string | null; state: string; completed_at: number | null }
type AssessmentRow = { native_attempt_id: string; outcome: string; hint: string; reason: string; concept_id: string | null; target_id: string | null }
type LegacyProfile = PersonalProfile & { notes: { id: string; text: string; at: number }[] }

const tableExists = (db: DatabaseSync, table: string) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table)
const tableColumns = (db: DatabaseSync, table: string) => (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(row => String(row.name))

function transaction<T>(db: DatabaseSync, fn: () => T): T {
  let result!: T
  migrateTables(db, () => { result = fn() })
  return result
}

/** Preserve the revision digest of a textbook topic key; opaque legacy keys have no directory hash. */
function parseTopicKey(lessonId: string): { bookId: string; directoryHash: string; sourceLessonId: string; concept: string } | null {
  if (!lessonId.startsWith('[')) return null
  try {
    const parsed: unknown = JSON.parse(lessonId)
    if (!Array.isArray(parsed) || parsed.length < 3 || parsed.length > 4) return null
    const [bookId, directoryHash, sourceLessonId, concept = ''] = parsed
    if (typeof bookId !== 'string' || typeof directoryHash !== 'string' || typeof sourceLessonId !== 'string' || typeof concept !== 'string') return null
    return { bookId, directoryHash, sourceLessonId, concept }
  } catch { return null }
}

/** Resolve a verified legacy lesson topic key to the canonical chapter_id and textbook subject. */
function verifiedLesson(db: DatabaseSync, topic: { bookId: string; sourceLessonId: string; concept: string }) {
  if (topic.concept !== '' || !tableExists(db, 'lessons') || !tableExists(db, 'textbooks')) return null
  const chapterId = `${topic.bookId}:${topic.sourceLessonId}`
  const row = db.prepare(`SELECT l.chapter_id,t.subject_id FROM lessons l JOIN textbooks t ON t.book_id=l.book_id
    WHERE l.chapter_id=? AND l.book_id=?`).get(chapterId, topic.bookId) as { chapter_id: string; subject_id: string } | undefined
  return row ? { lessonId: String(row.chapter_id), subject: String(row.subject_id) } : null
}

/** Old completed lesson maps did not carry a subject; recover it from the active map or textbook row. */
function subjectOf(db: DatabaseSync, lessonId: string, currentLessons: Record<string, string>): string {
  for (const [subject, id] of Object.entries(currentLessons)) if (id === lessonId) return subject
  const topic = parseTopicKey(lessonId)
  if (topic && tableExists(db, 'textbooks')) {
    const row = db.prepare('SELECT subject_id FROM textbooks WHERE book_id=?').get(topic.bookId) as { subject_id: string } | undefined
    if (row) return String(row.subject_id)
  }
  return 'other'
}

/** New writes store canonical chapter ids when the book lesson is verified; unknown legacy keys stay intact. */
function lessonForWrite(db: DatabaseSync, raw: string): { lessonId: string; directoryHash: string | null } {
  const topic = parseTopicKey(raw)
  if (topic) {
    const verified = verifiedLesson(db, topic)
    if (verified) return { lessonId: verified.lessonId, directoryHash: topic.directoryHash }
    return { lessonId: raw, directoryHash: topic.directoryHash }
  }
  return { lessonId: raw, directoryHash: null }
}

/** Rebuild the public topic-key form from a canonical chapter id plus its recorded directory digest. */
function lessonApiKey(db: DatabaseSync, lessonId: string, directoryHash: string | null): string {
  if (lessonId.startsWith('[') || directoryHash === null) return lessonId
  if (tableExists(db, 'lessons')) {
    const row = db.prepare('SELECT book_id FROM lessons WHERE chapter_id=?').get(lessonId) as { book_id: string } | undefined
    if (row) {
      const bookId = String(row.book_id)
      if (lessonId.startsWith(`${bookId}:`)) return JSON.stringify([bookId, directoryHash, lessonId.slice(bookId.length + 1), ''])
    }
  }
  const colon = lessonId.indexOf(':')
  return colon > 0 ? JSON.stringify([lessonId.slice(0, colon), directoryHash, lessonId.slice(colon + 1), '']) : lessonId
}

/** Old profile read recovered launches from opened timestamps and the last pointer. */
function recoverLegacy(profile: LegacyProfile): LegacyProfile {
  const opened = Object.keys(profile.courseOpenedAt ?? {})
  if (profile.lastCourseId) opened.push(profile.lastCourseId)
  for (const id of opened) (profile.courseProgress ??= {})[id] ??= 'active'
  return profile
}

/** Relational learner profile, observations, course/lesson progress and native-attempt assessments. */
export class LearningProfileStore {
  constructor(private readonly db: DatabaseSync) {
    transaction(db, () => this.ensure())
  }

  /** Create new tables and migrate old owner/body rows in one idempotent step. */
  private ensure(): void {
    if (tableExists(this.db, 'learning_profiles') && tableColumns(this.db, 'learning_profiles').includes('owner')) {
      this.db.exec('ALTER TABLE learning_profiles RENAME TO legacy_learning_profiles')
    }
    if (tableExists(this.db, 'learning_assessments') && tableColumns(this.db, 'learning_assessments').includes('owner')) {
      this.db.exec('ALTER TABLE learning_assessments RENAME TO legacy_learning_assessments')
    }
    this.db.exec(schema)
    if (tableExists(this.db, 'legacy_learning_profiles')) {
      this.migrateProfiles()
      this.db.exec('DROP TABLE legacy_learning_profiles')
    }
    if (tableExists(this.db, 'legacy_learning_assessments')) {
      this.migrateAssessments()
      this.db.exec('DROP TABLE legacy_learning_assessments')
    }
  }

  private migrateProfiles(): void {
    const insertProfile = this.db.prepare(`INSERT INTO learning_profiles(term_id,preferred_name,grade_label,goal,progress_note,revision,updated_at)
      VALUES(?,?,?,?,?,?,0)`)
    const insertNote = this.db.prepare('INSERT INTO profile_notes(term_id,note_id,text,created_at) VALUES(?,?,?,?)')
    const insertCourse = this.db.prepare('INSERT INTO course_progress(term_id,course_id,state,opened_at,synced_at,open_seq) VALUES(?,?,?,?,?,?)')
    const insertLesson = this.db.prepare(`INSERT INTO lesson_progress(term_id,subject_id,lesson_id,directory_hash,state,completed_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(term_id,subject_id,lesson_id) DO UPDATE SET directory_hash=excluded.directory_hash,state=excluded.state,completed_at=excluded.completed_at`)
    for (const row of this.db.prepare('SELECT owner,revision,body FROM legacy_learning_profiles ORDER BY revision DESC, rowid').all() as { owner: string; revision: number; body: string }[]) {
      const profile = recoverLegacy(personalProfileSchema.parse({ ...JSON.parse(String(row.body)), revision: Number(row.revision) }))
      const term = termId(this.db, String(row.owner))
      if (this.db.prepare('SELECT 1 FROM learning_profiles WHERE term_id=?').get(term)) {
        if (row.revision || Object.values(profile.fields).some(Boolean) || profile.notes.length || profile.lastCourseId ||
          [profile.courseProgress, profile.courseOpenedAt, profile.currentLessons, profile.completedLessons].some(map => Object.keys(map ?? {}).length)) {
          throw new Error('同一学期存在多份学习档案，无法自动合并')
        }
        for (const [id, at] of Object.entries(profile.courseSyncedAt ?? {})) {
          this.db.prepare(`INSERT INTO course_progress(term_id,course_id,synced_at) VALUES(?,?,?)
            ON CONFLICT(term_id,course_id) DO UPDATE SET synced_at=max(coalesce(synced_at,0),excluded.synced_at)`).run(term,id,at)
        }
        continue
      }
      insertProfile.run(term, profile.fields.name, profile.fields.grade, profile.fields.goal, profile.fields.progress, Number(row.revision))
      for (const note of profile.notes) insertNote.run(term, note.id, note.text, note.at)
      const courses = new Map<string, { state?: 'active' | 'done'; openedAt: number | null; syncedAt: number | null; openSeq: number | null }>()
      const entry = (id: string) => {
        let value = courses.get(id)
        if (!value) { value = { openedAt: null, syncedAt: null, openSeq: null }; courses.set(id, value) }
        return value
      }
      for (const [id, state] of Object.entries(profile.courseProgress ?? {})) entry(id).state = state
      for (const [id, at] of Object.entries(profile.courseOpenedAt ?? {})) entry(id).openedAt = at
      for (const [id, at] of Object.entries(profile.courseSyncedAt ?? {})) entry(id).syncedAt = at
      const opened = [...new Set([...Object.keys(profile.courseOpenedAt ?? {}), ...(profile.lastCourseId ? [profile.lastCourseId] : [])])]
      const others = opened.filter(id => id !== profile.lastCourseId).sort((a, b) =>
        (entry(a).openedAt ?? 0) - (entry(b).openedAt ?? 0) || a.localeCompare(b))
      const sequence = profile.lastCourseId ? [...others, profile.lastCourseId] : others
      for (const [index, id] of sequence.entries()) {
        const course = entry(id)
        course.state ??= 'active'
        course.openSeq = index + 1
      }
      if (profile.lastCourseId) entry(profile.lastCourseId)
      for (const [id, course] of courses) insertCourse.run(term, id, course.state ?? null, course.openedAt, course.syncedAt, course.openSeq)
      const currentLessons = profile.currentLessons ?? {}, completedLessons = profile.completedLessons ?? {}
      for (const [subject, lessonKey] of Object.entries(currentLessons)) {
        const topic = parseTopicKey(lessonKey), verified = topic ? verifiedLesson(this.db, topic) : null
        const lesson = lessonForWrite(this.db, lessonKey)
        insertLesson.run(term, verified?.subject ?? subject, lesson.lessonId, lesson.directoryHash, 'active', null)
      }
      for (const [lessonKey, completedAt] of Object.entries(completedLessons)) {
        const topic = parseTopicKey(lessonKey), verified = topic ? verifiedLesson(this.db, topic) : null
        const lesson = lessonForWrite(this.db, lessonKey)
        const subject = verified?.subject ?? subjectOf(this.db, lessonKey, currentLessons)
        insertLesson.run(term, subject, lesson.lessonId, lesson.directoryHash, 'done', completedAt)
      }
    }
  }

  private migrateAssessments(): void {
    const insert = this.db.prepare(`INSERT INTO learning_assessments(term_id,session_id,native_attempt_id,outcome,hint,reason,concept_id,target_id)
      VALUES(?,?,?,?,?,?,?,?)`)
    for (const row of this.db.prepare('SELECT owner,session_id,attempt_id,body FROM legacy_learning_assessments ORDER BY rowid').all() as { owner: string; session_id: string; attempt_id: string; body: string }[]) {
      const value = assessmentSchema.parse(JSON.parse(String(row.body)))
      insert.run(termId(this.db, String(row.owner)), String(row.session_id), value.attemptId, value.outcome, value.hint, value.reason, value.conceptId ?? null, value.targetId ?? null)
    }
  }

  private readTerm(term: string): PersonalProfile {
    const profile = this.db.prepare('SELECT preferred_name,grade_label,goal,progress_note,revision FROM learning_profiles WHERE term_id=?').get(term) as ProfileRow | undefined
    const notes = (this.db.prepare('SELECT note_id,text,created_at FROM profile_notes WHERE term_id=? ORDER BY rowid').all(term) as NoteRow[])
      .map(row => ({ id: String(row.note_id), text: String(row.text), at: Number(row.created_at) }))
    const courses = this.db.prepare('SELECT course_id,state,opened_at,synced_at,open_seq FROM course_progress WHERE term_id=? ORDER BY rowid').all(term) as CourseRow[]
    const lessons = this.db.prepare('SELECT subject_id,lesson_id,directory_hash,state,completed_at FROM lesson_progress WHERE term_id=? ORDER BY rowid').all(term) as LessonRow[]
    const courseProgress: Record<string, 'active' | 'done'> = {}, courseOpenedAt: Record<string, number> = {}, courseSyncedAt: Record<string, number> = {}
    for (const row of courses) {
      const id = String(row.course_id)
      if (row.state === 'active' || row.state === 'done') courseProgress[id] = row.state
      if (row.opened_at !== null) courseOpenedAt[id] = Number(row.opened_at)
      if (row.synced_at !== null) courseSyncedAt[id] = Number(row.synced_at)
    }
    const sorted = (map: Record<string, number>) => Object.fromEntries(Object.entries(map).sort((a, b) => b[1] - a[1]))
    const last = this.db.prepare('SELECT course_id FROM course_progress WHERE term_id=? AND open_seq IS NOT NULL ORDER BY open_seq DESC, rowid DESC LIMIT 1').get(term) as { course_id: string } | undefined
    const currentLessons: Record<string, string> = {}, completedLessons: Record<string, number> = {}
    for (const row of lessons) {
      const lessonId = lessonApiKey(this.db, String(row.lesson_id), row.directory_hash === null ? null : String(row.directory_hash))
      if (row.state === 'active') currentLessons[String(row.subject_id)] = lessonId
      else if (row.state === 'done') completedLessons[lessonId] = Number(row.completed_at)
    }
    const value: PersonalProfile = {
      revision: profile ? Number(profile.revision) : 0,
      fields: profile
        ? { name: String(profile.preferred_name), grade: String(profile.grade_label), progress: String(profile.progress_note), goal: String(profile.goal) }
        : { name: '', grade: '', progress: '', goal: '' },
      notes,
      lastCourseId: last ? String(last.course_id) : null,
      ...(Object.keys(courseProgress).length ? { courseProgress } : {}),
      ...(Object.keys(courseOpenedAt).length ? { courseOpenedAt: sorted(courseOpenedAt) } : {}),
      ...(Object.keys(courseSyncedAt).length ? { courseSyncedAt: sorted(courseSyncedAt) } : {}),
      ...(Object.keys(currentLessons).length || Object.keys(completedLessons).length ? { currentLessons, completedLessons } : {}),
    }
    return personalProfileSchema.parse(value)
  }

  read(owner: string): PersonalProfile {
    return this.readTerm(termId(this.db, owner))
  }

  /** Whether this term has an explicitly saved learner profile. */
  hasProfile(owner: string): boolean {
    const term = owner.startsWith('{') ? ownerParts(owner).termId : owner
    return !!this.db.prepare('SELECT 1 FROM learning_profiles WHERE term_id=?').get(term)
  }

  /** Increment the manual revision guard; automatic opens and result syncs never call this. */
  private bumpRevision(term: string, fields?: PersonalProfile['fields']): void {
    const now = Date.now()
    const row = this.db.prepare('SELECT revision FROM learning_profiles WHERE term_id=?').get(term) as { revision: number } | undefined
    if (row) {
      const result = fields
        ? this.db.prepare('UPDATE learning_profiles SET preferred_name=?,grade_label=?,progress_note=?,goal=?,revision=revision+1,updated_at=? WHERE term_id=? AND revision=?')
          .run(fields.name, fields.grade, fields.progress, fields.goal, now, term, Number(row.revision))
        : this.db.prepare('UPDATE learning_profiles SET revision=revision+1,updated_at=? WHERE term_id=? AND revision=?').run(now, term, Number(row.revision))
      if (!result.changes) throw new Error('学习档案已更新，请刷新后核对草稿再保存')
      return
    }
    const result = fields
      ? this.db.prepare('INSERT INTO learning_profiles(term_id,preferred_name,grade_label,progress_note,goal,revision,updated_at) VALUES(?,?,?,?,?,1,?) ON CONFLICT(term_id) DO NOTHING')
        .run(term, fields.name, fields.grade, fields.progress, fields.goal, now)
      : this.db.prepare("INSERT INTO learning_profiles(term_id,preferred_name,grade_label,progress_note,goal,revision,updated_at) VALUES(?,'','','','',1,?) ON CONFLICT(term_id) DO NOTHING").run(term, now)
    if (!result.changes) throw new Error('学习档案已更新，请刷新后核对草稿再保存')
  }

  command(owner: string, raw: ProfileCommand): PersonalProfile {
    const command = profileCommandSchema.parse(raw)
    const term = termId(this.db, owner)
    return transaction(this.db, () => {
      const current = this.readTerm(term)
      if (command.action !== 'note' && command.revision !== current.revision) throw new Error('学习档案已更新，请刷新后核对草稿再保存')
      if (command.action === 'course-progress') {
        this.db.prepare(`INSERT INTO course_progress(term_id,course_id,state) VALUES(?,?,?)
          ON CONFLICT(term_id,course_id) DO UPDATE SET state=excluded.state`)
          .run(term, command.id, command.state === 'clear' ? null : command.state)
        this.bumpRevision(term)
        return this.readTerm(term)
      }
      if (command.action === 'lesson-progress') {
        const lesson = lessonForWrite(this.db, command.id)
        if (command.state === 'active') {
          this.db.prepare("DELETE FROM lesson_progress WHERE term_id=? AND subject_id=? AND state='active' AND lesson_id<>?").run(term, command.subject, lesson.lessonId)
          this.db.prepare(`INSERT INTO lesson_progress(term_id,subject_id,lesson_id,directory_hash,state,completed_at) VALUES(?,?,?,?,'active',NULL)
            ON CONFLICT(term_id,subject_id,lesson_id) DO UPDATE SET directory_hash=excluded.directory_hash,state='active',completed_at=NULL`)
            .run(term, command.subject, lesson.lessonId, lesson.directoryHash)
        } else if (command.state === 'done') {
          this.db.prepare(`INSERT INTO lesson_progress(term_id,subject_id,lesson_id,directory_hash,state,completed_at) VALUES(?,?,?,?,'done',?)
            ON CONFLICT(term_id,subject_id,lesson_id) DO UPDATE SET directory_hash=excluded.directory_hash,state='done',completed_at=excluded.completed_at`)
            .run(term, command.subject, lesson.lessonId, lesson.directoryHash, Date.now())
        } else {
          this.db.prepare('DELETE FROM lesson_progress WHERE term_id=? AND subject_id=? AND lesson_id IN (?,?)').run(term, command.subject, lesson.lessonId, command.id)
        }
        this.bumpRevision(term)
        return this.readTerm(term)
      }
      if (command.action === 'save') {
        this.bumpRevision(term, command.fields)
        return this.readTerm(term)
      }
      const prior = this.db.prepare('SELECT text FROM profile_notes WHERE term_id=? AND note_id=?').get(term, command.id) as { text: string } | undefined
      if (prior) {
        if (String(prior.text) !== command.text) throw new Error('观察记录的请求身份已用于其他内容')
        return current
      }
      const count = Number((this.db.prepare('SELECT count(*) AS count FROM profile_notes WHERE term_id=?').get(term) as { count: number }).count)
      if (count >= 500) throw new Error('观察记录已达到 500 条，请将新的补充写入近期学习目标')
      this.db.prepare('INSERT INTO profile_notes(term_id,note_id,text,created_at) VALUES(?,?,?,?)').run(term, command.id, command.text, Date.now())
      this.bumpRevision(term)
      return this.readTerm(term)
    })
  }

  /** Opening records a monotonic sequence and starts an unset/cleared course without overriding completion. */
  opened(owner: string, id: string): void {
    const term = termId(this.db, owner)
    transaction(this.db, () => {
      const next = Number((this.db.prepare('SELECT COALESCE(MAX(open_seq),0)+1 AS next FROM course_progress WHERE term_id=?').get(term) as { next: number }).next)
      this.db.prepare(`INSERT INTO course_progress(term_id,course_id,state,opened_at,open_seq) VALUES(?,?,'active',?,?)
        ON CONFLICT(term_id,course_id) DO UPDATE SET
          state=CASE WHEN course_progress.state IS NULL THEN 'active' ELSE course_progress.state END,
          opened_at=excluded.opened_at, open_seq=excluded.open_seq`).run(term, id, Date.now(), next)
    })
  }

  /** Syncing result metadata never activates a cleared course, marks completion or changes the revision. */
  synced(owner: string, id: string): void {
    const term = termId(this.db, owner)
    this.db.prepare(`INSERT INTO course_progress(term_id,course_id,synced_at) VALUES(?,?,?)
      ON CONFLICT(term_id,course_id) DO UPDATE SET synced_at=excluded.synced_at`).run(term, id, Date.now())
  }

  private assessmentFromRow(row: AssessmentRow): LearningAssessment {
    return assessmentSchema.parse({
      attemptId: String(row.native_attempt_id), outcome: row.outcome, hint: row.hint, reason: String(row.reason),
      ...(row.concept_id !== null ? { conceptId: String(row.concept_id) } : {}),
      ...(row.target_id !== null ? { targetId: String(row.target_id) } : {}),
    })
  }

  assess(owner: string, sessionId: string, raw: LearningAssessment): void {
    const assessment = assessmentSchema.parse(raw)
    const term = termId(this.db, owner)
    transaction(this.db, () => {
      const prior = this.db.prepare(`SELECT native_attempt_id,outcome,hint,reason,concept_id,target_id FROM learning_assessments
        WHERE term_id=? AND session_id=? AND native_attempt_id=?`).get(term, sessionId, assessment.attemptId) as AssessmentRow | undefined
      if (prior) {
        const saved = this.assessmentFromRow(prior)
        if (saved.outcome !== assessment.outcome || saved.hint !== assessment.hint || saved.reason !== assessment.reason ||
          saved.conceptId !== assessment.conceptId || saved.targetId !== assessment.targetId) {
          throw new Error('This attempt already has an assessment; retain the original and evaluate a new attempt.')
        }
        return
      }
      this.db.prepare(`INSERT INTO learning_assessments(term_id,session_id,native_attempt_id,outcome,hint,reason,concept_id,target_id)
        VALUES(?,?,?,?,?,?,?,?)`).run(term, sessionId, assessment.attemptId, assessment.outcome, assessment.hint, assessment.reason,
          assessment.conceptId ?? null, assessment.targetId ?? null)
    })
  }

  assessment(owner: string, sessionId: string, attemptId: string): LearningAssessment | undefined {
    const term = termId(this.db, owner)
    const row = this.db.prepare(`SELECT native_attempt_id,outcome,hint,reason,concept_id,target_id FROM learning_assessments
      WHERE term_id=? AND session_id=? AND native_attempt_id=?`).get(term, sessionId, attemptId) as AssessmentRow | undefined
    return row ? this.assessmentFromRow(row) : undefined
  }

  assessmentsForSession(owner: string, sessionId: string): Map<string, LearningAssessment> {
    const term = termId(this.db, owner), map = new Map<string, LearningAssessment>()
    const rows = this.db.prepare(`SELECT native_attempt_id,outcome,hint,reason,concept_id,target_id FROM learning_assessments
      WHERE term_id=? AND session_id=? ORDER BY rowid`).all(term, sessionId) as AssessmentRow[]
    for (const row of rows) map.set(String(row.native_attempt_id), this.assessmentFromRow(row))
    return map
  }
}
