import type { DatabaseSync } from 'node:sqlite'

/** Available before the shared activity schema is used, including in a fresh workspace. */
export function ensureSections(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS workbook_sections(
    id TEXT PRIMARY KEY, workbook_id TEXT NOT NULL REFERENCES workbooks(id),
    title TEXT NOT NULL, position INTEGER NOT NULL CHECK(position>=0),
    scope TEXT NOT NULL CHECK(scope IN ('lessons','unit','whole','pending')),
    unit_id INTEGER REFERENCES units(unit_id),
    CHECK((scope='unit' AND unit_id IS NOT NULL) OR scope='lessons' OR (scope IN ('whole','pending') AND unit_id IS NULL)),
    UNIQUE(workbook_id,position)
  ) STRICT;`)
}

/** A question has one transcription slot and may refer to other scans for context. */
export function ensureQuestionMaterials(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS workbook_question_materials(
    question_id TEXT NOT NULL REFERENCES workbook_scan_slots(question_id) ON DELETE CASCADE,
    page_id TEXT NOT NULL REFERENCES workbook_scans(id), position INTEGER NOT NULL CHECK(position>=0),
    PRIMARY KEY(question_id,page_id), UNIQUE(question_id,position)
  ) STRICT;
  CREATE INDEX IF NOT EXISTS workbook_material_usage ON workbook_question_materials(page_id);`)
  for (const event of ['INSERT','UPDATE']) db.exec(`
    CREATE TRIGGER IF NOT EXISTS workbook_material_${event} BEFORE ${event} ON workbook_question_materials
    WHEN NOT EXISTS(SELECT 1 FROM workbook_question_sources x JOIN workbook_scans p ON p.workbook=x.workbook_id
      JOIN questions q ON q.id=x.question_id AND q.owner=p.owner
      WHERE x.question_id=NEW.question_id AND p.id=NEW.page_id AND p.id<>x.page_id)
    BEGIN SELECT RAISE(ABORT,'补充资料必须来自同一本练习册的其他页'); END;`)
}

