/** Shared question and activity tables. A slot identifies one occurrence within an activity. */
export const subjects = `
CREATE TABLE IF NOT EXISTS subjects(id TEXT PRIMARY KEY, name TEXT NOT NULL UNIQUE) STRICT;
INSERT OR IGNORE INTO subjects VALUES('math','数学'),('chinese','语文'),('english','英语'),('other','其他');`;
export const learningSchema = `
CREATE TABLE IF NOT EXISTS questions(
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, subject_id TEXT NOT NULL REFERENCES subjects,
  variant_of TEXT REFERENCES questions, manual INTEGER NOT NULL DEFAULT 0 CHECK(manual IN (0,1)),
  type TEXT NOT NULL, stem TEXT NOT NULL, reference_answer TEXT, explanation TEXT, rubric TEXT, hint TEXT,
  normalize_spaces INTEGER, case_sensitive INTEGER,
  review_status TEXT NOT NULL DEFAULT 'pending' CHECK(review_status IN ('pending','linked','no-match')),
  reviewed_at INTEGER, created_at INTEGER NOT NULL, revision INTEGER NOT NULL DEFAULT 1,
  UNIQUE(owner,id)
) STRICT;
CREATE INDEX IF NOT EXISTS questions_scope ON questions(owner,subject_id,review_status);
CREATE TABLE IF NOT EXISTS question_knowledge_points(
  question_id TEXT NOT NULL REFERENCES questions ON DELETE CASCADE,
  knowledge_point_id TEXT NOT NULL REFERENCES knowledge_points,
  position INTEGER NOT NULL CHECK(position>=0), lesson_id TEXT, concept_id TEXT,
  PRIMARY KEY(question_id,knowledge_point_id), UNIQUE(question_id,position)
) STRICT;
CREATE INDEX IF NOT EXISTS point_questions ON question_knowledge_points(knowledge_point_id,question_id);
CREATE TABLE IF NOT EXISTS question_proposals(
  question_id TEXT NOT NULL REFERENCES questions ON DELETE CASCADE,
  knowledge_point_id TEXT REFERENCES knowledge_points ON DELETE CASCADE,
  name TEXT CHECK(name IS NULL OR length(trim(name))>0),
  reason TEXT NOT NULL, created_at INTEGER NOT NULL,
  CHECK((knowledge_point_id IS NULL) <> (name IS NULL)),
  UNIQUE(question_id,knowledge_point_id), UNIQUE(question_id,name)
) STRICT;
CREATE TABLE IF NOT EXISTS papers(
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, subject_id TEXT NOT NULL REFERENCES subjects,
  title TEXT NOT NULL, source TEXT NOT NULL CHECK(source IN ('school','generated')),
  total_score REAL, duration_minutes INTEGER, exam_date TEXT, created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL, book_id TEXT, row_revision INTEGER NOT NULL DEFAULT 1,
  receipt TEXT, UNIQUE(owner,id)
) STRICT;
CREATE INDEX IF NOT EXISTS papers_owner_updated ON papers(owner,source,updated_at DESC);
CREATE TABLE IF NOT EXISTS attempts(
  id TEXT PRIMARY KEY, owner TEXT NOT NULL, learner_id TEXT NOT NULL, term_id TEXT NOT NULL,
  source TEXT NOT NULL CHECK(source IN ('workbook','generated','school','standalone','practice','redo','variant','targeted','correction','course')),
  paper_id TEXT, workbook_section_id TEXT REFERENCES workbook_sections(id),
  started_at INTEGER NOT NULL, submitted_at INTEGER, duration_minutes INTEGER, total_score REAL, status TEXT NOT NULL,
  source_session_id TEXT, mode TEXT, attempt_code TEXT UNIQUE, request_id TEXT UNIQUE,
  actual_date TEXT, row_revision INTEGER NOT NULL DEFAULT 1, confirm_request_id TEXT, confirm_hash TEXT,
  FOREIGN KEY(owner,paper_id) REFERENCES papers(owner,id),
  CHECK(paper_id IS NULL OR workbook_section_id IS NULL),
  CHECK((source IN ('generated','school'))=(paper_id IS NOT NULL))
) STRICT;
CREATE INDEX IF NOT EXISTS attempts_owner_started ON attempts(owner,source,started_at DESC);
CREATE INDEX IF NOT EXISTS attempts_status ON attempts(owner,source,status,started_at DESC);
CREATE INDEX IF NOT EXISTS attempts_paper ON attempts(paper_id,started_at DESC);
CREATE INDEX IF NOT EXISTS attempts_section ON attempts(workbook_section_id,started_at DESC);

CREATE TABLE IF NOT EXISTS answers(
  id TEXT PRIMARY KEY, attempt_id TEXT NOT NULL REFERENCES attempts ON DELETE CASCADE,
  question_id TEXT NOT NULL REFERENCES questions, slot TEXT NOT NULL, position INTEGER NOT NULL DEFAULT 0,
  response TEXT, display_response TEXT, judgment TEXT NOT NULL
    CHECK(judgment IN ('pending','unreadable','blank','unknown','correct','wrong','partial')),
  score REAL, grading TEXT, answered_at INTEGER, first_status TEXT, first_response TEXT, corrected_response TEXT,
  marking TEXT, feedback TEXT, hint TEXT, confirmed INTEGER NOT NULL DEFAULT 0 CHECK(confirmed IN (0,1)),
  number TEXT NOT NULL DEFAULT '', max_points REAL, seen_revision INTEGER, UNIQUE(attempt_id,slot)
) STRICT;
CREATE TABLE IF NOT EXISTS review_activities(
  answer_id TEXT PRIMARY KEY REFERENCES answers ON DELETE CASCADE,
  original_answer_id TEXT NOT NULL REFERENCES answers, CHECK(answer_id<>original_answer_id)
) STRICT;
CREATE INDEX IF NOT EXISTS review_by_origin ON review_activities(original_answer_id);
CREATE INDEX IF NOT EXISTS answers_question ON answers(question_id,confirmed,answered_at DESC);
CREATE INDEX IF NOT EXISTS answers_activity ON answers(attempt_id,position);
CREATE TRIGGER IF NOT EXISTS matching_answer_owner BEFORE INSERT ON answers
WHEN NOT EXISTS(SELECT 1 FROM attempts a JOIN questions q ON a.owner=q.owner WHERE a.id=NEW.attempt_id AND q.id=NEW.question_id)
BEGIN SELECT RAISE(ABORT, '作答与题目不属于同一学习档案'); END;
CREATE TRIGGER IF NOT EXISTS matching_answer_update BEFORE UPDATE OF attempt_id,question_id ON answers
WHEN NOT EXISTS(SELECT 1 FROM attempts a JOIN questions q ON a.owner=q.owner WHERE a.id=NEW.attempt_id AND q.id=NEW.question_id)
BEGIN SELECT RAISE(ABORT, '作答与题目不属于同一学习档案'); END;
CREATE TRIGGER IF NOT EXISTS matching_paper_source BEFORE INSERT ON attempts
WHEN NEW.paper_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM papers p WHERE p.id=NEW.paper_id AND p.source=NEW.source AND p.owner=NEW.owner)
BEGIN SELECT RAISE(ABORT, '作答与试卷来源不一致'); END;
` + ['question_knowledge_points', 'question_proposals'].flatMap(table => ['INSERT', 'UPDATE'].map(event => `
CREATE TRIGGER IF NOT EXISTS ${table}_${event} BEFORE ${event} ON ${table}
WHEN NEW.knowledge_point_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM questions q JOIN knowledge_points k USING(owner,subject_id)
  WHERE q.id=NEW.question_id AND k.id=NEW.knowledge_point_id)
BEGIN SELECT RAISE(ABORT, '题目与知识点必须属于同一档案和学科'); END;`)).join('');
//# sourceMappingURL=learning-schema.js.map