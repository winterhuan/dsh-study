CREATE TEMP TABLE student_empty_guard (existing_objects INTEGER CONSTRAINT empty_database_required CHECK (existing_objects = 0));
INSERT INTO student_empty_guard SELECT count(*) FROM main.sqlite_schema WHERE name NOT LIKE 'sqlite_%';
INSERT INTO student_empty_guard SELECT user_version FROM pragma_user_version;
DROP TABLE student_empty_guard;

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

CREATE TABLE pages (
  page_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES textbooks,
  position INTEGER NOT NULL CHECK (position > 0),
  printed_page TEXT NOT NULL DEFAULT '',
  excluded INTEGER NOT NULL DEFAULT 0 CHECK (excluded IN (0, 1)),
  duplicate_of TEXT,
  markdown_file_id TEXT UNIQUE REFERENCES files,
  confirmed_at INTEGER CHECK (confirmed_at >= 0),
  row_revision INTEGER NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  status TEXT NOT NULL DEFAULT 'received' CHECK(status IN ('received','queued','parsing','review','confirmed','failed')),
  updated_at INTEGER NOT NULL DEFAULT 0,
  error TEXT,
  UNIQUE (book_id, page_id),
  FOREIGN KEY (book_id, duplicate_of) REFERENCES pages (book_id, page_id),
  CHECK (confirmed_at IS NULL OR markdown_file_id IS NOT NULL),
  CHECK (duplicate_of IS NULL OR duplicate_of <> page_id)
) STRICT;

CREATE INDEX pages_reading_order ON pages (book_id, position, page_id);

CREATE TABLE textbook_jobs (
  job_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES textbooks,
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

CREATE TABLE chapter_pages (
  book_id TEXT NOT NULL,
  chapter_id TEXT NOT NULL,
  page_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  PRIMARY KEY (chapter_id, page_id),
  UNIQUE (chapter_id, position),
  UNIQUE (page_id),
  FOREIGN KEY (book_id, chapter_id) REFERENCES lessons (book_id, chapter_id),
  FOREIGN KEY (book_id, page_id) REFERENCES pages (book_id, page_id)
) STRICT;

CREATE TRIGGER term_owner_immutable BEFORE UPDATE ON terms
WHEN NEW.term_id IS NOT OLD.term_id OR NEW.learner_id IS NOT OLD.learner_id
BEGIN SELECT RAISE(ABORT, 'A term retains its original learner'); END;

CREATE TRIGGER files_update_current_markdown BEFORE UPDATE ON files
WHEN NEW.file_id IS NOT OLD.file_id OR NEW.relative_path IS NOT OLD.relative_path OR NEW.media_type IS NOT OLD.media_type OR NEW.created_at IS NOT OLD.created_at OR
  NOT EXISTS (SELECT 1 FROM pages WHERE markdown_file_id = OLD.file_id)
BEGIN SELECT RAISE(ABORT, 'Only current page Markdown content metadata can change'); END;
CREATE TRIGGER files_retained BEFORE DELETE ON files
BEGIN SELECT RAISE(ABORT, 'Registered files are retained for history and recovery'); END;
CREATE TRIGGER page_revision BEFORE UPDATE ON pages
WHEN NEW.page_id IS NOT OLD.page_id OR NEW.book_id IS NOT OLD.book_id OR
  (OLD.markdown_file_id IS NOT NULL AND NEW.markdown_file_id IS NOT OLD.markdown_file_id) OR NEW.row_revision <> OLD.row_revision + 1
BEGIN SELECT RAISE(ABORT, 'Keep page identity and increment its row revision'); END;

CREATE TRIGGER markdown_file_insert BEFORE INSERT ON pages
WHEN NEW.markdown_file_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM files WHERE file_id = NEW.markdown_file_id AND media_type = 'text/markdown')
BEGIN SELECT RAISE(ABORT, 'Confirmed page requires a Markdown file'); END;
CREATE TRIGGER markdown_file_update BEFORE UPDATE OF markdown_file_id ON pages
WHEN NEW.markdown_file_id IS NOT NULL AND NOT EXISTS (SELECT 1 FROM files WHERE file_id = NEW.markdown_file_id AND media_type = 'text/markdown')
BEGIN SELECT RAISE(ABORT, 'Confirmed page requires a Markdown file'); END;
CREATE TABLE record_revisions (
  path TEXT PRIMARY KEY,
  revision INTEGER NOT NULL CHECK (revision > 0)
) STRICT;

CREATE TABLE storage_metadata (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
) STRICT;