/** A scan is an intake receipt. It has no foreign key to a section or activity. */
export function createWorkbookTables(db: DatabaseSync) {
  ensureSections(db)
  db.exec(`
  CREATE TABLE workbooks(
    id TEXT PRIMARY KEY, owner TEXT NOT NULL, textbook_id TEXT NOT NULL REFERENCES textbooks(book_id),
    title TEXT NOT NULL, archived INTEGER NOT NULL CHECK(archived IN (0,1)), UNIQUE(id,owner)
  ) STRICT;
  CREATE INDEX workbooks_owner ON workbooks(owner);
  CREATE TABLE workbook_section_lessons(
    section_id TEXT NOT NULL REFERENCES workbook_sections ON DELETE CASCADE,
    lesson_id TEXT NOT NULL REFERENCES lessons(chapter_id), position INTEGER NOT NULL CHECK(position>=0),
    PRIMARY KEY(section_id,lesson_id), UNIQUE(section_id,position)
  ) STRICT;
  CREATE INDEX workbook_lesson_sections ON workbook_section_lessons(lesson_id);
  CREATE TABLE workbook_questions(
    section_id TEXT NOT NULL REFERENCES workbook_sections, question_id TEXT NOT NULL REFERENCES questions,
    number TEXT NOT NULL, position INTEGER NOT NULL CHECK(position>=0),
    manual INTEGER NOT NULL CHECK(manual IN (0,1)), skill_hint TEXT,
    round INTEGER NOT NULL CHECK(round>=0), phase TEXT NOT NULL CHECK(phase IN ('edit','ready','draft','review','complete')),
    PRIMARY KEY(section_id,question_id), UNIQUE(section_id,position)
  ) STRICT;
  CREATE INDEX workbook_question_sections ON workbook_questions(question_id);
  CREATE TABLE workbook_scans(
    id TEXT PRIMARY KEY, workbook TEXT NOT NULL, owner TEXT NOT NULL,
    num INTEGER NOT NULL CHECK(num>0), rev INTEGER NOT NULL CHECK(rev>0),
    title TEXT NOT NULL, state TEXT NOT NULL CHECK(state IN ('photo','edit','ready','draft','review','complete')),
    index_hash TEXT NOT NULL, date TEXT NOT NULL, submitted REAL,
    archived INTEGER NOT NULL CHECK(archived IN (0,1)),
    UNIQUE(workbook,num), UNIQUE(id,owner), FOREIGN KEY(workbook,owner) REFERENCES workbooks(id,owner)
  ) STRICT;
  CREATE INDEX workbook_scans_owner ON workbook_scans(owner,num);
  CREATE TABLE workbook_scan_placements(
    page_id TEXT PRIMARY KEY REFERENCES workbook_scans ON DELETE CASCADE,
    section_id TEXT NOT NULL REFERENCES workbook_sections
  ) STRICT;
  CREATE INDEX workbook_scan_sections ON workbook_scan_placements(section_id);
  CREATE TABLE workbook_photos(
    page_id TEXT NOT NULL REFERENCES workbook_scans ON DELETE CASCADE,
    pos INTEGER NOT NULL, id TEXT NOT NULL, sha256 TEXT NOT NULL, media_type TEXT NOT NULL,
    width INTEGER NOT NULL, height INTEGER NOT NULL, state TEXT NOT NULL, error TEXT NOT NULL,
    request_id TEXT NOT NULL, session_id TEXT, started_at REAL, provider TEXT, model TEXT,
    is_source INTEGER NOT NULL, is_key INTEGER NOT NULL,
    PRIMARY KEY(page_id,pos), UNIQUE(page_id,id)
  ) STRICT;
  CREATE UNIQUE INDEX workbook_photo_source ON workbook_photos(page_id) WHERE is_source=1;
  CREATE UNIQUE INDEX workbook_photo_key ON workbook_photos(page_id) WHERE is_key=1;
  CREATE TABLE workbook_scan_lessons(
    page_id TEXT NOT NULL REFERENCES workbook_scans ON DELETE CASCADE,
    pos INTEGER NOT NULL, lesson_id TEXT NOT NULL, PRIMARY KEY(page_id,pos), UNIQUE(page_id,lesson_id)
  ) STRICT;
  CREATE TABLE workbook_scan_slots(
    page_id TEXT NOT NULL REFERENCES workbook_scans, question_index INTEGER NOT NULL CHECK(question_index BETWEEN 0 AND 99),
    question_id TEXT NOT NULL UNIQUE REFERENCES questions, PRIMARY KEY(page_id,question_index)
  ) STRICT;
  CREATE TABLE workbook_response_details(
    answer_id TEXT PRIMARY KEY REFERENCES answers ON DELETE CASCADE,
    round INTEGER NOT NULL CHECK(round>=0), source_id TEXT NOT NULL, sequence INTEGER,
    teacher TEXT NOT NULL CHECK(teacher IN ('none','correct','wrong','unclear')),
    original_prompt TEXT, original_reference TEXT, original_hint TEXT,
    active INTEGER NOT NULL CHECK(active IN (0,1))
  ) STRICT;
  CREATE TABLE workbook_response_links(
    answer_id TEXT NOT NULL REFERENCES workbook_response_details ON DELETE CASCADE, pos INTEGER NOT NULL,
    book_id TEXT NOT NULL, textbook_page_id TEXT NOT NULL, lesson_id TEXT, concept_id TEXT,
    index_sha256 TEXT, content_sha256 TEXT NOT NULL, label TEXT NOT NULL,
    PRIMARY KEY(answer_id,pos)
  ) STRICT;
  CREATE VIEW workbook_question_sources AS
    SELECT s.workbook workbook_id,x.page_id,x.question_index,x.question_id
    FROM workbook_scan_slots x JOIN workbook_scans s ON s.id=x.page_id;
  CREATE VIEW workbook_answer_sources AS
    SELECT x.workbook_id,x.page_id,x.question_index,d.round,d.source_id,d.answer_id
    FROM workbook_question_sources x JOIN answers a USING(question_id)
    JOIN workbook_response_details d ON d.answer_id=a.id AND d.active=1
    JOIN attempts t ON t.id=a.attempt_id AND t.source='workbook';
  `)
  for (const event of ['INSERT','UPDATE']) db.exec(`
    CREATE TRIGGER workbook_lesson_${event} BEFORE ${event} ON workbook_section_lessons
    WHEN NOT EXISTS(SELECT 1 FROM workbook_sections s JOIN workbooks w ON w.id=s.workbook_id
      JOIN lessons l ON l.book_id=w.textbook_id WHERE s.id=NEW.section_id AND s.scope='lessons'
      AND l.chapter_id=NEW.lesson_id AND (s.unit_id IS NULL OR s.unit_id=l.unit_id))
    BEGIN SELECT RAISE(ABORT,'课文不属于该教材或单元'); END;
    CREATE TRIGGER workbook_unit_${event} BEFORE ${event} ON workbook_sections
    WHEN NEW.unit_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM workbooks w JOIN units u ON u.book_id=w.textbook_id
      WHERE w.id=NEW.workbook_id AND u.unit_id=NEW.unit_id)
    BEGIN SELECT RAISE(ABORT,'单元不属于该教材'); END;
    CREATE TRIGGER workbook_question_${event} BEFORE ${event} ON workbook_questions
    WHEN NOT EXISTS(SELECT 1 FROM workbook_sections s JOIN workbooks w ON w.id=s.workbook_id
      JOIN textbooks b ON b.book_id=w.textbook_id JOIN questions q ON q.owner=w.owner AND q.subject_id=b.subject_id
      WHERE s.id=NEW.section_id AND q.id=NEW.question_id)
    BEGIN SELECT RAISE(ABORT,'题目不属于该练习册的档案或学科'); END;
  `)
  ensureQuestionMaterials(db)
}
