PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;
PRAGMA journal_mode = WAL;
PRAGMA synchronous = FULL;

BEGIN IMMEDIATE;

CREATE TEMP TABLE student_v2_empty_guard (existing_objects INTEGER CONSTRAINT empty_database_required CHECK (existing_objects = 0));
INSERT INTO student_v2_empty_guard SELECT count(*) FROM main.sqlite_schema WHERE name NOT LIKE 'sqlite_%';
INSERT INTO student_v2_empty_guard SELECT user_version FROM pragma_user_version;
DROP TABLE student_v2_empty_guard;

CREATE TABLE learners (
  learner_id TEXT PRIMARY KEY,
  display_name TEXT,
  created_at INTEGER NOT NULL CHECK (created_at >= 0)
) STRICT;

CREATE TABLE terms (
  term_id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners,
  label TEXT NOT NULL,
  grade INTEGER CHECK (grade BETWEEN 1 AND 12),
  starts_on TEXT,
  ends_on TEXT CHECK (ends_on >= starts_on),
  settings_json TEXT NOT NULL CHECK (json_valid(settings_json) AND json_type(settings_json) = 'object'),
  row_revision INTEGER NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  UNIQUE (term_id, learner_id),
  UNIQUE (learner_id, starts_on, ends_on)
) STRICT;

CREATE TABLE workspace_settings (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  workspace_id TEXT NOT NULL UNIQUE,
  learner_id TEXT NOT NULL REFERENCES learners,
  active_term_id TEXT NOT NULL,
  row_revision INTEGER NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  FOREIGN KEY (active_term_id, learner_id) REFERENCES terms (term_id, learner_id)
) STRICT;

CREATE TABLE files (
  file_id TEXT PRIMARY KEY,
  relative_path TEXT NOT NULL UNIQUE CHECK (
    length(relative_path) > 0 AND relative_path NOT LIKE '/%' AND
    instr(relative_path, '\') = 0 AND instr(relative_path, ':') = 0 AND
    instr('/' || relative_path || '/', '/../') = 0 AND
    instr('/' || relative_path || '/', '/./') = 0 AND instr(relative_path, '//') = 0
  ),
  sha256 TEXT NOT NULL CHECK (length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
  byte_length INTEGER NOT NULL CHECK (byte_length >= 0),
  media_type TEXT NOT NULL,
  created_at INTEGER NOT NULL CHECK (created_at >= 0)
) STRICT;

CREATE TABLE books (
  book_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subject TEXT NOT NULL CHECK (subject IN ('chinese', 'math', 'english', 'other')),
  edition TEXT,
  expected_pages INTEGER CHECK (expected_pages > 0),
  directory_revision INTEGER NOT NULL DEFAULT 0 CHECK (directory_revision >= 0),
  directory_hash TEXT CHECK (directory_hash IS NULL OR (length(directory_hash) = 64 AND directory_hash NOT GLOB '*[^0-9a-f]*')),
  row_revision INTEGER NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  archived_at INTEGER,
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  metadata_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata_json)),
  index_json TEXT CHECK (index_json IS NULL OR json_valid(index_json)),
  CHECK ((directory_revision = 0 AND directory_hash IS NULL) OR (directory_revision > 0 AND directory_hash IS NOT NULL))
) STRICT;

CREATE TABLE pages (
  page_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books,
  position INTEGER NOT NULL CHECK (position > 0),
  printed_page TEXT NOT NULL DEFAULT '',
  original_file_id TEXT NOT NULL REFERENCES files,
  excluded INTEGER NOT NULL DEFAULT 0 CHECK (excluded IN (0, 1)),
  duplicate_of TEXT,
  markdown_file_id TEXT UNIQUE REFERENCES files,
  confirmed_at INTEGER CHECK (confirmed_at >= 0),
  row_revision INTEGER NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  metadata_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(metadata_json)),
  UNIQUE (book_id, page_id),
  FOREIGN KEY (book_id, duplicate_of) REFERENCES pages (book_id, page_id),
  CHECK (confirmed_at IS NULL OR markdown_file_id IS NOT NULL),
  CHECK (duplicate_of IS NULL OR duplicate_of <> page_id)
) STRICT;

CREATE INDEX pages_reading_order ON pages (book_id, position, page_id);

CREATE TABLE textbook_jobs (
  job_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books,
  page_id TEXT,
  kind TEXT NOT NULL CHECK (kind IN ('parse', 'index')),
  request_key TEXT NOT NULL,
  input_hash TEXT NOT NULL CHECK (length(input_hash) = 64 AND input_hash NOT GLOB '*[^0-9a-f]*'),
  base_revision INTEGER NOT NULL CHECK (base_revision > 0),
  model_json TEXT NOT NULL CHECK (json_valid(model_json) AND json_type(model_json) = 'object'),
  state TEXT NOT NULL CHECK (state IN ('queued', 'running', 'succeeded', 'failed', 'uncertain', 'conflict', 'cancelled')),
  checkpoint_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(checkpoint_json) AND json_type(checkpoint_json) = 'object'),
  artifacts_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(artifacts_json) AND json_type(artifacts_json) = 'object'),
  error TEXT,
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  updated_at INTEGER NOT NULL CHECK (updated_at >= created_at),
  UNIQUE (book_id, request_key),
  FOREIGN KEY (book_id, page_id) REFERENCES pages (book_id, page_id),
  CHECK ((kind = 'parse' AND page_id IS NOT NULL) OR (kind = 'index' AND page_id IS NULL))
) STRICT;

