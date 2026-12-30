/** Additive SQLite storage for the extracurricular reading shelf (paper books) and private imported passage library. */
import { termId } from "../records/identity.js";
import { migrateTables, runImmediateTransaction } from "../shared-io.js";
import { randomUUID } from 'node:crypto';
import { readingPassageSchema, shelfBookSchema } from "./schema.js";
const bookColumns = `id,title,author,genre,total_pages AS totalPages,current_page AS currentPage,
  chars_per_page AS charsPerPage,status,catalog_id AS catalogId,note,started_at AS startedAt,
  finished_at AS finishedAt,updated_at AS updatedAt`;
const passageColumns = `id,title,author,genre,source_label AS sourceLabel,content,chars,read_count AS readCount,
  last_read_at AS lastReadAt,created_at AS createdAt,updated_at AS updatedAt`;
function decodeBook({ catalogId, ...row }) {
    return shelfBookSchema.parse(catalogId == null ? row : { ...row, catalogId });
}
export class ReadingStore {
    db;
    constructor(db) {
        this.db = db;
        migrateTables(db, () => {
            const term = db.prepare("SELECT 1 FROM sqlite_schema WHERE name='terms'").get() ? 'REFERENCES terms(term_id)' : '';
            db.exec(`CREATE TABLE IF NOT EXISTS reading_books (
        id TEXT PRIMARY KEY, term_id TEXT NOT NULL ${term}, title TEXT NOT NULL, author TEXT NOT NULL, genre TEXT NOT NULL,
        total_pages INTEGER NOT NULL CHECK(total_pages>0), current_page INTEGER NOT NULL CHECK(current_page BETWEEN 0 AND total_pages),
        chars_per_page INTEGER NOT NULL, status TEXT NOT NULL CHECK(status IN ('reading','finished')),
        catalog_id TEXT, note TEXT NOT NULL, started_at INTEGER NOT NULL, finished_at INTEGER, updated_at INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS reading_books_term ON reading_books(term_id,updated_at DESC);
      CREATE TABLE IF NOT EXISTS reading_passages (
        id TEXT PRIMARY KEY, term_id TEXT NOT NULL ${term}, title TEXT NOT NULL, author TEXT NOT NULL, genre TEXT NOT NULL,
        source_label TEXT NOT NULL, content TEXT NOT NULL, chars INTEGER NOT NULL, read_count INTEGER NOT NULL CHECK(read_count>=0),
        last_read_at INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
      ) STRICT;
      CREATE INDEX IF NOT EXISTS reading_passages_term ON reading_passages(term_id,created_at DESC);`);
            for (const table of ['study_reading_books', 'study_reading_passages']) {
                if (!db.prepare("SELECT 1 FROM sqlite_schema WHERE name=?").get(table))
                    continue;
                for (const row of db.prepare(`SELECT * FROM ${table} ORDER BY rowid`).all()) {
                    const raw = JSON.parse(String(row.body));
                    if (table === 'study_reading_books')
                        this.insertBook(String(row.owner), shelfBookSchema.parse(raw));
                    else
                        this.insertPassage(String(row.owner), readingPassageSchema.parse(raw));
                    if (!raw || typeof raw !== 'object' || !('id' in raw) || raw.id !== row.id)
                        throw new Error('阅读记录标识不一致');
                }
                db.exec(`DROP TABLE ${table}`);
            }
        });
    }
    transaction(fn) { return runImmediateTransaction(this.db, fn); }
    insertBook(owner, b) {
        this.db.prepare('INSERT INTO reading_books VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)')
            .run(b.id, termId(this.db, owner), b.title, b.author, b.genre, b.totalPages, b.currentPage, b.charsPerPage, b.status, b.catalogId ?? null, b.note, b.startedAt, b.finishedAt, b.updatedAt);
    }
    insertPassage(owner, p) {
        this.db.prepare('INSERT INTO reading_passages VALUES(?,?,?,?,?,?,?,?,?,?,?,?)')
            .run(p.id, termId(this.db, owner), p.title, p.author, p.genre, p.sourceLabel, p.content, p.chars, p.readCount, p.lastReadAt, p.createdAt, p.updatedAt);
    }
    /** List all books on the learner's extracurricular reading shelf, reading first then most recently updated. */
    listBooks(owner) {
        return this.db.prepare(`SELECT ${bookColumns} FROM reading_books WHERE term_id=? ORDER BY rowid DESC`).all(termId(this.db, owner)).map(decodeBook)
            .sort((a, b) => (a.status !== b.status ? (a.status === 'reading' ? -1 : 1) : b.updatedAt - a.updatedAt));
    }
    /** Add a book to the reading shelf (deduplicating by catalogId or exact title). */
    addBook(owner, input) {
        const now = input.now ?? Date.now();
        const existing = this.listBooks(owner).find(b => (input.catalogId && b.catalogId === input.catalogId) || b.title.trim().toLowerCase() === input.title.trim().toLowerCase());
        if (existing)
            return existing;
        const currentPage = Math.min(input.totalPages, Math.max(0, input.currentPage ?? 0)), finished = currentPage >= input.totalPages;
        const book = shelfBookSchema.parse({
            id: `rbook_${randomUUID().replace(/-/gu, '').slice(0, 14)}`,
            title: input.title, author: input.author ?? '', genre: input.genre, totalPages: input.totalPages, currentPage, charsPerPage: 220,
            status: finished ? 'finished' : 'reading', ...(input.catalogId ? { catalogId: input.catalogId } : {}),
            note: input.note ?? '', startedAt: now, finishedAt: finished ? now : null, updatedAt: now,
        });
        this.insertBook(owner, book);
        return book;
    }
    /** Update reading progress on one shelf book and return both the updated book and delta pages read. */
    updateBookProgress(owner, id, currentPage, note, now = Date.now()) {
        const term = termId(this.db, owner);
        const row = this.db.prepare(`SELECT ${bookColumns} FROM reading_books WHERE id=? AND term_id=?`).get(id, term);
        if (!row)
            throw new Error('找不到书架上的这本书');
        const prior = decodeBook(row);
        const clamped = Math.min(prior.totalPages, Math.max(0, currentPage)), deltaPages = Math.max(0, clamped - prior.currentPage), finished = clamped >= prior.totalPages;
        const next = shelfBookSchema.parse({
            ...prior, currentPage: clamped, status: finished ? 'finished' : 'reading',
            finishedAt: finished ? (prior.finishedAt ?? now) : null, note: note !== undefined ? note : prior.note, updatedAt: now,
        });
        this.db.prepare('UPDATE reading_books SET current_page=?,status=?,finished_at=?,note=?,updated_at=? WHERE id=? AND term_id=?')
            .run(next.currentPage, next.status, next.finishedAt, next.note, now, id, term);
        return { book: next, deltaPages };
    }
    /** Remove one book from the reading shelf. */
    removeBook(owner, id) { return this.db.prepare('DELETE FROM reading_books WHERE id=? AND term_id=?').run(id, termId(this.db, owner)).changes > 0; }
    /** List all imported/pasted passages in the learner's private reading library, newest first. */
    listPassages(owner) {
        return this.db.prepare(`SELECT ${passageColumns} FROM reading_passages WHERE term_id=? ORDER BY created_at DESC,rowid DESC`).all(termId(this.db, owner)).map(row => readingPassageSchema.parse(row));
    }
    /** Lightweight passage metadata for profile and cadence summaries without reading full passage bodies. */
    listPassageMeta(owner) {
        return this.db.prepare(`SELECT id, genre, read_count FROM reading_passages WHERE term_id=? ORDER BY rowid DESC`).all(termId(this.db, owner))
            .map(row => ({ id: String(row.id), genre: String(row.genre ?? 'story'), readCount: Number(row.read_count ?? 0) }));
    }
    /** Import one or more parsed passages, deduplicating identical title+content pairs. */
    importPassages(owner, genre, items, now = Date.now()) {
        const existingKeys = new Set(this.listPassages(owner).map(p => `${p.title}::${p.content}`));
        const added = [];
        for (const item of items) {
            const dedupKey = `${item.title}::${item.content}`;
            if (existingKeys.has(dedupKey))
                continue;
            existingKeys.add(dedupKey);
            const passage = readingPassageSchema.parse({
                id: `rpas_${randomUUID().replace(/-/gu, '').slice(0, 14)}`,
                title: item.title, author: '', genre, sourceLabel: item.sourceLabel, content: item.content, chars: item.chars,
                readCount: 0, lastReadAt: null, createdAt: now, updatedAt: now,
            });
            this.insertPassage(owner, passage);
            added.push(passage);
        }
        return added;
    }
    /** Increment read count for one private reading library passage. */
    markPassageRead(owner, id, now = Date.now()) {
        const term = termId(this.db, owner);
        const row = this.db.prepare(`SELECT ${passageColumns} FROM reading_passages WHERE id=? AND term_id=?`).get(id, term);
        if (!row)
            throw new Error('找不到这篇课外阅读短文');
        const prior = readingPassageSchema.parse(row);
        const next = readingPassageSchema.parse({ ...prior, readCount: prior.readCount + 1, lastReadAt: now, updatedAt: now });
        this.db.prepare('UPDATE reading_passages SET read_count=?,last_read_at=?,updated_at=? WHERE id=? AND term_id=?')
            .run(next.readCount, now, now, id, term);
        return next;
    }
    /** Delete one private reading library passage. */
    removePassage(owner, id) { return this.db.prepare('DELETE FROM reading_passages WHERE id=? AND term_id=?').run(id, termId(this.db, owner)).changes > 0; }
}
//# sourceMappingURL=store.js.map