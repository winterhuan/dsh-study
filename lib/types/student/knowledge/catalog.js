import { subjects } from "../records/learning-schema.js";
import { ensureKnowledgeGraph, importKnowledgeRelations } from "./graph.js";
import { randomUUID } from 'node:crypto';
import { migrateTables, runImmediateTransaction } from "../shared-io.js";
import { knowledgePointSchema } from "./point.js";
import { conceptName } from "./concepts.js";
const keyOf = (value) => value.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
/** One learner-scoped identity shared by textbook concepts and workbook questions. */
export class KnowledgePointCatalog {
    db;
    constructor(db) {
        this.db = db;
        db.exec(subjects);
        const previous = db.prepare("SELECT 1 FROM pragma_table_info('knowledge_points') WHERE name='subject'").get();
        if (previous)
            db.exec('CREATE TEMP TABLE previous_nodes AS SELECT * FROM knowledge_points; DROP TABLE knowledge_points');
        db.exec(`CREATE TABLE IF NOT EXISTS knowledge_points (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      subject_id TEXT NOT NULL REFERENCES subjects(id),
      definition TEXT NOT NULL DEFAULT '', example TEXT NOT NULL DEFAULT '', explanation TEXT NOT NULL DEFAULT '',
      edited INTEGER NOT NULL DEFAULT 0 CHECK(edited IN (0,1)),
      name TEXT NOT NULL,
      name_key TEXT NOT NULL,
      created_at INTEGER NOT NULL CHECK(created_at >= 0),
      UNIQUE(owner, subject_id, name_key),
      UNIQUE(owner, id)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS knowledge_aliases (
      owner TEXT NOT NULL, subject_id TEXT NOT NULL REFERENCES subjects, name_key TEXT NOT NULL, knowledge_point_id TEXT NOT NULL,
      PRIMARY KEY(owner,subject_id,name_key), FOREIGN KEY(owner,knowledge_point_id) REFERENCES knowledge_points(owner,id) ON DELETE CASCADE
    ) STRICT;
    CREATE TABLE IF NOT EXISTS lesson_knowledge_points (
      lesson_id TEXT NOT NULL REFERENCES lessons(chapter_id), knowledge_point_id TEXT NOT NULL REFERENCES knowledge_points ON DELETE CASCADE,
      PRIMARY KEY(lesson_id,knowledge_point_id)
    ) STRICT;
    CREATE INDEX IF NOT EXISTS point_lessons ON lesson_knowledge_points(knowledge_point_id);
    CREATE TABLE IF NOT EXISTS textbook_knowledge_points (
      owner TEXT NOT NULL, book_id TEXT NOT NULL, concept_id TEXT NOT NULL, knowledge_point_id TEXT NOT NULL,
      PRIMARY KEY(owner,book_id,concept_id),
      FOREIGN KEY(book_id,concept_id) REFERENCES textbook_concepts,
      FOREIGN KEY(owner,knowledge_point_id) REFERENCES knowledge_points(owner,id)
    ) STRICT;`);
        ensureKnowledgeGraph(db);
        if (previous)
            db.exec('INSERT INTO knowledge_points(id,owner,subject_id,name,name_key,created_at) SELECT id,owner,subject,name,name_key,created_at FROM previous_nodes; DROP TABLE temp.previous_nodes');
        if (db.prepare("SELECT 1 FROM sqlite_temp_schema WHERE name='previous_points'").get()) {
            db.exec('INSERT INTO textbook_knowledge_points SELECT * FROM previous_points; DROP TABLE temp.previous_points');
        }
        const legacy = db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name='workbook_skills'").get();
        if (legacy)
            migrateTables(db, () => db.exec(`INSERT INTO knowledge_points(id,owner,subject_id,name,name_key,created_at)
      SELECT id,owner,subject,name,name_key,created_at FROM workbook_skills; DROP TABLE workbook_skills`));
    }
    find(owner, subject, value) {
        const name = knowledgePointSchema.shape.name.parse(conceptName(subject, value));
        const row = this.db.prepare('SELECT id, subject_id AS subject, name FROM knowledge_points WHERE owner=? AND subject_id=? AND name_key=?').get(owner, subject, keyOf(name));
        if (row)
            return knowledgePointSchema.parse(row);
        const alias = this.db.prepare('SELECT knowledge_point_id FROM knowledge_aliases WHERE owner=? AND subject_id=? AND name_key=?').get(owner, subject, keyOf(name));
        return alias ? this.get(owner, String(alias.knowledge_point_id)) : undefined;
    }
    get(owner, id) {
        const row = this.db.prepare('SELECT id, subject_id AS subject, name FROM knowledge_points WHERE owner=? AND id=?').get(owner, id);
        return row ? knowledgePointSchema.parse({ id: row.id, subject: row.subject, name: row.name }) : undefined;
    }
    getOrCreate(owner, subject, value) {
        const name = knowledgePointSchema.shape.name.parse(conceptName(subject, value));
        const known = this.find(owner, subject, name);
        if (known)
            return known;
        this.db.prepare(`INSERT INTO knowledge_points(id, owner, subject_id, name, name_key, created_at) VALUES(?,?,?,?,?,?)
      ON CONFLICT(owner, subject_id, name_key) DO NOTHING`).run(randomUUID(), owner, subject, name, keyOf(name), Date.now());
        const point = this.find(owner, subject, name);
        if (!point)
            throw new Error('Could not resolve the saved knowledge point.');
        return point;
    }
    /** Link each textbook description to the same point across edits, including a rename. */
    registerTextbookIndex(owner, subject, index) {
        if (!this.db.isTransaction)
            return runImmediateTransaction(this.db, () => this.registerTextbookIndex(owner, subject, index));
        const insert = this.db.prepare('INSERT INTO textbook_knowledge_points VALUES(?,?,?,?)');
        const stored = this.db.prepare('SELECT 1 FROM textbook_concepts WHERE book_id=? AND concept_id=? AND retired_at IS NULL');
        for (const concept of index.concepts) {
            if (!stored.get(index.bookId, concept.id))
                continue;
            const id = this.textbookPoint(owner, index.bookId, concept.id);
            if (!id) {
                insert.run(owner, index.bookId, concept.id, this.getOrCreate(owner, subject, concept.name).id);
                continue;
            }
            const point = this.get(owner, id);
            if (!point || point.subject !== subject)
                throw new Error('知识点与教材学科不一致');
            const name = conceptName(subject, concept.name);
            if (point.name === name || this.db.prepare('SELECT 1 FROM knowledge_points WHERE id=? AND edited=1').get(id))
                continue;
            const other = this.find(owner, subject, name);
            if (other && other.id !== id)
                throw new Error('知识点名称与已有知识点冲突，请先核对');
            const shared = this.db.prepare(`SELECT 1 FROM textbook_knowledge_points m JOIN textbook_concepts c USING(book_id,concept_id)
        WHERE m.knowledge_point_id=? AND c.retired_at IS NULL AND c.name<>?`).get(id, concept.name);
            if (!shared)
                this.db.prepare('UPDATE knowledge_points SET name=?, name_key=? WHERE owner=? AND id=?').run(name, keyOf(name), owner, id);
        }
        this.refreshSources(owner, index.bookId);
    }
    /** Keep the reviewed source text separate from the learner's edits to a shared point. */
    refreshSources(owner, bookId) {
        this.db.prepare(`DELETE FROM lesson_knowledge_points WHERE lesson_id IN (SELECT chapter_id FROM lessons WHERE book_id=?)
      AND knowledge_point_id IN (SELECT id FROM knowledge_points WHERE owner=?)`).run(bookId, owner);
        this.db.prepare(`INSERT INTO lesson_knowledge_points SELECT DISTINCT s.chapter_id,m.knowledge_point_id FROM textbook_concept_sources s
      JOIN textbook_knowledge_points m USING(book_id,concept_id) WHERE m.owner=? AND s.book_id=?`).run(owner, bookId);
        this.db.prepare(`UPDATE knowledge_points AS k SET (definition,example,explanation)=(
      SELECT c.definition,c.example,c.foundation FROM textbook_knowledge_points m JOIN textbook_concepts c USING(book_id,concept_id)
      WHERE m.knowledge_point_id=k.id AND c.retired_at IS NULL ORDER BY c.book_id,c.ordinal LIMIT 1)
      WHERE k.owner=? AND k.edited=0 AND k.id IN (SELECT m.knowledge_point_id FROM textbook_knowledge_points m
        JOIN textbook_concepts c USING(book_id,concept_id) WHERE c.book_id=? AND c.retired_at IS NULL)`).run(owner, bookId);
        importKnowledgeRelations(this.db, owner, bookId);
    }
    /** Only the currently reviewed textbook contributes source links to the profile. */
    sources(owner, books) {
        const current = new Map(books.flatMap(b => b.index && b.indexState === 'current' && b.book.enabled !== false
            ? [[b.book.id, b.index.review.candidateSha256]] : []));
        const result = new Map();
        const rows = this.db.prepare(`SELECT DISTINCT s.book_id,b.directory_hash,s.chapter_id,s.concept_id,k.id,k.name,k.subject_id AS subject
      FROM textbook_concept_sources s JOIN textbooks b USING(book_id) JOIN textbook_knowledge_points m USING(book_id,concept_id)
      JOIN knowledge_points k ON k.id=m.knowledge_point_id AND k.owner=m.owner WHERE m.owner=?`).all(owner);
        for (const row of rows) {
            if (current.get(String(row.book_id)) !== row.directory_hash)
                continue;
            const lesson = String(row.chapter_id).slice(String(row.book_id).length + 1);
            result.set(JSON.stringify([row.book_id, row.directory_hash, lesson, row.concept_id]), knowledgePointSchema.parse({ id: row.id, name: row.name, subject: row.subject }));
        }
        return result;
    }
    prerequisites(owner, book) {
        const entries = this.db.prepare(`SELECT DISTINCT a.concept_id,b.book_id,b.concept_id AS other
      FROM textbook_knowledge_points a JOIN knowledge_point_relations r ON r.knowledge_point_id=a.knowledge_point_id
      JOIN textbook_knowledge_points b ON b.knowledge_point_id=r.related_point_id AND b.owner=a.owner
      JOIN textbook_concepts c ON c.book_id=b.book_id AND c.concept_id=b.concept_id AND c.retired_at IS NULL
      WHERE a.owner=? AND a.book_id=? AND r.relation_type='requires' ORDER BY a.concept_id,b.book_id,c.ordinal`).all(owner, book);
        return Object.fromEntries([...Map.groupBy(entries, row => String(row.concept_id))].map(([id, rows]) => [id,
            rows.map(r => ({ bookId: String(r.book_id), conceptId: String(r.other) }))]));
    }
    textbookPoint(owner, bookId, conceptId) {
        const row = this.db.prepare('SELECT knowledge_point_id FROM textbook_knowledge_points WHERE owner=? AND book_id=? AND concept_id=?').get(owner, bookId, conceptId);
        return row && String(row.knowledge_point_id);
    }
}
//# sourceMappingURL=catalog.js.map