CREATE UNIQUE INDEX one_page_job ON textbook_jobs (page_id) WHERE kind = 'parse' AND state IN ('queued', 'running');
CREATE UNIQUE INDEX one_index_job ON textbook_jobs (book_id) WHERE kind = 'index' AND state IN ('queued', 'running');

CREATE TABLE page_assets (
  page_id TEXT NOT NULL REFERENCES pages,
  position INTEGER NOT NULL CHECK (position > 0),
  file_id TEXT NOT NULL REFERENCES files,
  crop_json TEXT CHECK (crop_json IS NULL OR (json_valid(crop_json) AND json_type(crop_json) = 'object')),
  PRIMARY KEY (page_id, position)
) STRICT;

CREATE TABLE chapters (
  chapter_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books,
  title TEXT NOT NULL,
  unit_title TEXT NOT NULL DEFAULT '',
  position INTEGER NOT NULL CHECK (position > 0),
  supplemental INTEGER NOT NULL DEFAULT 0 CHECK (supplemental IN (0, 1)),
  retired_at INTEGER,
  UNIQUE (book_id, chapter_id)
) STRICT;

CREATE TABLE chapter_pages (
  book_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  PRIMARY KEY (chapter_id, page_id),
  UNIQUE (chapter_id, position),
  UNIQUE (page_id),
  FOREIGN KEY (book_id, chapter_id) REFERENCES chapters (book_id, chapter_id),
  FOREIGN KEY (book_id, page_id) REFERENCES pages (book_id, page_id)
) STRICT;

CREATE TABLE review_receipts (
  receipt_id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('plan', 'course', 'assessment')),
  input_hash TEXT NOT NULL CHECK (length(input_hash) = 64 AND input_hash NOT GLOB '*[^0-9a-f]*'),
  policy_version TEXT NOT NULL,
  model TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('passed', 'rejected')),
  verdict_json TEXT NOT NULL CHECK (json_valid(verdict_json) AND json_type(verdict_json) = 'object'),
  checked_at INTEGER NOT NULL CHECK (checked_at >= 0),
  UNIQUE (kind, input_hash, policy_version, model)
) STRICT;

CREATE TABLE courses (
  course_id TEXT PRIMARY KEY,
  request_key TEXT NOT NULL UNIQUE,
  request_hash TEXT NOT NULL CHECK (length(request_hash) = 64 AND request_hash NOT GLOB '*[^0-9a-f]*'),
  requested_term_id TEXT NOT NULL REFERENCES terms,
  conversation_id TEXT NOT NULL,
  title TEXT NOT NULL,
  subject TEXT NOT NULL CHECK (subject IN ('chinese', 'math', 'english')),
  selection_json TEXT NOT NULL CHECK (json_valid(selection_json) AND json_type(selection_json) = 'object'),
  generation_input_json TEXT CHECK (generation_input_json IS NULL OR (json_valid(generation_input_json) AND json_type(generation_input_json) = 'object')),
  state TEXT NOT NULL CHECK (state IN ('admitted', 'draft', 'submitting', 'generating', 'review', 'published', 'rejected', 'failed', 'uncertain')),
  plan_input_hash TEXT,
  plan_receipt_id TEXT REFERENCES review_receipts,
  course_input_hash TEXT,
  course_receipt_id TEXT REFERENCES review_receipts,
  server_url TEXT NOT NULL,
  external_learner_key TEXT,
  external_job_id TEXT,
  classroom_id TEXT,
  classroom_snapshot_json TEXT CHECK (classroom_snapshot_json IS NULL OR (json_valid(classroom_snapshot_json) AND json_type(classroom_snapshot_json) = 'object')),
  sealed_at INTEGER,
  published_at INTEGER,
  error TEXT,
  row_revision INTEGER NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  request_json TEXT CHECK (request_json IS NULL OR json_valid(request_json)),
  lesson_json TEXT CHECK (lesson_json IS NULL OR json_valid(lesson_json)),
  block_json TEXT CHECK (block_json IS NULL OR json_valid(block_json)),
  job_json TEXT CHECK (job_json IS NULL OR json_valid(job_json)),
  capture_key TEXT UNIQUE,
  capture_json TEXT CHECK (capture_json IS NULL OR json_valid(capture_json)),
  UNIQUE (server_url, external_job_id),
  UNIQUE (server_url, classroom_id),
  UNIQUE (course_id, external_learner_key),
  CHECK ((state = 'published') = (published_at IS NOT NULL)),
  CHECK (state <> 'published' OR (sealed_at IS NOT NULL AND published_at IS NOT NULL AND classroom_id IS NOT NULL AND classroom_snapshot_json IS NOT NULL AND course_receipt_id IS NOT NULL)),
  CHECK (state NOT IN ('submitting', 'generating', 'review', 'published', 'uncertain') OR sealed_at IS NOT NULL),
  CHECK (sealed_at IS NULL OR (generation_input_json IS NOT NULL AND plan_input_hash IS NOT NULL AND plan_receipt_id IS NOT NULL))
) STRICT;

