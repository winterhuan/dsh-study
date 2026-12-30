/** The sync clock and intake batches are independent of the retained learning records. */
export const mistakeTables = `CREATE TABLE mistake_current(
    key TEXT PRIMARY KEY, owner TEXT NOT NULL, revision INTEGER NOT NULL, operation_id TEXT NOT NULL,
    operation_hash TEXT NOT NULL, deleted INTEGER NOT NULL CHECK(deleted IN (0,1))
  ) STRICT;
  CREATE INDEX idx_mistake_current_revision ON mistake_current(revision);
  CREATE TABLE mistake_link_revisions(
    key TEXT NOT NULL REFERENCES mistake_current(key), current_revision INTEGER NOT NULL, previous INTEGER NOT NULL,
    PRIMARY KEY(key,previous)
  ) STRICT;
  CREATE TABLE mistake_batches(
    key TEXT PRIMARY KEY REFERENCES mistake_current(key), id TEXT UNIQUE NOT NULL, title TEXT NOT NULL,
    subject TEXT NOT NULL, date TEXT NOT NULL, closed INTEGER NOT NULL, school_paper INTEGER
  ) STRICT;
  CREATE TABLE mistake_photos(
    batch TEXT NOT NULL REFERENCES mistake_batches(id) ON DELETE CASCADE, pos INTEGER NOT NULL,
    id TEXT NOT NULL, sha256 TEXT NOT NULL, mediaType TEXT NOT NULL, width INTEGER NOT NULL, height INTEGER NOT NULL,
    state TEXT NOT NULL, error TEXT NOT NULL, requestId TEXT NOT NULL, sessionId TEXT, startedAt REAL, provider TEXT, model TEXT,
    PRIMARY KEY(batch,pos)
  ) STRICT;
  CREATE TABLE mistakes(
    id TEXT PRIMARY KEY, answer_id TEXT NOT NULL UNIQUE REFERENCES answers,
    key TEXT NOT NULL UNIQUE REFERENCES mistake_current(key), batch_id TEXT NOT NULL REFERENCES mistake_batches(id),
    error_reason TEXT NOT NULL DEFAULT '', note TEXT NOT NULL, confirmed INTEGER NOT NULL CHECK(confirmed IN (0,1)),
    confirmed_by TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('pending','active','corrected','consolidated','revoked')),
    created_at INTEGER NOT NULL
  ) STRICT;
  CREATE INDEX mistakes_by_batch ON mistakes(batch_id);
  CREATE TABLE mistake_tags(
    id TEXT REFERENCES mistakes ON DELETE CASCADE, pos INTEGER, tag TEXT NOT NULL, PRIMARY KEY(id,pos)
  ) STRICT;
  CREATE TABLE mistake_regions(
    id TEXT REFERENCES mistakes ON DELETE CASCADE, pos INTEGER, pageId TEXT NOT NULL,
    x REAL NOT NULL, y REAL NOT NULL, width REAL NOT NULL, height REAL NOT NULL, PRIMARY KEY(id,pos)
  ) STRICT;
  CREATE TABLE answer_photo_regions(
    answer_id TEXT REFERENCES answers ON DELETE CASCADE, pos INTEGER, photo TEXT NOT NULL, PRIMARY KEY(answer_id,pos)
  ) STRICT;
  CREATE TABLE question_citations(
    question_id TEXT REFERENCES questions ON DELETE CASCADE, pos INTEGER, bookId TEXT NOT NULL, pageId TEXT NOT NULL,
    lessonId TEXT, conceptId TEXT, indexSha256 TEXT, contentSha256 TEXT NOT NULL, label TEXT NOT NULL, PRIMARY KEY(question_id,pos)
  ) STRICT;
  CREATE TABLE question_parts(
    question_id TEXT REFERENCES questions ON DELETE CASCADE, pos INTEGER, prompt TEXT NOT NULL, reference TEXT NOT NULL,
    PRIMARY KEY(question_id,pos)
  ) STRICT;
  CREATE TABLE answer_parts(
    answer_id TEXT REFERENCES answers ON DELETE CASCADE, pos INTEGER, answer TEXT NOT NULL, judgment TEXT NOT NULL,
    first_status TEXT, first_response TEXT, corrected_response TEXT, marking TEXT, PRIMARY KEY(answer_id,pos)
  ) STRICT;
  CREATE TABLE question_amendments(
    question_id TEXT PRIMARY KEY REFERENCES questions ON DELETE CASCADE, stem TEXT, reference_answer TEXT,
    CHECK(stem IS NOT NULL OR reference_answer IS NOT NULL)
  ) STRICT;
  CREATE TABLE answer_amendments(
    answer_id TEXT PRIMARY KEY REFERENCES answers ON DELETE CASCADE, number TEXT, display_response TEXT,
    first_status TEXT, first_response TEXT, corrected_response TEXT, marking TEXT
  ) STRICT;
  CREATE TABLE answer_grade_history(
    answer_id TEXT REFERENCES answers ON DELETE CASCADE, revision INTEGER, judgment TEXT NOT NULL, score REAL,
    grading TEXT, feedback TEXT, changed_at INTEGER NOT NULL, PRIMARY KEY(answer_id,revision)
  ) STRICT;
  CREATE TRIGGER keep_previous_grade BEFORE UPDATE OF judgment,score,grading,feedback ON answers
  WHEN OLD.confirmed=1 AND (NEW.judgment IS NOT OLD.judgment OR NEW.score IS NOT OLD.score OR NEW.grading IS NOT OLD.grading OR NEW.feedback IS NOT OLD.feedback)
  BEGIN INSERT INTO answer_grade_history SELECT OLD.id, coalesce(max(revision),0)+1, OLD.judgment,OLD.score,OLD.grading,OLD.feedback,CAST(unixepoch('subsec')*1000 AS INTEGER)
    FROM answer_grade_history WHERE answer_id=OLD.id; END;`;
//# sourceMappingURL=tables.js.map