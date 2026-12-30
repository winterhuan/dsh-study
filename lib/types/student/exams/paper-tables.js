/** The slot is the question ID on the wire. A bank question can occur in many versions. */
export const paperTables = `
CREATE TABLE IF NOT EXISTS paper_version_aliases(
  version_id TEXT PRIMARY KEY, paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE
) STRICT;
CREATE TABLE IF NOT EXISTS paper_questions(
  id INTEGER PRIMARY KEY, paper_id TEXT NOT NULL REFERENCES papers, page_id TEXT,
  slot TEXT NOT NULL, question_id TEXT NOT NULL REFERENCES questions, position INTEGER NOT NULL,
  number TEXT NOT NULL, points REAL, passage_id TEXT,
  explicit_bank INTEGER NOT NULL DEFAULT 0, question_revision INTEGER NOT NULL DEFAULT 1,
  UNIQUE(paper_id,slot), UNIQUE(paper_id,position)
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS paper_school_slots ON paper_questions(paper_id,slot) WHERE page_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS paper_bank_question ON paper_questions(question_id);
CREATE TABLE IF NOT EXISTS paper_ranges(
  paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE,
  start INTEGER NOT NULL, end INTEGER NOT NULL, PRIMARY KEY(paper_id,start)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_passages(
  paper_id TEXT NOT NULL REFERENCES papers ON DELETE CASCADE, position INTEGER NOT NULL,
  id TEXT NOT NULL, title TEXT NOT NULL, content TEXT NOT NULL, sourceLessonId TEXT,
  PRIMARY KEY(paper_id,id), UNIQUE(paper_id,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_options(
  item INTEGER NOT NULL REFERENCES paper_questions ON DELETE CASCADE, position INTEGER NOT NULL,
  value TEXT NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_accepted_answers(
  item INTEGER NOT NULL REFERENCES paper_questions ON DELETE CASCADE, part INTEGER NOT NULL,
  position INTEGER NOT NULL, value TEXT NOT NULL, PRIMARY KEY(item,part,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_subitems(
  item INTEGER NOT NULL REFERENCES paper_questions ON DELETE CASCADE, position INTEGER NOT NULL,
  id TEXT NOT NULL, prompt TEXT NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_rubric_steps(
  item INTEGER NOT NULL REFERENCES paper_questions ON DELETE CASCADE, position INTEGER NOT NULL,
  label TEXT NOT NULL, points REAL NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_concepts(
  item INTEGER NOT NULL REFERENCES paper_questions ON DELETE CASCADE, position INTEGER NOT NULL,
  bookId TEXT NOT NULL, indexSha256 TEXT NOT NULL, lessonId TEXT NOT NULL, conceptId TEXT NOT NULL,
  conceptTitle TEXT NOT NULL, pageId TEXT, contentSha256 TEXT, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_answer_rules(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, caseSensitive INTEGER NOT NULL,
  ignoreSpaces INTEGER NOT NULL, ignorePunctuation INTEGER NOT NULL, ignoreHyphen INTEGER NOT NULL,
  contractionInsensitive INTEGER NOT NULL, normalizeMathOperators INTEGER, normalizeTrailingZeros INTEGER,
  normalizeRemainder INTEGER, equivalentFractionDecimal INTEGER, normalizeUnitAlias INTEGER
) STRICT;
CREATE TABLE IF NOT EXISTS paper_audio(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, bookId TEXT NOT NULL,
  audioId TEXT NOT NULL, sha256 TEXT NOT NULL, title TEXT NOT NULL, segmentStart REAL, segmentEnd REAL
) STRICT;
CREATE TABLE IF NOT EXISTS paper_audio_prompts(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, kind TEXT NOT NULL,
  audioId TEXT, sha256 TEXT, startSeconds REAL, endSeconds REAL, text TEXT, showText INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS paper_chinese_sheets(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, style TEXT NOT NULL,
  pinyin TEXT, cue TEXT, gridCount INTEGER, wordbookEntryId TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS paper_english_sheets(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, style TEXT NOT NULL,
  mode TEXT NOT NULL, cue TEXT, lineCount INTEGER, wordbookEntryId TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS paper_assets(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, bookId TEXT NOT NULL,
  pageId TEXT NOT NULL, assetPath TEXT NOT NULL, caption TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS paper_workbook_refs(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, questionIndex INTEGER,
  workbookId TEXT NOT NULL, pageId TEXT NOT NULL, photoId TEXT, pageNumber INTEGER NOT NULL,
  printedPage TEXT, mode TEXT NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS paper_workbook_points(
  item INTEGER NOT NULL REFERENCES paper_workbook_refs ON DELETE CASCADE, position INTEGER NOT NULL,
  value TEXT NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_mistake_refs(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, mistakeId TEXT NOT NULL,
  revision INTEGER NOT NULL, mode TEXT NOT NULL CHECK(mode IN ('redo','variant'))
) STRICT;
CREATE TABLE IF NOT EXISTS paper_diagrams(
  item INTEGER PRIMARY KEY REFERENCES paper_questions ON DELETE CASCADE, kind TEXT NOT NULL,
  caption TEXT, hour INTEGER, minute INTEGER, showNumbers INTEGER, min REAL, max REAL, step REAL,
  rows INTEGER, cols INTEGER, unitLabel TEXT, shape TEXT, totalLabel TEXT, title TEXT, yLabel TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS paper_shape_labels(
  item INTEGER PRIMARY KEY REFERENCES paper_diagrams ON DELETE CASCADE,
  top TEXT, right TEXT, bottom TEXT, left TEXT, height TEXT
) STRICT;
CREATE TABLE IF NOT EXISTS paper_marks(
  item INTEGER NOT NULL REFERENCES paper_diagrams ON DELETE CASCADE, position INTEGER NOT NULL,
  value REAL NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_hops(
  item INTEGER NOT NULL REFERENCES paper_diagrams ON DELETE CASCADE, position INTEGER NOT NULL,
  "from" REAL NOT NULL, "to" REAL NOT NULL, label TEXT, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_cells(
  item INTEGER NOT NULL REFERENCES paper_diagrams ON DELETE CASCADE, position INTEGER NOT NULL,
  r INTEGER NOT NULL, c INTEGER NOT NULL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_bars(
  item INTEGER NOT NULL REFERENCES paper_diagrams ON DELETE CASCADE, position INTEGER NOT NULL,
  label TEXT NOT NULL, value REAL, PRIMARY KEY(item,position)
) STRICT;
CREATE TABLE IF NOT EXISTS paper_segments(
  item INTEGER NOT NULL, bar INTEGER NOT NULL, position INTEGER NOT NULL, value REAL NOT NULL,
  text TEXT NOT NULL, unknown INTEGER NOT NULL, PRIMARY KEY(item,bar,position),
  FOREIGN KEY(item,bar) REFERENCES paper_bars(item,position) ON DELETE CASCADE
) STRICT;`;
//# sourceMappingURL=paper-tables.js.map