CREATE TABLE course_chapters (
  course_id TEXT NOT NULL REFERENCES courses,
  chapter_id TEXT NOT NULL,
  book_id TEXT NOT NULL,
  directory_revision INTEGER NOT NULL CHECK (directory_revision > 0),
  title TEXT NOT NULL,
  unit_title TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  PRIMARY KEY (course_id, chapter_id),
  UNIQUE (course_id, chapter_id, book_id),
  UNIQUE (course_id, position),
  FOREIGN KEY (book_id, chapter_id) REFERENCES chapters (book_id, chapter_id)
) STRICT;

CREATE INDEX courses_by_chapter ON course_chapters (chapter_id, course_id);

CREATE TABLE course_questions (
  course_id TEXT NOT NULL REFERENCES courses,
  question_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  type TEXT NOT NULL CHECK (type IN ('single', 'multiple', 'short_answer')),
  prompt TEXT NOT NULL CHECK (length(prompt) > 0),
  options_json TEXT NOT NULL CHECK (json_valid(options_json) AND json_type(options_json) = 'array'),
  answer_json TEXT NOT NULL CHECK (json_valid(answer_json) AND json_type(answer_json) IN ('text', 'array')),
  explanation TEXT NOT NULL,
  criterion_json TEXT NOT NULL CHECK (json_valid(criterion_json) AND json_type(criterion_json) = 'object'),
  capability_json TEXT NOT NULL CHECK (json_valid(capability_json) AND json_type(capability_json) = 'object'),
  max_points REAL NOT NULL CHECK (max_points > 0),
  scene_id TEXT,
  external_question_id TEXT,
  external_snapshot_json TEXT CHECK (external_snapshot_json IS NULL OR json_valid(external_snapshot_json)),
  PRIMARY KEY (course_id, question_id),
  UNIQUE (course_id, position),
  UNIQUE (course_id, scene_id, external_question_id),
  CHECK ((scene_id IS NULL AND external_question_id IS NULL AND external_snapshot_json IS NULL) OR (scene_id IS NOT NULL AND external_question_id IS NOT NULL AND external_snapshot_json IS NOT NULL))
) STRICT;

CREATE TABLE question_sources (
  course_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  page_id TEXT NOT NULL REFERENCES pages,
  start_byte INTEGER NOT NULL CHECK (start_byte >= 0),
  end_byte INTEGER NOT NULL CHECK (end_byte > start_byte),
  source_sha256 TEXT NOT NULL CHECK (length(source_sha256) = 64 AND source_sha256 NOT GLOB '*[^0-9a-f]*'),
  source_byte_length INTEGER NOT NULL CHECK (source_byte_length >= end_byte),
  PRIMARY KEY (course_id, question_id, page_id, start_byte),
  FOREIGN KEY (course_id, question_id) REFERENCES course_questions
) STRICT;

CREATE TABLE study_attempts (
  attempt_id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners,
  term_id TEXT NOT NULL,
  course_id TEXT NOT NULL REFERENCES courses,
  launch_key TEXT NOT NULL UNIQUE,
  state TEXT NOT NULL CHECK (state IN ('starting', 'active', 'paused', 'completed', 'cancelled')),
  started_at INTEGER,
  completed_at INTEGER,
  progress_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(progress_json) AND json_type(progress_json) = 'object'),
  row_revision INTEGER NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  UNIQUE (attempt_id, course_id),
  FOREIGN KEY (term_id, learner_id) REFERENCES terms (term_id, learner_id),
  CHECK (state NOT IN ('active', 'paused', 'completed') OR started_at IS NOT NULL),
  CHECK ((state = 'completed' AND completed_at IS NOT NULL AND completed_at >= started_at) OR (state <> 'completed' AND completed_at IS NULL))
) STRICT;

CREATE INDEX study_by_term ON study_attempts (term_id, created_at);
CREATE INDEX study_by_learner_course ON study_attempts (learner_id, course_id, created_at);

CREATE TABLE source_sessions (
  session_id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  learner_id TEXT NOT NULL REFERENCES learners,
  external_learner_key TEXT NOT NULL,
  external_session_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  captured_through INTEGER NOT NULL DEFAULT -1 CHECK (captured_through >= -1),
  UNIQUE (course_id, external_session_id),
  UNIQUE (session_id, course_id),
  FOREIGN KEY (course_id, external_learner_key) REFERENCES courses (course_id, external_learner_key)
) STRICT;

CREATE TABLE source_records (
  session_id TEXT NOT NULL REFERENCES source_sessions,
  record_id TEXT NOT NULL,
  seq INTEGER NOT NULL CHECK (seq >= 0),
  phase TEXT NOT NULL CHECK (phase IN ('draft', 'submitted', 'reviewed', 'unknown')),
  scene_id TEXT,
  payload_json TEXT NOT NULL CHECK (json_valid(payload_json) AND json_type(payload_json) = 'object'),
  payload_hash TEXT NOT NULL CHECK (length(payload_hash) = 64 AND payload_hash NOT GLOB '*[^0-9a-f]*'),
  source_created_at TEXT NOT NULL,
  received_at INTEGER NOT NULL CHECK (received_at >= 0),
  attempt_id TEXT REFERENCES study_attempts,
  PRIMARY KEY (session_id, record_id),
  UNIQUE (session_id, seq)
) STRICT;

