/** Canonical textbook and lesson constraints for both fresh stores and upgraded workspaces. */
export const textbookTable = `CREATE TABLE textbooks (
  book_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  subject_id TEXT NOT NULL REFERENCES subjects(id),
  grade INTEGER,
  semester TEXT,
  edition TEXT,
  expected_pages INTEGER CHECK (expected_pages > 0),
  directory_revision INTEGER NOT NULL DEFAULT 0 CHECK (directory_revision >= 0),
  directory_hash TEXT CHECK (directory_hash IS NULL OR (length(directory_hash) = 64 AND directory_hash NOT GLOB '*[^0-9a-f]*')),
  row_revision INTEGER NOT NULL DEFAULT 1 CHECK (row_revision > 0),
  archived_at INTEGER,
  created_at INTEGER NOT NULL CHECK (created_at >= 0),
  enabled INTEGER CHECK(enabled IN (0,1)),
  confirmed_at INTEGER,
  CHECK ((directory_revision = 0 AND directory_hash IS NULL) OR (directory_revision > 0 AND directory_hash IS NOT NULL))
) STRICT;`;
export const lessonTables = `CREATE TABLE IF NOT EXISTS units (
  unit_id INTEGER PRIMARY KEY, book_id TEXT NOT NULL REFERENCES textbooks(book_id), title TEXT NOT NULL,
  position INTEGER NOT NULL, UNIQUE(book_id,title), UNIQUE(book_id,unit_id)
) STRICT;

CREATE TABLE lessons (
  chapter_id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES textbooks,
  title TEXT NOT NULL,
  unit_id INTEGER NOT NULL,
  position INTEGER NOT NULL CHECK (position > 0),
  supplemental INTEGER NOT NULL DEFAULT 0 CHECK (supplemental IN (0, 1)),
  retired_at INTEGER,
  UNIQUE (book_id, chapter_id),
  FOREIGN KEY(book_id,unit_id) REFERENCES units(book_id,unit_id)
) STRICT;`;
//# sourceMappingURL=textbook-tables.js.map