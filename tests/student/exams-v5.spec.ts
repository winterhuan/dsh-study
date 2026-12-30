import { DatabaseSync } from 'node:sqlite'
import { mkdtempSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { it, expect, onTestFinished } from 'vitest'
import { ensureLearningCore } from '../../src/student/records/learning.ts'
import { ExamStore } from '../../src/student/exams/store.ts'
import { ensureExamStorage } from '../../src/student/exams/paper-migration.ts'
import { ensureSchoolStorage, readTranscript } from '../../src/student/exams/school-rows.ts'
import { examVersionSchema, type ExamAttemptView, type ExamVersionReceipt } from '../../src/student/exams/schema.ts'
import { schoolQuestionSchema } from '../../src/student/exams/school-schema.ts'

const owner = JSON.stringify({ learnerId: 'student', termId: 'fall' })
const version = examVersionSchema.parse({ paperId: 'math', title: 'Friday review', firstMode: 'paper',
  subject: 'math', bookId: 'grade3', scopeTitle: 'Division', totalPoints: 5,
  rules: { kind: 'quiz', feedback: 'per-question', hintsAllowed: true, timeLimitMinutes: 12 },
  pageRanges: [{ start: 0, end: 1 }], passages: [{ id: 'story', title: 'Pencils', content: 'Divide 12 pencils among three students.' }],
  questions: [{ id: 'division', prompt: 'How many pencils each?', kind: 'single-choice', options: ['3','4','6'],
    passageId: 'story', acceptedAnswers: ['4'], maxPoints: 5, rubric: 'Equal shares', hint: 'Count groups.',
    rubricSteps: [{ label: 'Divide', points: 3 }, { label: 'Check', points: 2 }],
    answerRules: { normalizeMathOperators: false }, mathDiagram: { kind: 'bar-model', rows: [{ label: 'Pencils',
      segments: [{ value: 4, unknown: true }, { value: 4 }, { value: 4 }] }] } }],
})

function fixture() {
  const db = new DatabaseSync(':memory:'), dir = mkdtempSync(join(tmpdir(), 'exam-v5-'))
  onTestFinished(() => { db.close(); rmSync(dir, { recursive: true, force: true }) })
  db.exec(`CREATE TABLE workbook_sections(id TEXT PRIMARY KEY) STRICT;
    CREATE TABLE knowledge_points(id TEXT PRIMARY KEY,owner TEXT,subject_id TEXT) STRICT;`)
  ensureLearningCore(db)
  return { db, dir }
}

function historical(db: DatabaseSync) {
  db.exec(`CREATE TABLE exam_papers(paper_id,owner,title,subject,book_id,latest_version_id,row_revision,created_at,updated_at);
    CREATE TABLE exam_versions(version_id,paper_id,version_number,status,body,row_revision,created_at,sealed_at);
    CREATE TABLE exam_attempts(attempt_id,owner,learner_id,term_id,source_session_id,paper_id,version_id,mode,state,started_at,submitted_at,row_revision,request_id,answers_json,review_json,result_json);
    CREATE TABLE exam_corrections(correction_id,request_id,attempt_id,question_id,previous_json,current_json,reviewer_session_id,created_at);
    CREATE TABLE exam_operations(request_id,input_hash,created_at,result_json);
    CREATE TABLE exam_hints(request_id,attempt_id,question_id,created_at);
    INSERT INTO exam_hints VALUES('help','activity','division',111);`)
  db.prepare("INSERT INTO exam_papers VALUES('math',?,'Friday review','math','grade3','edition',2,100,102)").run(owner)
  db.prepare("INSERT INTO exam_versions VALUES('edition','math',1,'sealed',?,2,100,102)").run(JSON.stringify(version))
  const inputs = [{ questionId: 'division', response: '3', updatedAt: 112, hintCount: 1 }]
  const review = [{ questionId: 'division', response: '4', status: 'correct', score: 5, reason: 'Checked the original.' }]
  const result = { score: 5, totalPoints: 5, confirmedAt: 130, reviewerSessionId: 'parent' }
  db.prepare(`INSERT INTO exam_attempts VALUES('activity',?,'student','fall','session','math','edition','online','confirmed',110,113,6,'begin',?,?,?)`)
    .run(owner, JSON.stringify(inputs), JSON.stringify(review), JSON.stringify(result))
  db.prepare(`INSERT INTO exam_corrections VALUES('recheck','correct','activity','division',?,?,'parent',130)`)
    .run(JSON.stringify({ ...review[0], response: '3', status: 'incorrect', score: 0 }), JSON.stringify(review[0]))
  db.prepare(`INSERT INTO exam_operations VALUES('begin','digest',110,?)`).run(JSON.stringify({ id: 'activity', versionId: 'edition', review }))
  return { inputs, review, result }
}

it('migrates sealed scoring details, raw answers and regrades only once, preserving all projections', () => {
  const { db } = fixture(), { inputs, review, result } = historical(db)
  db.exec('BEGIN')
  ensureExamStorage(db, () => 'MATH1234')
  db.exec('COMMIT')
  ensureExamStorage(db, () => 'SHOULDNOTCHANGE')
  expect(db.prepare('SELECT id,attempt_code,total_score FROM attempts').all()).toMatchObject([{ id: 'activity', attempt_code: 'MATH1234', total_score: 5 }])
  expect(db.prepare('SELECT response,display_response,judgment,confirmed FROM answers').all()).toMatchObject([{ response: '3', display_response: '4', judgment: 'correct', confirmed: 1 }])
  expect(db.prepare('SELECT score FROM paper_grade_history ORDER BY id').all()).toEqual([{ score: 0 }, { score: 5 }])
  expect(db.prepare("SELECT name FROM sqlite_schema WHERE name GLOB 'exam_*'").all()).toEqual([])
  expect(db.prepare("SELECT name FROM sqlite_schema WHERE name IN ('paper_versions','paper_attempt_questions')").all()).toEqual([])
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
  expect(inputs[0]?.response).toBe('3')
  expect(review[0]?.score).toBe(result.score)
})

it('rolls back an unreadable historical grade without dropping the original tables', () => {
  const { db } = fixture()
  historical(db)
  db.exec(`UPDATE exam_attempts SET review_json='bad'`)
  expect(() => ensureExamStorage(db, () => 'CODE')).toThrow()
  expect(db.prepare('SELECT review_json FROM exam_attempts').get()?.review_json).toBe('bad')
  expect(db.prepare('SELECT * FROM papers').all()).toEqual([])
})

it('keeps explicit bank links scoped, allows edited paper text and separates retakes', () => {
  const { db, dir } = fixture(), store = new ExamStore(db, dir)
  db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,created_at) VALUES('bank',?,'math','single-choice',?,1)`).run(owner, version.questions[0]!.prompt)
  const selected = { ...version, questions: [{ ...version.questions[0]!, bankQuestionId: 'bank' }] }
  const call = (command: unknown) => store.command(owner, 'student','fall','session','parent',command)
  const saved = call({ action: 'save-draft', requestId: 'bad', version: { ...selected, questions: [{ ...selected.questions[0], prompt: 'Different' }] } }) as ExamVersionReceipt
  const { versionId, paperId } = saved
  call({ action: 'save-draft', requestId: 'edit', versionId, revision: saved.revision, version: selected })
  call({ action: 'seal', requestId: 'seal', versionId, paperId, revision: 3 })
  db.exec("UPDATE questions SET stem='Bank edit' WHERE id='bank'")
  expect(store.getVersion(versionId, owner).version.questions[0]?.prompt).toBe('Bank edit')
  for (const id of ['first','second']) {
    const attempt = call({ action: 'start', mode: 'online', requestId: id, paperId, versionId }) as ExamAttemptView
    const command = { action: 'answer', requestId: 'response-' + id, attemptId: attempt.id,
      answer: { questionId: 'division', response: '4', updatedAt: 12 } }
    expect(call(command)).toEqual(call(command))
    const submitted = call({ action: 'submit', requestId: 'submit-' + id, attemptId: attempt.id }) as ExamAttemptView
    expect(submitted.review[0]?.score).toBe(5)
  }
  expect(db.prepare('SELECT question_id FROM answers').all()).toEqual([{ question_id: 'bank' }, { question_id: 'bank' }])
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('migrates school page history with independent blanks, regions and an unknown initial response', () => {
  const { db } = fixture()
  db.exec(`CREATE TABLE school_papers(id,owner,manifest,receipt); CREATE TABLE school_reviews(paper,page,revision,operation,reviewed,at,reviewer,body);`)
  db.prepare(`INSERT INTO school_papers VALUES('term',?,'["front"]','receipt')`).run(owner)
  const evidence = { firstResponseStatus: 'not-recorded', firstResponse: null, correctedResponse: '4', marking: 'wrong' }
  const q = schoolQuestionSchema.parse({ id: 'q1', number: '1', stem: '12 / 3 = __', answer: '4', judgment: 'wrong', responseEvidence: evidence,
    parts: [{ prompt: 'Quotient', answer: '4', reference: '4', judgment: 'wrong', responseEvidence: evidence }],
    regions: [{ pageId: 'front', x: 0.25, y: 0.15, width: 0.25, height: 0.1 }] })
  const add = db.prepare(`INSERT INTO school_reviews VALUES('term','front',?,?,?,?, 'parent',?)`)
  add.run(1, 'ocr', 0, 100, JSON.stringify([{ ...q, judgment: 'unknown' }]))
  add.run(2, 'verify', 1, 120, JSON.stringify([q]))
  ensureSchoolStorage(db, id => ({ id, title: 'Division', subject: 'math', date: '2026-11-01', closed: true, pages: [] }))
  expect(readTranscript(db, 2)).toEqual([q])
  expect(db.prepare('SELECT response,display_response,corrected_response,judgment,slot FROM answers').all()).toEqual([
    { response: null, display_response: '4', corrected_response: '4', judgment: 'wrong', slot: 'q1' },
  ])
  expect(db.prepare('SELECT total_score FROM attempts').all()).toEqual([{ total_score: null }])
  expect(db.prepare('PRAGMA foreign_key_check').all()).toEqual([])
})

it('rebuilds native v5 paper tables into stable slots and keeps legacy version aliases', () => {
  const { db } = fixture()
  db.exec(`ALTER TABLE papers ADD COLUMN latest_version_id TEXT;
  ALTER TABLE attempts ADD COLUMN version_id TEXT;
  CREATE TABLE paper_versions(
    version_id TEXT PRIMARY KEY, paper_id TEXT NOT NULL, version_number INTEGER NOT NULL, status TEXT NOT NULL,
    title TEXT NOT NULL, subject TEXT NOT NULL, book_id TEXT NOT NULL, first_mode TEXT NOT NULL, scope_title TEXT NOT NULL,
    kind TEXT NOT NULL, feedback TEXT NOT NULL, time_limit INTEGER, hints_allowed INTEGER NOT NULL, total_points REAL NOT NULL,
    has_passages INTEGER NOT NULL, row_revision INTEGER NOT NULL, created_at INTEGER NOT NULL, sealed_at INTEGER
  );
  CREATE TABLE paper_questions(
    id INTEGER PRIMARY KEY, paper_id TEXT NOT NULL, version_id TEXT, page_id TEXT, slot TEXT NOT NULL, question_id TEXT NOT NULL,
    position INTEGER NOT NULL, number TEXT NOT NULL, type TEXT NOT NULL, stem TEXT NOT NULL, reference_answer TEXT,
    points REAL, rubric TEXT, hint TEXT, normalize_spaces INTEGER, case_sensitive INTEGER, passage_id TEXT,
    explicit_bank INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE paper_ranges(version_id TEXT NOT NULL, start INTEGER NOT NULL, end INTEGER NOT NULL, PRIMARY KEY(version_id,start));
  CREATE TABLE paper_passages(version_id TEXT NOT NULL, position INTEGER NOT NULL, id TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, sourceLessonId TEXT,
    PRIMARY KEY(version_id,id));`)
  db.prepare(`INSERT INTO papers(id,owner,subject_id,title,source,created_at,updated_at,book_id,latest_version_id,row_revision)
    VALUES('paper',?,'math','old','generated',1,2,'book','v2',2)`).run(owner)
  db.prepare(`INSERT INTO questions(id,owner,subject_id,type,stem,reference_answer,rubric,hint,created_at,revision)
    VALUES('q',?,'math','short-answer','authoritative current text','4','Current rubric','Current hint',1,4)`).run(owner)
  const addVersion = db.prepare(`INSERT INTO paper_versions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  addVersion.run('v1','paper',1,'sealed','Old 1','math','book','online','scope','quiz','per-question',10,1,3,0,1,1,2)
  addVersion.run('v2','paper',2,'draft','Old 2','math','book','online','scope','quiz','per-question',10,1,4,0,2,3,null)
  const addQuestion = db.prepare(`INSERT INTO paper_questions VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`)
  addQuestion.run(10,'paper','v1',null,'q','q',0,'1','short-answer','old question 1','3',3,'old rubric','old hint',0,0,null,0)
  addQuestion.run(11,'paper','v2',null,'q','q',0,'1','short-answer','old question 2','4',4,'new rubric','new hint',0,0,null,0)
  db.prepare('INSERT INTO paper_ranges VALUES(?,?,?)').run('v2',0,1)
  db.prepare('INSERT INTO paper_passages VALUES(?,?,?,?,?,?)').run('v2',0,'p','Passage','Current passage',null)
  db.prepare(`INSERT INTO attempts(id,owner,learner_id,term_id,paper_id,version_id,mode,status,started_at,row_revision,source)
    VALUES('attempt',?,'student','fall','paper','v1','online','in-progress',10,1,'generated')`).run(owner)

  ensureExamStorage(db, () => 'unused')
  expect(db.prepare("SELECT name FROM sqlite_schema WHERE name='paper_versions'").get()).toBeUndefined()
  expect(db.prepare('PRAGMA table_info(paper_questions)').all().map(row => row.name)).toEqual([
    'id','paper_id','page_id','slot','question_id','position','number','points','passage_id','explicit_bank','question_revision',
  ])
  expect(db.prepare('SELECT version_id,paper_id FROM paper_version_aliases ORDER BY version_id').all()).toEqual([
    { version_id: 'v1', paper_id: 'paper' }, { version_id: 'v2', paper_id: 'paper' },
  ])
  expect(db.prepare('SELECT slot,position,number,points FROM paper_questions').all()).toEqual([
    { slot: 'q', position: 0, number: '1', points: 4 },
  ])
  expect(db.prepare('SELECT paper_id,attempt_code FROM attempts').all()).toEqual([{ paper_id:'paper', attempt_code:'unused' }])
  expect(db.prepare("SELECT 1 FROM pragma_table_info('attempts') WHERE name='version_id'").get()).toBeUndefined()
  expect(db.prepare('SELECT slot,position,number,max_points,seen_revision FROM answers').all()).toEqual([
    { slot: 'q', position: 0, number: '1', max_points: 3, seen_revision: 4 },
  ])
  expect(new ExamStore(db, '/tmp').getVersion('v1', owner).version.questions[0]?.prompt).toBe('authoritative current text')
  ensureExamStorage(db, () => 'changed')
  expect(db.prepare('SELECT COUNT(*) AS count FROM paper_questions').get()).toEqual({ count: 1 })
})