CREATE TABLE responses (
  response_id TEXT PRIMARY KEY,
  attempt_id TEXT NOT NULL,
  course_id TEXT NOT NULL,
  question_id TEXT NOT NULL,
  submission_no INTEGER NOT NULL CHECK (submission_no > 0),
  source_session_id TEXT NOT NULL,
  source_record_id TEXT NOT NULL,
  raw_answer_json TEXT NOT NULL CHECK (json_valid(raw_answer_json) AND json_type(raw_answer_json) IN ('text', 'array')),
  assistance TEXT NOT NULL DEFAULT 'unknown' CHECK (assistance IN ('unknown', 'independent', 'hint', 'worked-example')),
  answer_date_json TEXT NOT NULL DEFAULT '{"kind":"unknown"}' CHECK (json_valid(answer_date_json) AND json_type(answer_date_json) = 'object'),
  received_at INTEGER NOT NULL CHECK (received_at >= 0),
  response_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(response_json)),
  UNIQUE (response_id, source_session_id),
  UNIQUE (attempt_id, question_id, submission_no),
  UNIQUE (source_session_id, source_record_id, question_id),
  FOREIGN KEY (attempt_id, course_id) REFERENCES study_attempts (attempt_id, course_id),
  FOREIGN KEY (course_id, question_id) REFERENCES course_questions,
  FOREIGN KEY (source_session_id, course_id) REFERENCES source_sessions (session_id, course_id),
  FOREIGN KEY (source_session_id, source_record_id) REFERENCES source_records (session_id, record_id)
) STRICT;

CREATE TABLE assessments (
  response_id TEXT NOT NULL,
  revision INTEGER NOT NULL CHECK (revision > 0),
  request_key TEXT NOT NULL,
  source_session_id TEXT NOT NULL,
  official_record_id TEXT,
  input_hash TEXT NOT NULL CHECK (length(input_hash) = 64 AND input_hash NOT GLOB '*[^0-9a-f]*'),
  result TEXT NOT NULL CHECK (result IN ('correct', 'incorrect', 'partial', 'unassessed')),
  earned_points REAL CHECK (earned_points >= 0),
  state TEXT NOT NULL CHECK (state IN ('pending', 'accepted', 'rejected')),
  feedback TEXT NOT NULL,
  receipt_id TEXT REFERENCES review_receipts,
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  assessment_json TEXT NOT NULL DEFAULT '{}' CHECK (json_valid(assessment_json)),
  PRIMARY KEY (response_id, revision),
  UNIQUE (response_id, request_key),
  FOREIGN KEY (response_id, source_session_id) REFERENCES responses (response_id, source_session_id),
  FOREIGN KEY (source_session_id, official_record_id) REFERENCES source_records (session_id, record_id),
  CHECK (state <> 'accepted' OR (receipt_id IS NOT NULL AND result <> 'unassessed' AND earned_points IS NOT NULL))
) STRICT;

CREATE TRIGGER course_seal BEFORE UPDATE OF sealed_at ON courses
WHEN OLD.sealed_at IS NULL AND NEW.sealed_at IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'Course plan requires its matching passed receipt') WHERE NOT EXISTS (
    SELECT 1 FROM review_receipts WHERE receipt_id = NEW.plan_receipt_id AND kind = 'plan' AND status = 'passed' AND input_hash = NEW.plan_input_hash
  );
  SELECT RAISE(ABORT, 'Course requires chapters and questions') WHERE
    NOT EXISTS (SELECT 1 FROM course_chapters WHERE course_id = NEW.course_id) OR
    NOT EXISTS (SELECT 1 FROM course_questions WHERE course_id = NEW.course_id);
  SELECT RAISE(ABORT, 'Every question requires a pinned source') WHERE EXISTS (
    SELECT 1 FROM course_questions AS question WHERE question.course_id = NEW.course_id AND NOT EXISTS (
      SELECT 1 FROM question_sources AS source WHERE source.course_id = question.course_id AND source.question_id = question.question_id
    )
  );
  SELECT RAISE(ABORT, 'Textbook content changed; prepare the course from the current Markdown') WHERE EXISTS (
    SELECT 1 FROM question_sources AS source JOIN pages USING (page_id) JOIN files ON files.file_id = pages.markdown_file_id
    WHERE source.course_id = NEW.course_id AND (source.source_sha256 <> files.sha256 OR source.source_byte_length <> files.byte_length OR
      pages.excluded = 1 OR NOT EXISTS (SELECT 1 FROM chapter_pages JOIN course_chapters USING (chapter_id, book_id)
        WHERE course_chapters.course_id = NEW.course_id AND chapter_pages.page_id = source.page_id))
  );
END;

CREATE TRIGGER course_insert_unsealed BEFORE INSERT ON courses
WHEN NEW.sealed_at IS NOT NULL OR NEW.state NOT IN ('admitted', 'draft')
BEGIN SELECT RAISE(ABORT, 'Admit a course before sealing or publishing'); END;

CREATE TRIGGER course_publish BEFORE UPDATE OF state ON courses
WHEN NEW.state = 'published'
BEGIN
  SELECT RAISE(ABORT, 'Course requires its matching passed receipt') WHERE NOT EXISTS (
    SELECT 1 FROM review_receipts WHERE receipt_id = NEW.course_receipt_id AND kind = 'course' AND status = 'passed' AND input_hash = NEW.course_input_hash
  );
  SELECT RAISE(ABORT, 'Published questions require external bindings') WHERE EXISTS (
    SELECT 1 FROM course_questions WHERE course_id = NEW.course_id AND scene_id IS NULL
  );
