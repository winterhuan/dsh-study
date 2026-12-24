/** Shared Host SQLite store primitives for Vocabulary, Chinese Wordbook, and Math Notebook. */
import { createHash } from 'node:crypto';
import { runImmediateTransaction } from "./shared-io.js";
import { TextbookError } from "./textbooks/schema.js";
const sha256 = (value) => createHash('sha256').update(value).digest('hex');
const json = JSON.stringify;
const MAX_ENTRIES = 2000;
const sameSource = (a, b) => a.bookId === b.bookId && a.pageId === b.pageId && a.lessonId === b.lessonId && a.contentSha256 === b.contentSha256
    && (a.indexSha256 ?? '') === (b.indexSha256 ?? '') && (a.sentence ?? '') === (b.sentence ?? '') && (a.excerpt ?? '') === (b.excerpt ?? '');
/** Shared SQLite transaction, receipt idempotency, lookup, command dispatch, and CAS helpers for subject notebook stores. */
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
    decode(row) { return this.cfg.parseEntry(JSON.parse(String(row.body))); }
    /** List current entries, optionally limited to one textbook, lesson, or category. */
    list(owner, bookId, lessonId, category) {
        return this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? ORDER BY updated_at DESC, rowid DESC`).all(owner)
            .map(row => this.decode(row))
            .filter(entry => (!category || entry.category === category) && (!bookId || entry.sources.some(s => s.bookId === bookId)) && (!lessonId || entry.sources.some(s => s.lessonId === lessonId)));
    }
    /** Count total saved entries for one learner owner. */
    count(owner) { return Number(this.db.prepare(`SELECT COUNT(*) AS n FROM ${this.cfg.entriesTable} WHERE owner=?`).get(owner)?.n ?? 0); }
    /** Read exact entries in request order; missing or foreign entries are omitted. */
    byIds(owner, ids) {
        const unique = [...new Set(ids)];
        if (!unique.length)
            return [];
        const rows = new Map(this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND id IN (${unique.map(() => '?').join(',')})`).all(owner, ...unique).map(row => {
            const entry = this.decode(row);
            return [entry.id, entry];
        }));
        return ids.flatMap(id => rows.get(id) ?? []);
    }
    /** Apply a validated notebook command atomically with an owner-scoped retry receipt. */
    command(owner, input, now) {
        const request = this.cfg.parseCommand(input);
        if (request.action === 'list')
            return { entries: this.list(owner, request.bookId, request.lessonId, request.category) };
        if (request.action === 'extract')
            throw new TextbookError('invalid', this.cfg.messages.extractHint);
        return runImmediateTransaction(this.db, () => {
            const digest = sha256(json(request));
            const prior = this.db.prepare(`SELECT hash,result FROM ${this.cfg.receiptsTable} WHERE owner=? AND request_id=?`).get(owner, request.requestId);
            if (prior) {
                if (prior.hash !== digest)
                    throw new TextbookError('conflict', this.cfg.messages.receiptConflict);
                return JSON.parse(String(prior.result));
            }
            let result;
            if (request.action === 'add-batch') {
                const before = this.count(owner);
                const ids = request.items.map(item => this.addItem(owner, item, now).entry.id);
                result = { entries: this.byIds(owner, [...new Set(ids)]), addedCount: this.count(owner) - before };
            }
            else if (request.action === 'add')
                result = this.addItem(owner, request, now);
            else if (request.action === 'update')
                result = this.updateItem(owner, request, now);
            else {
                const entry = this.loadForCas(owner, request.id, request.revision);
                this.db.prepare(`DELETE FROM ${this.cfg.entriesTable} WHERE owner=? AND id=?`).run(owner, entry.id);
                result = { removed: entry.id };
            }
            this.db.prepare(`INSERT INTO ${this.cfg.receiptsTable} VALUES(?,?,?,?)`).run(owner, request.requestId, digest, json(result));
            return result;
        });
    }
    addItem(owner, item, now) {
        const rawKey = String(item[this.cfg.keyField] ?? '').trim();
        if (!this.cfg.validKey(rawKey))
            throw new TextbookError('invalid', this.cfg.messages.invalidKey);
        const normalized = this.cfg.normalizeKey(rawKey);
        const row = this.cfg.hasCategory
            ? this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND category=? AND normalized=?`).get(owner, item.category, normalized)
            : this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND normalized=?`).get(owner, normalized);
        if (row) {
            const entry = this.decode(row);
            const sources = this.mergeSource(entry.sources, item.source);
            const record = { ...Object.fromEntries(Object.entries(entry)), sources };
            let changed = sources !== entry.sources;
            for (const field of this.cfg.editableFields) {
                if (typeof item[field] === 'string' && item[field] && !record[field]) {
                    record[field] = item[field];
                    changed = true;
                }
            }
            if (changed) {
                record.revision = entry.revision + 1;
                record.updatedAt = now;
            }
            const next = this.cfg.parseEntry(record);
            if (next.revision !== entry.revision)
                this.saveEntry(owner, next);
            return { entry: next };
        }
        if (this.count(owner) >= MAX_ENTRIES)
            throw new TextbookError('invalid', this.cfg.messages.maxEntries);
        const draft = {
            id: sha256(json(this.cfg.hasCategory ? [owner, item.category, normalized] : [owner, normalized])).slice(0, 40),
            revision: 1, [this.cfg.keyField]: rawKey, normalized, ...(this.cfg.hasCategory ? { category: item.category } : {}),
            sources: [item.source], createdAt: now, updatedAt: now,
        };
        for (const field of this.cfg.editableFields)
            draft[field] = typeof item[field] === 'string' ? item[field] : '';
        const created = this.cfg.parseEntry(draft);
        if (this.cfg.hasCategory) {
            this.db.prepare(`INSERT INTO ${this.cfg.entriesTable}(owner,id,revision,category,normalized,body,updated_at) VALUES(?,?,?,?,?,?,?)`).run(owner, created.id, created.revision, created.category, created.normalized, json(created), created.updatedAt);
        }
        else {
            this.db.prepare(`INSERT INTO ${this.cfg.entriesTable}(owner,id,revision,normalized,body,updated_at) VALUES(?,?,?,?,?,?)`).run(owner, created.id, created.revision, created.normalized, json(created), created.updatedAt);
        }
        return { entry: created };
    }
    updateItem(owner, request, now) {
        const entry = this.loadForCas(owner, request.id, request.revision);
        const record = { ...Object.fromEntries(Object.entries(entry)), revision: entry.revision + 1, updatedAt: now };
        if (this.cfg.hasCategory) {
            const nextCategory = request.category ?? entry.category;
            if (nextCategory !== entry.category && this.db.prepare(`SELECT id FROM ${this.cfg.entriesTable} WHERE owner=? AND category=? AND normalized=? AND id<>?`).get(owner, nextCategory, entry.normalized, entry.id)) {
                throw new TextbookError('conflict', this.cfg.messages.categoryCollision ?? this.cfg.messages.revisionConflict);
            }
            record.category = nextCategory;
        }
        for (const field of this.cfg.editableFields)
            if (request[field] !== undefined)
                record[field] = request[field];
        const next = this.cfg.parseEntry(record);
        this.saveEntry(owner, next);
        return { entry: next };
    }
    mergeSource(sources, incoming) {
        if (sources.some(item => sameSource(item, incoming)))
            return sources;
        if (sources.length >= 20) {
            if (this.cfg.maxSourcesMessage)
                throw new TextbookError('invalid', this.cfg.maxSourcesMessage);
            return [...sources, incoming].slice(-20);
        }
        return [...sources, incoming];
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
    saveEntry(owner, entry) {
        if (this.cfg.hasCategory) {
            this.db.prepare(`UPDATE ${this.cfg.entriesTable} SET revision=?,category=?,body=?,updated_at=? WHERE owner=? AND id=?`).run(entry.revision, entry.category, json(entry), entry.updatedAt, owner, entry.id);
        }
        else {
            this.db.prepare(`UPDATE ${this.cfg.entriesTable} SET revision=?,body=?,updated_at=? WHERE owner=? AND id=?`).run(entry.revision, json(entry), entry.updatedAt, owner, entry.id);
        }
    }
}
//# sourceMappingURL=notebook-core.js.map