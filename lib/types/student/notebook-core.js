/** Shared Host SQLite store primitives for Vocabulary, Chinese Wordbook, and Math Notebook. */
import { createHash } from 'node:crypto';
import { TextbookError } from "./textbooks/schema.js";
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const json = JSON.stringify;
const MAX_ENTRIES = 2000;
/** Shared SQLite transaction, receipt idempotency, lookup, and CAS helpers for subject notebook stores. */
export class BaseNotebookStore {
    db;
    cfg;
    constructor(db, cfg) {
        this.db = db;
        this.cfg = cfg;
        const categoryCol = cfg.hasCategory ? 'category TEXT NOT NULL, ' : '';
        const uniqueKey = cfg.hasCategory ? 'UNIQUE(owner, category, normalized)' : 'UNIQUE(owner, normalized)';
        db.exec(`CREATE TABLE IF NOT EXISTS ${cfg.entriesTable} (owner TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0), ${categoryCol}normalized TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)), updated_at INTEGER NOT NULL, PRIMARY KEY(owner, id), ${uniqueKey}) STRICT;` +
            `CREATE INDEX IF NOT EXISTS ${cfg.entriesTable}_owner_updated ON ${cfg.entriesTable}(owner, updated_at DESC);` +
            `CREATE TABLE IF NOT EXISTS ${cfg.receiptsTable} (owner TEXT NOT NULL, request_id TEXT NOT NULL, hash TEXT NOT NULL, result TEXT NOT NULL CHECK(json_valid(result)), PRIMARY KEY(owner, request_id)) STRICT`);
    }
    transaction(operation) {
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const result = operation();
            this.db.exec('COMMIT');
            return result;
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
    decode(row) {
        return this.cfg.parseEntry(JSON.parse(String(row.body)));
    }
    /** List current entries, optionally limited to one textbook, lesson, or category. */
    list(owner, bookId, lessonId, category) {
        return this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? ORDER BY updated_at DESC, rowid DESC`).all(owner)
            .map(row => this.decode(row))
            .filter(entry => !category || entry.category === category)
            .filter(entry => !bookId || entry.sources.some(source => source.bookId === bookId))
            .filter(entry => !lessonId || entry.sources.some(source => source.lessonId === lessonId));
    }
    /** Count total saved entries for one learner owner. */
    count(owner) {
        return Number(this.db.prepare(`SELECT COUNT(*) AS n FROM ${this.cfg.entriesTable} WHERE owner=?`).get(owner)?.n ?? 0);
    }
    /** Read exact entries in request order; missing or foreign entries are omitted. */
    byIds(owner, ids) {
        const unique = [...new Set(ids)];
        if (!unique.length)
            return [];
        const placeholders = unique.map(() => '?').join(',');
        const rows = new Map(this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND id IN (${placeholders})`).all(owner, ...unique).map(row => {
            const entry = this.decode(row);
            return [entry.id, entry];
        }));
        return ids.flatMap(id => rows.get(id) ?? []);
    }
    withReceipt(owner, requestId, request, execute) {
        return this.transaction(() => {
            const digest = sha256(json(request));
            const prior = this.db.prepare(`SELECT hash,result FROM ${this.cfg.receiptsTable} WHERE owner=? AND request_id=?`).get(owner, requestId);
            if (prior) {
                if (prior.hash !== digest)
                    throw new TextbookError('conflict', this.cfg.messages.receiptConflict);
                return JSON.parse(String(prior.result));
            }
            const result = execute();
            this.db.prepare(`INSERT INTO ${this.cfg.receiptsTable} VALUES(?,?,?,?)`).run(owner, requestId, digest, json(result));
            return result;
        });
    }
    loadForCas(owner, id, revision) {
        const row = this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND id=?`).get(owner, id);
        if (!row)
            throw new TextbookError('missing', this.cfg.messages.missing);
        const entry = this.decode(row);
        if (entry.revision !== revision)
            throw new TextbookError('conflict', this.cfg.messages.revisionConflict);
        return entry;
    }
    findByNormalized(owner, normalized, category) {
        const row = this.cfg.hasCategory
            ? this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND category=? AND normalized=?`).get(owner, category, normalized)
            : this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND normalized=?`).get(owner, normalized);
        return row ? this.decode(row) : undefined;
    }
    assertCategoryAvailable(owner, nextCategory, normalized, excludeId) {
        const collision = this.db.prepare(`SELECT id FROM ${this.cfg.entriesTable} WHERE owner=? AND category=? AND normalized=? AND id<>?`).get(owner, nextCategory, normalized, excludeId);
        if (collision)
            throw new TextbookError('conflict', this.cfg.messages.categoryCollision ?? this.cfg.messages.revisionConflict);
    }
    assertBelowLimit(owner) {
        if (this.count(owner) >= MAX_ENTRIES)
            throw new TextbookError('invalid', this.cfg.messages.maxEntries);
    }
    insertEntry(owner, entry) {
        if (this.cfg.hasCategory) {
            this.db.prepare(`INSERT INTO ${this.cfg.entriesTable}(owner,id,revision,category,normalized,body,updated_at) VALUES(?,?,?,?,?,?,?)`)
                .run(owner, entry.id, entry.revision, entry.category, entry.normalized, json(entry), entry.updatedAt);
        }
        else {
            this.db.prepare(`INSERT INTO ${this.cfg.entriesTable}(owner,id,revision,normalized,body,updated_at) VALUES(?,?,?,?,?,?)`)
                .run(owner, entry.id, entry.revision, entry.normalized, json(entry), entry.updatedAt);
        }
    }
    saveEntry(owner, entry) {
        if (this.cfg.hasCategory) {
            this.db.prepare(`UPDATE ${this.cfg.entriesTable} SET revision=?,category=?,body=?,updated_at=? WHERE owner=? AND id=?`)
                .run(entry.revision, entry.category, json(entry), entry.updatedAt, owner, entry.id);
        }
        else {
            this.db.prepare(`UPDATE ${this.cfg.entriesTable} SET revision=?,body=?,updated_at=? WHERE owner=? AND id=?`)
                .run(entry.revision, json(entry), entry.updatedAt, owner, entry.id);
        }
    }
    removeEntry(owner, id, revision) {
        const entry = this.loadForCas(owner, id, revision);
        this.db.prepare(`DELETE FROM ${this.cfg.entriesTable} WHERE owner=? AND id=?`).run(owner, entry.id);
        return { removed: entry.id };
    }
    static entryId(parts) {
        return sha256(json(parts)).slice(0, 40);
    }
}
//# sourceMappingURL=notebook-core.js.map