END;

CREATE TRIGGER sealed_course_immutable BEFORE UPDATE ON courses
WHEN OLD.sealed_at IS NOT NULL AND (
  NEW.sealed_at IS NOT OLD.sealed_at OR NEW.generation_input_json IS NOT OLD.generation_input_json OR
  NEW.plan_input_hash IS NOT OLD.plan_input_hash OR NEW.plan_receipt_id IS NOT OLD.plan_receipt_id OR
  NEW.selection_json IS NOT OLD.selection_json OR NEW.request_hash IS NOT OLD.request_hash OR
  NEW.server_url IS NOT OLD.server_url OR NEW.external_learner_key IS NOT OLD.external_learner_key OR
  NEW.requested_term_id IS NOT OLD.requested_term_id OR NEW.subject IS NOT OLD.subject OR
  (OLD.external_job_id IS NOT NULL AND NEW.external_job_id IS NOT OLD.external_job_id) OR
  (OLD.classroom_id IS NOT NULL AND NEW.classroom_id IS NOT OLD.classroom_id) OR
  (OLD.published_at IS NOT NULL AND (NEW.state <> 'published' OR NEW.course_input_hash IS NOT OLD.course_input_hash OR
    NEW.course_receipt_id IS NOT OLD.course_receipt_id OR NEW.classroom_snapshot_json IS NOT OLD.classroom_snapshot_json OR NEW.published_at IS NOT OLD.published_at))
)
BEGIN SELECT RAISE(ABORT, 'Create a new course for changed teaching content'); END;

CREATE TRIGGER course_identity BEFORE UPDATE ON courses
WHEN NEW.course_id IS NOT OLD.course_id OR NEW.request_key IS NOT OLD.request_key OR NEW.request_hash IS NOT OLD.request_hash OR
  NEW.requested_term_id IS NOT OLD.requested_term_id OR NEW.conversation_id IS NOT OLD.conversation_id OR
  NEW.selection_json IS NOT OLD.selection_json OR (OLD.server_url <> '' AND NEW.server_url IS NOT OLD.server_url) OR (OLD.external_learner_key IS NOT NULL AND NEW.external_learner_key IS NOT OLD.external_learner_key) OR
  (OLD.state <> 'admitted' AND NEW.state = 'admitted')
BEGIN SELECT RAISE(ABORT, 'An admitted course retains its original request and source selection'); END;

CREATE TRIGGER study_requires_published_course BEFORE INSERT ON study_attempts
WHEN NOT EXISTS (
  SELECT 1 FROM courses JOIN terms ON terms.term_id = courses.requested_term_id
  WHERE courses.course_id = NEW.course_id AND courses.state = 'published' AND terms.learner_id = NEW.learner_id
)
BEGIN SELECT RAISE(ABORT, 'Study requires a published course for this learner'); END;

CREATE TRIGGER study_owner_immutable BEFORE UPDATE ON study_attempts
WHEN NEW.attempt_id IS NOT OLD.attempt_id OR NEW.learner_id IS NOT OLD.learner_id OR NEW.term_id IS NOT OLD.term_id OR NEW.course_id IS NOT OLD.course_id OR NEW.launch_key IS NOT OLD.launch_key OR (OLD.started_at IS NOT NULL AND NEW.started_at IS NOT OLD.started_at)
BEGIN SELECT RAISE(ABORT, 'Study ownership cannot change'); END;

CREATE TRIGGER term_owner_immutable BEFORE UPDATE ON terms
WHEN NEW.term_id IS NOT OLD.term_id OR NEW.learner_id IS NOT OLD.learner_id
BEGIN SELECT RAISE(ABORT, 'A term retains its original learner'); END;

CREATE TRIGGER source_session_identity BEFORE UPDATE ON source_sessions
WHEN NEW.session_id IS NOT OLD.session_id OR NEW.course_id IS NOT OLD.course_id OR NEW.learner_id IS NOT OLD.learner_id OR
  NEW.external_learner_key IS NOT OLD.external_learner_key OR NEW.external_session_id IS NOT OLD.external_session_id OR NEW.kind IS NOT OLD.kind OR
  NEW.captured_through < OLD.captured_through
BEGIN SELECT RAISE(ABORT, 'Original session ownership and checkpoint cannot be replaced'); END;

CREATE TRIGGER source_session_starts_uncaptured BEFORE INSERT ON source_sessions
WHEN NEW.captured_through <> -1
BEGIN SELECT RAISE(ABORT, 'Capture records before advancing the checkpoint'); END;

CREATE TRIGGER checkpoint_requires_records BEFORE UPDATE OF captured_through ON source_sessions
WHEN NEW.captured_through > OLD.captured_through
BEGIN
  SELECT RAISE(ABORT, 'Checkpoint would skip original records') WHERE (
    SELECT count(*) FROM source_records WHERE session_id = NEW.session_id AND seq > OLD.captured_through AND seq <= NEW.captured_through
  ) <> NEW.captured_through - OLD.captured_through;
