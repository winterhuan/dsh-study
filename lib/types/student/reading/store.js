import { randomUUID } from 'node:crypto';
import { readingPassageSchema, shelfBookSchema } from "./schema.js";
/** Owner-scoped storage for physical reading shelf books and private electronic reading passages. */
export class ReadingStore {
    db;
    constructor(db) {
        this.db = db;
        db.exec(`CREATE TABLE IF NOT EXISTS study_reading_books (id TEXT PRIMARY KEY, owner TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
    CREATE INDEX IF NOT EXISTS study_reading_books_owner ON study_reading_books(owner);
    CREATE TABLE IF NOT EXISTS study_reading_passages (id TEXT PRIMARY KEY, owner TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body))) STRICT;
    CREATE INDEX IF NOT EXISTS study_reading_passages_owner ON study_reading_passages(owner);`);
    }
    listOwned(table, owner, parse) {
        return this.db.prepare(`SELECT body FROM ${table} WHERE owner=? ORDER BY rowid DESC`).all(owner).map(r => parse(JSON.parse(String(r.body))));
    }
    getOwned(table, owner, id, parse, missing) {
        const row = this.db.prepare(`SELECT body FROM ${table} WHERE id=? AND owner=?`).get(id, owner);
        if (!row)
            throw new Error(missing);
        return parse(JSON.parse(String(row.body)));
    }
    insertOwned(table, id, owner, value) {
        this.db.prepare(`INSERT INTO ${table}(id, owner, body) VALUES(?,?,?)`).run(id, owner, JSON.stringify(value));
    }
    updateOwned(table, id, owner, value) {
        this.db.prepare(`UPDATE ${table} SET body=? WHERE id=? AND owner=?`).run(JSON.stringify(value), id, owner);
    }
    removeOwned(table, owner, id) {
        return this.db.prepare(`DELETE FROM ${table} WHERE id=? AND owner=?`).run(id, owner).changes > 0;
    }
    /** List all books on the learner's extracurricular reading shelf, reading first then most recently updated. */
    listBooks(owner) {
        return this.listOwned('study_reading_books', owner, raw => shelfBookSchema.parse(raw))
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
        this.insertOwned('study_reading_books', book.id, owner, book);
        return book;
    }
    /** Update reading progress on one shelf book and return both the updated book and delta pages read. */
    updateBookProgress(owner, id, currentPage, note, now = Date.now()) {
        const prior = this.getOwned('study_reading_books', owner, id, raw => shelfBookSchema.parse(raw), '找不到书架上的这本书');
        const clamped = Math.min(prior.totalPages, Math.max(0, currentPage)), deltaPages = Math.max(0, clamped - prior.currentPage), finished = clamped >= prior.totalPages;
        const next = shelfBookSchema.parse({
            ...prior, currentPage: clamped, status: finished ? 'finished' : 'reading',
            finishedAt: finished ? (prior.finishedAt ?? now) : null, note: note !== undefined ? note : prior.note, updatedAt: now,
        });
        this.updateOwned('study_reading_books', next.id, owner, next);
        return { book: next, deltaPages };
    }
    /** Remove one book from the reading shelf. */
    removeBook(owner, id) { return this.removeOwned('study_reading_books', owner, id); }
    /** List all imported/pasted passages in the learner's private reading library, newest first. */
    listPassages(owner) {
        return this.listOwned('study_reading_passages', owner, raw => readingPassageSchema.parse(raw)).sort((a, b) => b.createdAt - a.createdAt);
    }
    /** Lightweight passage metadata for profile and cadence summaries without reading full passage bodies. */
    listPassageMeta(owner) {
        return this.db.prepare(`SELECT id, json_extract(body, '$.genre') AS genre, json_extract(body, '$.readCount') AS read_count FROM study_reading_passages WHERE owner=? ORDER BY rowid DESC`).all(owner)
            .map(row => ({ id: String(row.id), genre: String(row.genre ?? 'story'), readCount: Number(row.read_count ?? 0) }));
    }
    /** Import one or more parsed passages, deduplicating identical title+content pairs. */
    importPassages(owner, genre, items, now = Date.now()) {
        const existingKeys = new Set(this.listPassages(owner).map(p => `${p.title}::${p.content.slice(0, 120)}`));
        const added = [];
        for (const item of items) {
            const dedupKey = `${item.title}::${item.content.slice(0, 120)}`;
            if (existingKeys.has(dedupKey))
                continue;
            existingKeys.add(dedupKey);
            const passage = readingPassageSchema.parse({
                id: `rpas_${randomUUID().replace(/-/gu, '').slice(0, 14)}`,
                title: item.title, author: '', genre, sourceLabel: item.sourceLabel, content: item.content, chars: item.chars,
                readCount: 0, lastReadAt: null, createdAt: now, updatedAt: now,
            });
            this.insertOwned('study_reading_passages', passage.id, owner, passage);
            added.push(passage);
        }
        return added;
    }
    /** Increment read count for one private reading library passage. */
    markPassageRead(owner, id, now = Date.now()) {
        const prior = this.getOwned('study_reading_passages', owner, id, raw => readingPassageSchema.parse(raw), '找不到这篇课外阅读短文');
        const next = readingPassageSchema.parse({ ...prior, readCount: prior.readCount + 1, lastReadAt: now, updatedAt: now });
        this.updateOwned('study_reading_passages', next.id, owner, next);
        return next;
    }
    /** Delete one private reading library passage. */
    removePassage(owner, id) { return this.removeOwned('study_reading_passages', owner, id); }
}
//# sourceMappingURL=store.js.map