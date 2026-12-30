import { knowledgeIndexSchema } from "../knowledge/schema.js";
import { migrateTables, runImmediateTransaction } from "../shared-io.js";
import { readV3Directory } from "./legacy-directory.js";
const tables = `CREATE TABLE IF NOT EXISTS units (
  unit_id INTEGER PRIMARY KEY, book_id TEXT NOT NULL REFERENCES textbooks(book_id), title TEXT NOT NULL,
  position INTEGER NOT NULL, UNIQUE(book_id,title), UNIQUE(book_id,unit_id)
) STRICT;
CREATE TABLE textbook_reviews (
  book_id TEXT PRIMARY KEY REFERENCES textbooks(book_id), model TEXT NOT NULL, reviewed_at TEXT NOT NULL,
  minimum_score REAL NOT NULL, threshold REAL NOT NULL, uncontested_minimum_score REAL
) STRICT;
CREATE TABLE textbook_review_requests (
  book_id TEXT NOT NULL REFERENCES textbook_reviews, kind TEXT NOT NULL CHECK(kind IN ('request','adjudication')),
  ordinal INTEGER NOT NULL, digest TEXT NOT NULL, PRIMARY KEY(book_id,kind,ordinal)
) STRICT;
CREATE TABLE textbook_review_pages (
  book_id TEXT NOT NULL REFERENCES textbook_reviews, page_id TEXT NOT NULL, position INTEGER NOT NULL,
  content_path TEXT NOT NULL, content_hash TEXT NOT NULL, archived_photo_hash TEXT NOT NULL,
  PRIMARY KEY(book_id,page_id), UNIQUE(book_id,position),
  FOREIGN KEY(book_id,page_id) REFERENCES pages(book_id,page_id)
) STRICT;
CREATE UNIQUE INDEX chapter_source ON chapter_pages(book_id,chapter_id,page_id);
CREATE TABLE textbook_concepts (
  book_id TEXT NOT NULL REFERENCES textbooks(book_id), concept_id TEXT NOT NULL, ordinal INTEGER NOT NULL,
  name TEXT NOT NULL, definition TEXT NOT NULL, example TEXT NOT NULL, foundation TEXT NOT NULL, retired_at INTEGER,
  PRIMARY KEY(book_id,concept_id)
) STRICT;
CREATE TABLE textbook_concept_sources (
  book_id TEXT NOT NULL, concept_id TEXT NOT NULL, ordinal INTEGER NOT NULL, chapter_id TEXT NOT NULL, page_id TEXT NOT NULL,
  PRIMARY KEY(book_id,concept_id,ordinal),
  FOREIGN KEY(book_id,concept_id) REFERENCES textbook_concepts,
  FOREIGN KEY(book_id,chapter_id,page_id) REFERENCES chapter_pages(book_id,chapter_id,page_id)
) STRICT;
CREATE TABLE textbook_concept_relations (
  book_id TEXT NOT NULL, concept_id TEXT NOT NULL, ordinal INTEGER NOT NULL, related_id TEXT NOT NULL CHECK(related_id<>concept_id),
  PRIMARY KEY(book_id,concept_id,ordinal), UNIQUE(book_id,concept_id,related_id),
  FOREIGN KEY(book_id,concept_id) REFERENCES textbook_concepts,
  FOREIGN KEY(book_id,related_id) REFERENCES textbook_concepts
) STRICT;`;
/** Collapse legacy snapshots to the reviewed content of each book in the upgrade transaction. */
export function ensureDirectories(db) {
    const exists = (table) => db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table);
    if (exists('textbook_reviews'))
        return;
    migrateTables(db, () => {
        if (exists('textbook_reviews'))
            return;
        const indexes = [];
        if (exists('textbook_directory_versions')) {
            for (const b of db.prepare('SELECT book_id,directory_hash FROM textbooks WHERE directory_hash IS NOT NULL').all()) {
                const index = readV3Directory(db, String(b.book_id), String(b.directory_hash));
                if (!index)
                    throw new Error('Missing published textbook content');
                indexes.push(index);
            }
            db.exec(`CREATE TEMP TABLE previous_points AS SELECT DISTINCT owner,book_id,concept_id,knowledge_point_id
        FROM textbook_knowledge_point_sources JOIN textbooks USING(book_id) WHERE index_hash=directory_hash;
        DROP TABLE textbook_knowledge_point_sources; DROP TABLE textbook_concept_relations;
        DROP TABLE textbook_concept_source_order; DROP TABLE textbook_concept_sources; DROP TABLE textbook_concept_versions;
        DROP TABLE textbook_directory_pages; DROP TABLE textbook_lessons; DROP TABLE textbook_directory_requests;
        DROP TABLE textbook_directory_versions;`);
        }
        if (db.prepare("SELECT 1 FROM pragma_table_info('textbooks') WHERE name='index_json'").get()) {
            for (const b of db.prepare('SELECT book_id,directory_hash,index_json FROM textbooks WHERE index_json IS NOT NULL').all()) {
                const index = knowledgeIndexSchema.parse(JSON.parse(String(b.index_json)));
                if (b.book_id !== index.bookId || b.directory_hash !== index.review.candidateSha256)
                    throw new Error('Directory key does not match its content.');
                indexes.push(index);
            }
            db.exec('ALTER TABLE textbooks DROP COLUMN index_json');
        }
        db.exec(tables);
        if (db.prepare("SELECT 1 FROM pragma_table_info('lessons') WHERE name='unit_title'").get())
            db.exec(`ALTER TABLE lessons ADD COLUMN unit_id INTEGER REFERENCES units;
      INSERT INTO units(book_id,title,position) SELECT book_id,unit_title,min(position) FROM lessons GROUP BY book_id,unit_title;
      UPDATE lessons SET unit_id=(SELECT unit_id FROM units u WHERE u.book_id=lessons.book_id AND u.title=lessons.unit_title);
      ALTER TABLE lessons DROP COLUMN unit_title;`);
        for (const index of indexes)
            writeDirectory(db, index);
    });
}
/** An unambiguous set of surviving lesson IDs identifies its unit even when two titles swap. */
function alignUnits(db, index) {
    const prior = db.prepare(`SELECT u.unit_id,u.title,l.chapter_id FROM units u LEFT JOIN lessons l
    ON l.unit_id=u.unit_id AND l.retired_at IS NULL WHERE u.book_id=?`).all(index.bookId);
    const names = new Map(prior.map(r => [String(r.title), Number(r.unit_id)]));
    const previous = new Map(prior.map(r => [String(r.chapter_id), Number(r.unit_id)]));
    const origins = new Map(), destinations = new Map();
    for (const lesson of index.lessons) {
        const unit = previous.get(index.bookId + ':' + lesson.id);
        if (unit === undefined)
            continue;
        const from = origins.get(lesson.unit) ?? new Set();
        origins.set(lesson.unit, from.add(unit));
        const to = destinations.get(unit) ?? new Set();
        destinations.set(unit, to.add(lesson.unit));
    }
    const moves = new Map();
    for (const [id, titles] of destinations) {
        const [title] = titles;
        if (title && titles.size === 1 && origins.get(title)?.size === 1 && names.get(title) !== id)
            moves.set(id, title);
    }
    // Keep existing identities when a split or merge makes the new owner of a title ambiguous.
    for (let changed = true; changed;) {
        changed = false;
        for (const [id, title] of moves) {
            const occupied = names.get(title);
            if (occupied !== undefined && !moves.has(occupied)) {
                moves.delete(id);
                changed = true;
            }
        }
    }
    for (const id of moves.keys())
        db.prepare("UPDATE units SET title=char(1)||unit_id WHERE unit_id=?").run(id);
    for (const [id, title] of moves)
        db.prepare('UPDATE units SET title=? WHERE unit_id=?').run(title, id);
}
/** Keep chapter and concept identities while replacing current review data and ordered edges. */
export function writeDirectory(db, index) {
    if (!db.isTransaction)
        return runImmediateTransaction(db, () => writeDirectory(db, index));
    const { bookId, review } = index;
    for (const table of ['textbook_concept_sources', 'textbook_concept_relations', 'chapter_pages', 'textbook_review_requests', 'textbook_review_pages']) {
        db.prepare(`DELETE FROM ${table} WHERE book_id=?`).run(bookId);
    }
    db.prepare(`INSERT INTO textbook_reviews VALUES(?,?,?,?,?,?) ON CONFLICT(book_id) DO UPDATE SET
    model=excluded.model,reviewed_at=excluded.reviewed_at,minimum_score=excluded.minimum_score,
    threshold=excluded.threshold,uncontested_minimum_score=excluded.uncontested_minimum_score`)
        .run(bookId, review.model, review.at, review.minimumScore, review.threshold, review.uncontestedMinimumScore ?? null);
    const request = db.prepare('INSERT INTO textbook_review_requests VALUES(?,?,?,?)');
    review.requests.forEach((digest, i) => request.run(bookId, 'request', i, digest));
    review.adjudications?.forEach((digest, i) => request.run(bookId, 'adjudication', i, digest));
    const page = db.prepare('INSERT INTO textbook_review_pages VALUES(?,?,?,?,?,?)');
    for (const p of index.pages)
        page.run(bookId, p.id, p.position, p.contentPath, p.contentSha256, p.sha256);
    alignUnits(db, index);
    const units = new Map();
    const unit = db.prepare(`INSERT INTO units(book_id,title,position) VALUES(?,?,?)
    ON CONFLICT(book_id,title) DO UPDATE SET position=excluded.position RETURNING unit_id`);
    const lesson = db.prepare(`INSERT INTO lessons(chapter_id,book_id,title,unit_id,position,supplemental) VALUES(?,?,?,?,?,?)
    ON CONFLICT(chapter_id) DO UPDATE SET title=excluded.title,unit_id=excluded.unit_id,position=excluded.position,
    supplemental=excluded.supplemental,retired_at=NULL`);
    const assignment = db.prepare('INSERT INTO chapter_pages VALUES(?,?,?,?)');
    const now = Date.now();
    db.prepare('UPDATE lessons SET retired_at=? WHERE book_id=? AND retired_at IS NULL').run(now, bookId);
    index.lessons.forEach((l, i) => {
        if (!units.has(l.unit))
            units.set(l.unit, Number(unit.get(bookId, l.unit, units.size + 1).unit_id));
        const id = bookId + ':' + l.id;
        lesson.run(id, bookId, l.title, units.get(l.unit), i + 1, Number(l.supplemental));
        l.pageIds.forEach((p, j) => assignment.run(bookId, id, p, j + 1));
    });
    const linked = db.prepare("SELECT 1 FROM sqlite_schema WHERE name='workbook_sections'").get();
    if (linked) {
        db.prepare(`UPDATE workbook_sections SET title=(SELECT title||' · 综合练习' FROM units WHERE unit_id=workbook_sections.unit_id)
      WHERE scope='unit' AND unit_id IN (SELECT unit_id FROM units WHERE book_id=?)`).run(bookId);
    }
    db.prepare(`DELETE FROM units WHERE book_id=? AND NOT EXISTS (SELECT 1 FROM lessons WHERE lessons.unit_id=units.unit_id)
    ${linked ? 'AND NOT EXISTS (SELECT 1 FROM workbook_sections WHERE unit_id=units.unit_id)' : ''}`).run(bookId);
    db.prepare('UPDATE textbook_concepts SET retired_at=? WHERE book_id=? AND retired_at IS NULL').run(now, bookId);
    const concept = db.prepare(`INSERT INTO textbook_concepts VALUES(?,?,?,?,?,?,?,NULL) ON CONFLICT(book_id,concept_id)
    DO UPDATE SET ordinal=excluded.ordinal,name=excluded.name,definition=excluded.definition,example=excluded.example,foundation=excluded.foundation,retired_at=NULL`);
    index.concepts.forEach((c, i) => concept.run(bookId, c.id, i, c.name, c.definition, c.example, c.foundation));
    const source = db.prepare('INSERT INTO textbook_concept_sources VALUES(?,?,?,?,?)');
    const relation = db.prepare('INSERT INTO textbook_concept_relations VALUES(?,?,?,?)');
    for (const c of index.concepts) {
        c.sources.forEach((s, i) => source.run(bookId, c.id, i, bookId + ':' + s.lessonId, s.pageId));
        c.related.forEach((id, i) => relation.run(bookId, c.id, i, id));
    }
}
/** Reassemble the original review order so that the sealed candidate digest remains verifiable. */
export function readDirectory(db, bookId) {
    const key = [bookId];
    const row = db.prepare('SELECT * FROM textbook_reviews JOIN textbooks USING(book_id) WHERE book_id=?').get(...key);
    if (!row)
        return;
    const requests = db.prepare('SELECT kind,digest FROM textbook_review_requests WHERE book_id=? ORDER BY ordinal').all(...key);
    const lessons = new Map();
    for (const l of db.prepare('SELECT c.*,u.title AS unit FROM lessons c JOIN units u USING(book_id,unit_id) WHERE book_id=? AND retired_at IS NULL ORDER BY c.position').all(...key)) {
        const id = String(l.chapter_id).slice(bookId.length + 1);
        lessons.set(id, { id, unit: String(l.unit), title: String(l.title), supplemental: !!l.supplemental, pageIds: [] });
    }
    const pages = db.prepare('SELECT p.*,c.chapter_id FROM textbook_review_pages p JOIN chapter_pages c USING(book_id,page_id) WHERE book_id=? ORDER BY p.position').all(...key).map(p => {
        lessons.get(String(p.chapter_id).slice(bookId.length + 1)).pageIds.push(String(p.page_id));
        return { id: p.page_id, sha256: p.archived_photo_hash, contentSha256: p.content_hash, contentPath: p.content_path, position: p.position };
    });
    const concepts = new Map();
    for (const c of db.prepare('SELECT * FROM textbook_concepts WHERE book_id=? AND retired_at IS NULL ORDER BY ordinal').all(...key)) {
        const id = String(c.concept_id);
        concepts.set(id, { id, name: String(c.name), definition: String(c.definition), example: String(c.example), foundation: String(c.foundation), sources: [], related: [] });
    }
    for (const s of db.prepare('SELECT * FROM textbook_concept_sources WHERE book_id=? ORDER BY concept_id,ordinal').all(...key)) {
        concepts.get(String(s.concept_id)).sources.push({ lessonId: String(s.chapter_id).slice(bookId.length + 1), pageId: String(s.page_id) });
    }
    for (const r of db.prepare('SELECT * FROM textbook_concept_relations WHERE book_id=? ORDER BY concept_id,ordinal').all(...key)) {
        concepts.get(String(r.concept_id)).related.push(String(r.related_id));
    }
    return knowledgeIndexSchema.parse({ format: 1, bookId, pages, lessons: [...lessons.values()], concepts: [...concepts.values()], review: {
            model: row.model, candidateSha256: row.directory_hash, at: row.reviewed_at, minimumScore: row.minimum_score, threshold: row.threshold,
            requests: requests.filter(r => r.kind === 'request').map(r => r.digest),
            ...(row.uncontested_minimum_score !== null ? { uncontestedMinimumScore: row.uncontested_minimum_score, adjudications: requests.filter(r => r.kind === 'adjudication').map(r => r.digest) } : {}),
        } });
}
/** Keep only the latest unresolved review draft and the review evidence. */
export function clearPublishedCandidates(db, bookId) {
    const rows = db.prepare(`DELETE FROM textbook_job_artifacts WHERE purpose='knowledge-candidate' AND job_id IN (
    SELECT j.job_id FROM textbook_jobs j WHERE j.kind='index' AND (? IS NULL OR j.book_id=?)
      AND (j.state='ready' OR EXISTS (
        SELECT 1 FROM textbook_jobs newer WHERE newer.book_id=j.book_id AND newer.kind='index'
          AND (newer.created_at,newer.rowid)>(j.created_at,j.rowid)
      ))) RETURNING path`).all(bookId ?? null, bookId ?? null);
    const remove = db.prepare('DELETE FROM record_revisions WHERE path=? AND NOT EXISTS (SELECT 1 FROM textbook_job_artifacts WHERE path=?)');
    for (const row of rows)
        remove.run(row.path, row.path);
}
//# sourceMappingURL=directory.js.map