END;

CREATE TRIGGER assessment_revision BEFORE INSERT ON assessments
BEGIN
  SELECT RAISE(ABORT, 'Assessment revisions must be consecutive') WHERE NEW.revision <> COALESCE((SELECT max(revision) FROM assessments WHERE response_id = NEW.response_id), 0) + 1;
  SELECT RAISE(ABORT, 'Assessment requires its matching passed receipt') WHERE NEW.state = 'accepted' AND NOT EXISTS (
    SELECT 1 FROM review_receipts WHERE receipt_id = NEW.receipt_id AND kind = 'assessment' AND status = 'passed' AND input_hash = NEW.input_hash
  );
  SELECT RAISE(ABORT, 'Official grade must reference a reviewed event') WHERE NEW.official_record_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM source_records WHERE session_id = NEW.source_session_id AND record_id = NEW.official_record_id AND phase = 'reviewed'
  );
  SELECT RAISE(ABORT, 'An older official grade cannot replace a newer one') WHERE EXISTS (
    SELECT 1 FROM assessments AS previous JOIN source_records AS original ON original.session_id = previous.source_session_id AND original.record_id = previous.official_record_id
    WHERE previous.response_id = NEW.response_id AND original.seq > COALESCE((SELECT seq FROM source_records WHERE session_id = NEW.source_session_id AND record_id = NEW.official_record_id), -1)
  );
  SELECT RAISE(ABORT, 'Points exceed the question maximum') WHERE NEW.earned_points > (
    SELECT question.max_points FROM responses AS response JOIN course_questions AS question ON question.course_id = response.course_id AND question.question_id = response.question_id WHERE response.response_id = NEW.response_id
  );
END;

CREATE TRIGGER files_update_current_markdown BEFORE UPDATE ON files
WHEN NEW.file_id IS NOT OLD.file_id OR NEW.relative_path IS NOT OLD.relative_path OR NEW.media_type IS NOT OLD.media_type OR NEW.created_at IS NOT OLD.created_at OR
  NOT EXISTS (SELECT 1 FROM pages WHERE markdown_file_id = OLD.file_id)
BEGIN SELECT RAISE(ABORT, 'Only current page Markdown content metadata can change'); END;
CREATE TRIGGER files_retained BEFORE DELETE ON files
BEGIN SELECT RAISE(ABORT, 'Registered files are retained for history and recovery'); END;
CREATE TRIGGER receipts_immutable BEFORE UPDATE ON review_receipts
BEGIN SELECT RAISE(ABORT, 'Review receipts are immutable'); END;
CREATE TRIGGER receipts_retained BEFORE DELETE ON review_receipts
BEGIN SELECT RAISE(ABORT, 'Review receipts are retained'); END;
CREATE TRIGGER records_immutable BEFORE UPDATE ON source_records
BEGIN SELECT RAISE(ABORT, 'Original source events are immutable'); END;
CREATE TRIGGER records_retained BEFORE DELETE ON source_records
BEGIN SELECT RAISE(ABORT, 'Original source events are retained'); END;
CREATE TRIGGER responses_immutable BEFORE UPDATE ON responses
BEGIN SELECT RAISE(ABORT, 'Original responses are immutable'); END;
CREATE TRIGGER responses_retained BEFORE DELETE ON responses
BEGIN SELECT RAISE(ABORT, 'Original responses are retained'); END;
CREATE TRIGGER assessments_immutable BEFORE UPDATE ON assessments
BEGIN SELECT RAISE(ABORT, 'Append an assessment revision'); END;
CREATE TRIGGER assessments_retained BEFORE DELETE ON assessments
BEGIN SELECT RAISE(ABORT, 'Assessment history is retained'); END;

CREATE TRIGGER page_revision BEFORE UPDATE ON pages
WHEN NEW.page_id IS NOT OLD.page_id OR NEW.book_id IS NOT OLD.book_id OR NEW.original_file_id IS NOT OLD.original_file_id OR
  (OLD.markdown_file_id IS NOT NULL AND NEW.markdown_file_id IS NOT OLD.markdown_file_id) OR NEW.row_revision <> OLD.row_revision + 1
BEGIN SELECT RAISE(ABORT, 'Keep page identity and increment its row revision'); END;

CREATE TRIGGER page_file_type BEFORE INSERT ON pages
WHEN NOT EXISTS (SELECT 1 FROM files WHERE file_id = NEW.original_file_id AND media_type IN ('image/jpeg', 'image/png', 'image/webp'))
BEGIN SELECT RAISE(ABORT, 'Original page requires an image file'); END;

CREATE TRIGGER markdown_file_insert BEFORE INSERT ON pages
WHEN NEW.markdown_file_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM files WHERE file_id = NEW.markdown_file_id AND media_type = 'text/markdown')
BEGIN SELECT RAISE(ABORT, 'Confirmed page requires a Markdown file'); END;
CREATE TRIGGER markdown_file_update BEFORE UPDATE OF markdown_file_id ON pages
WHEN NEW.markdown_file_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM files WHERE file_id = NEW.markdown_file_id AND media_type = 'text/markdown')
BEGIN SELECT RAISE(ABORT, 'Confirmed page requires a Markdown file'); END;
CREATE TRIGGER page_asset_insert BEFORE INSERT ON page_assets
WHEN NOT EXISTS (SELECT 1 FROM files WHERE file_id = NEW.file_id AND media_type IN ('image/jpeg', 'image/png', 'image/webp'))
BEGIN SELECT RAISE(ABORT, 'Page asset requires an image file'); END;
CREATE TRIGGER page_asset_update BEFORE UPDATE OF file_id ON page_assets
WHEN NOT EXISTS (SELECT 1 FROM files WHERE file_id = NEW.file_id AND media_type IN ('image/jpeg', 'image/png', 'image/webp'))
BEGIN SELECT RAISE(ABORT, 'Page asset requires an image file'); END;

CREATE TRIGGER source_chapter_admission BEFORE INSERT ON course_chapters
BEGIN
  SELECT RAISE(ABORT, 'Pin chapters during admission') WHERE
    NOT EXISTS (SELECT 1 FROM courses WHERE course_id = NEW.course_id AND state = 'admitted') OR NOT EXISTS (
      SELECT 1 FROM chapters JOIN books USING (book_id)
      WHERE chapters.chapter_id = NEW.chapter_id AND chapters.book_id = NEW.book_id AND chapters.retired_at IS NULL AND books.directory_revision = NEW.directory_revision
    );
  SELECT RAISE(ABORT, 'A course chapter requires confirmed pages') WHERE
    NOT EXISTS (SELECT 1 FROM chapter_pages WHERE chapter_id = NEW.chapter_id) OR EXISTS (
      SELECT 1 FROM chapter_pages JOIN pages USING (page_id, book_id)
      WHERE chapter_pages.chapter_id = NEW.chapter_id AND (pages.confirmed_at IS NULL OR pages.excluded = 1)
    );
END;
CREATE TRIGGER source_chapters_immutable BEFORE UPDATE ON course_chapters
BEGIN SELECT RAISE(ABORT, 'Admitted chapters are immutable'); END;
CREATE TRIGGER source_chapters_retained BEFORE DELETE ON course_chapters
BEGIN SELECT RAISE(ABORT, 'Admitted chapters are retained'); END;

CREATE TRIGGER question_insert_unsealed BEFORE INSERT ON course_questions
WHEN EXISTS (SELECT 1 FROM courses WHERE course_id = NEW.course_id AND sealed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'The submitted question set is sealed'); END;
CREATE TRIGGER question_delete_unsealed BEFORE DELETE ON course_questions
WHEN EXISTS (SELECT 1 FROM courses WHERE course_id = OLD.course_id AND sealed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'The submitted question set is sealed'); END;
CREATE TRIGGER question_update_unsealed BEFORE UPDATE ON course_questions
WHEN NEW.course_id IS NOT OLD.course_id OR NEW.question_id IS NOT OLD.question_id OR
  EXISTS (SELECT 1 FROM courses WHERE course_id = OLD.course_id AND published_at IS NOT NULL) OR
  (EXISTS (SELECT 1 FROM courses WHERE course_id = OLD.course_id AND sealed_at IS NOT NULL) AND (
    NEW.position IS NOT OLD.position OR NEW.type IS NOT OLD.type OR NEW.prompt IS NOT OLD.prompt OR
    NEW.options_json IS NOT OLD.options_json OR NEW.answer_json IS NOT OLD.answer_json OR NEW.explanation IS NOT OLD.explanation OR
    NEW.criterion_json IS NOT OLD.criterion_json OR json_extract(NEW.capability_json,'$.target') IS NOT json_extract(OLD.capability_json,'$.target') OR NEW.max_points IS NOT OLD.max_points
  ))
BEGIN SELECT RAISE(ABORT, 'The submitted question content is sealed'); END;

CREATE TRIGGER quote_insert_unsealed BEFORE INSERT ON question_sources
WHEN EXISTS (SELECT 1 FROM courses WHERE course_id = NEW.course_id AND sealed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'The submitted source references are sealed'); END;
CREATE TRIGGER quote_within_file BEFORE INSERT ON question_sources
WHEN NOT EXISTS (
  SELECT 1 FROM pages JOIN files ON files.file_id = pages.markdown_file_id
  JOIN chapter_pages USING (page_id) JOIN course_chapters ON course_chapters.chapter_id = chapter_pages.chapter_id AND course_chapters.book_id = chapter_pages.book_id
  WHERE course_chapters.course_id = NEW.course_id AND pages.page_id = NEW.page_id AND pages.confirmed_at IS NOT NULL AND pages.excluded = 0 AND
    NEW.source_sha256 = files.sha256 AND NEW.source_byte_length = files.byte_length AND NEW.end_byte <= files.byte_length
)
BEGIN SELECT RAISE(ABORT, 'A source range must fit a current confirmed page in the course chapters'); END;
CREATE TRIGGER quote_delete_unsealed BEFORE DELETE ON question_sources
WHEN EXISTS (SELECT 1 FROM courses WHERE course_id = OLD.course_id AND sealed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'The submitted source references are sealed'); END;
CREATE TRIGGER quote_update_unsealed BEFORE UPDATE ON question_sources
WHEN EXISTS (SELECT 1 FROM courses WHERE course_id IN (OLD.course_id, NEW.course_id) AND sealed_at IS NOT NULL)
BEGIN SELECT RAISE(ABORT, 'The submitted source references are sealed'); END;
CREATE TRIGGER quote_update_within_file BEFORE UPDATE ON question_sources
WHEN NOT EXISTS (
  SELECT 1 FROM pages JOIN files ON files.file_id = pages.markdown_file_id
  JOIN chapter_pages USING (page_id) JOIN course_chapters ON course_chapters.chapter_id = chapter_pages.chapter_id AND course_chapters.book_id = chapter_pages.book_id
  WHERE course_chapters.course_id = NEW.course_id AND pages.page_id = NEW.page_id AND pages.confirmed_at IS NOT NULL AND pages.excluded = 0 AND
    NEW.source_sha256 = files.sha256 AND NEW.source_byte_length = files.byte_length AND NEW.end_byte <= files.byte_length
)
BEGIN SELECT RAISE(ABORT, 'A source range must fit a current confirmed page in the course chapters'); END;

CREATE TRIGGER response_matches_source BEFORE INSERT ON responses
BEGIN
  SELECT RAISE(ABORT, 'Response source must belong to the same learner') WHERE EXISTS (
    SELECT 1 FROM source_sessions AS session JOIN study_attempts AS attempt ON attempt.attempt_id = NEW.attempt_id
    WHERE session.session_id = NEW.source_session_id AND session.learner_id <> attempt.learner_id
  );
  SELECT RAISE(ABORT, 'A submission event belongs to one study') WHERE EXISTS (
    SELECT 1 FROM responses WHERE source_session_id = NEW.source_session_id AND source_record_id = NEW.source_record_id AND attempt_id <> NEW.attempt_id
  ) OR NOT EXISTS (SELECT 1 FROM source_records WHERE session_id = NEW.source_session_id AND record_id = NEW.source_record_id AND attempt_id = NEW.attempt_id);
  SELECT RAISE(ABORT, 'Response requires a matching original submitted answer') WHERE NOT EXISTS (
    SELECT 1 FROM source_records AS record
    JOIN source_sessions AS session ON session.session_id = record.session_id
    JOIN course_questions AS question ON question.course_id = NEW.course_id AND question.question_id = NEW.question_id
    JOIN json_each(record.payload_json, '$.payload.answers') AS answer ON answer.key = question.external_question_id
    WHERE record.session_id = NEW.source_session_id AND record.record_id = NEW.source_record_id AND
      record.phase = 'submitted' AND record.scene_id = question.scene_id AND session.kind = 'quizAttempt' AND
      ((answer.type = 'text' AND json_quote(answer.value) = json(NEW.raw_answer_json)) OR
       (answer.type = 'array' AND json(answer.value) = json(NEW.raw_answer_json)))
  );
  SELECT RAISE(ABORT, 'Study must have started before accepting responses') WHERE NOT EXISTS (
    SELECT 1 FROM study_attempts WHERE attempt_id = NEW.attempt_id AND started_at IS NOT NULL
  );
END;

CREATE VIEW attempt_question_results AS
SELECT attempt.attempt_id, attempt.learner_id, attempt.term_id, question.course_id, question.question_id,
  response.response_id, assessment.revision AS assessment_revision,
  CASE WHEN response.response_id IS NULL THEN 'unanswered' WHEN assessment.state = 'accepted' THEN assessment.result ELSE 'pending' END AS result,
  CASE WHEN assessment.state = 'accepted' THEN assessment.earned_points ELSE NULL END AS earned_points,
  question.max_points,
  (SELECT count(*) FROM responses AS submitted WHERE submitted.attempt_id = attempt.attempt_id AND submitted.question_id = question.question_id) AS submission_count
FROM study_attempts AS attempt
JOIN course_questions AS question ON question.course_id = attempt.course_id
LEFT JOIN responses AS response ON response.attempt_id = attempt.attempt_id AND response.question_id = question.question_id AND response.submission_no = (
  SELECT max(latest.submission_no) FROM responses AS latest WHERE latest.attempt_id = attempt.attempt_id AND latest.question_id = question.question_id
)
LEFT JOIN assessments AS assessment ON assessment.response_id = response.response_id AND assessment.revision = (
  SELECT max(latest.revision) FROM assessments AS latest WHERE latest.response_id = response.response_id
)
WHERE attempt.started_at IS NOT NULL;

CREATE VIEW study_results AS
SELECT attempt_id, learner_id, term_id, course_id, count(*) AS question_count,
  sum(result = 'unanswered') AS unanswered_count, sum(result = 'pending') AS pending_count,
  sum(result = 'correct') AS correct_count, sum(result = 'incorrect') AS incorrect_count, sum(result = 'partial') AS partial_count,
  sum(submission_count) AS submission_count, sum(earned_points) AS earned_points, sum(max_points) AS max_points
FROM attempt_question_results GROUP BY attempt_id, learner_id, term_id, course_id;

CREATE TABLE record_revisions (
  path TEXT PRIMARY KEY,
  revision INTEGER NOT NULL CHECK (revision > 0)
) STRICT;

CREATE TABLE storage_metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;

CREATE TABLE mistake_diagnosis_jobs (
  singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
  payload TEXT NOT NULL CHECK (json_valid(payload) AND json_type(payload) = 'object'),
  updated_at INTEGER NOT NULL CHECK (updated_at >= 0)
) STRICT;

PRAGMA user_version = 2;
COMMIT;
