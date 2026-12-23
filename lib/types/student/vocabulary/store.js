import { createHash } from 'node:crypto';
import { TextbookError } from "../textbooks/schema.js";
import { normalizeVocabularyTerm, validVocabularyTerm, vocabularyEntrySchema, vocabularyCommandSchema } from "./schema.js";
const hash = (value) => createHash('sha256').update(value).digest('hex');
const json = JSON.stringify;
const MAX_ENTRIES = 2000;
/** One current value per normalized term; mutations are idempotent by request identity. */
export class VocabularyStore {
    db;
    constructor(db) {
        this.db = db;
        db.exec('CREATE TABLE IF NOT EXISTS vocabulary_entries (owner TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0), normalized TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)), updated_at INTEGER NOT NULL, PRIMARY KEY(owner, id), UNIQUE(owner, normalized)) STRICT; CREATE INDEX IF NOT EXISTS vocabulary_entries_owner_updated ON vocabulary_entries(owner, updated_at DESC); CREATE TABLE IF NOT EXISTS vocabulary_receipts (owner TEXT NOT NULL, request_id TEXT NOT NULL, hash TEXT NOT NULL, result TEXT NOT NULL CHECK(json_valid(result)), PRIMARY KEY(owner, request_id)) STRICT');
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
        return vocabularyEntrySchema.parse(JSON.parse(String(row.body)));
    }
    /** List current entries, optionally limited to one textbook or lesson. */
    list(owner, bookId, lessonId) {
        return this.db.prepare('SELECT * FROM vocabulary_entries WHERE owner=? ORDER BY updated_at DESC, rowid DESC').all(owner)
            .map(row => this.decode(row))
            .filter(entry => !bookId || entry.sources.some(source => source.bookId === bookId))
            .filter(entry => !lessonId || entry.sources.some(source => source.lessonId === lessonId));
    }
    count(owner) {
        return Number(this.db.prepare('SELECT COUNT(*) AS n FROM vocabulary_entries WHERE owner=?').get(owner)?.n ?? 0);
    }
    /** Read exact entries in request order; missing or foreign entries are omitted. */
    byIds(owner, ids) {
        const unique = [...new Set(ids)];
        if (!unique.length)
            return [];
        const placeholders = unique.map(() => '?').join(',');
        const rows = new Map(this.db.prepare(`SELECT * FROM vocabulary_entries WHERE owner=? AND id IN (${placeholders})`).all(owner, ...unique).map(row => {
            const entry = this.decode(row);
            return [entry.id, entry];
        }));
        return ids.flatMap(id => rows.get(id) ?? []);
    }
    /** Apply a validated mutation atomically with an owner-scoped retry receipt. */
    command(owner, input, now) {
        const request = vocabularyCommandSchema.parse(input);
        if (request.action === 'list')
            return { entries: this.list(owner, request.bookId, request.lessonId) };
        if (request.action === 'extract')
            throw new TextbookError('invalid', '请从教材读取候选词');
        return this.transaction(() => {
            const digest = hash(json(request));
            const prior = this.db.prepare('SELECT hash,result FROM vocabulary_receipts WHERE owner=? AND request_id=?').get(owner, request.requestId);
            if (prior) {
                if (prior.hash !== digest)
                    throw new TextbookError('conflict', '同一请求编号不能用于不同的生词操作');
                return JSON.parse(String(prior.result));
            }
            const result = request.action === 'add-batch' ? this.addBatch(owner, request, now) : request.action === 'add' ? this.add(owner, request, now) : request.action === 'update' ? this.update(owner, request, now) : this.remove(owner, request);
            this.db.prepare('INSERT INTO vocabulary_receipts VALUES(?,?,?,?)').run(owner, request.requestId, digest, json(result));
            return result;
        });
    }
    addBatch(owner, request, now) {
        const before = this.count(owner);
        const ids = request.items.map(item => this.add(owner, { ...item, action: 'add', requestId: request.requestId }, now).entry.id);
        return { entries: this.byIds(owner, [...new Set(ids)]), addedCount: this.count(owner) - before };
    }
    add(owner, request, now) {
        const term = request.term.trim();
        if (!validVocabularyTerm(term))
            throw new TextbookError('invalid', '生词只能包含一到四个英文单词');
        const normalized = normalizeVocabularyTerm(term);
        const existing = this.db.prepare('SELECT * FROM vocabulary_entries WHERE owner=? AND normalized=?').get(owner, normalized);
        if (existing) {
            const entry = this.decode(existing);
            const sources = this.mergeSource(entry.sources, request.source);
            const next = vocabularyEntrySchema.parse({
                ...entry,
                ...(request.reading && !entry.reading ? { reading: request.reading } : {}),
                ...(request.meaning && !entry.meaning ? { meaning: request.meaning } : {}),
                ...(request.note && !entry.note ? { note: request.note } : {}),
                sources,
                ...(json(sources) === json(entry.sources) && !(request.reading && !entry.reading) && !(request.meaning && !entry.meaning) && !(request.note && !entry.note) ? {} : { revision: entry.revision + 1, updatedAt: now }),
            });
            if (next.revision !== entry.revision)
                this.save(owner, next);
            return { entry: next };
        }
        if (this.count(owner) >= MAX_ENTRIES)
            throw new TextbookError('invalid', '生词本最多保存 2000 个词条');
        const entry = vocabularyEntrySchema.parse({
            id: hash(json([owner, normalized])).slice(0, 40), revision: 1, term, normalized,
            reading: request.reading ?? '', meaning: request.meaning ?? '', note: request.note ?? '',
            sources: [request.source], createdAt: now, updatedAt: now,
        });
        this.db.prepare('INSERT INTO vocabulary_entries(owner,id,revision,normalized,body,updated_at) VALUES(?,?,?,?,?,?)').run(owner, entry.id, entry.revision, normalized, json(entry), now);
        return { entry };
    }
    update(owner, request, now) {
        const row = this.db.prepare('SELECT * FROM vocabulary_entries WHERE owner=? AND id=?').get(owner, request.id);
        if (!row)
            throw new TextbookError('missing', '生词已移除，请刷新后重试');
        const entry = this.decode(row);
        if (entry.revision !== request.revision)
            throw new TextbookError('conflict', '生词已更新，请刷新后核对');
        const next = vocabularyEntrySchema.parse({
            ...entry,
            ...(request.reading !== undefined ? { reading: request.reading } : {}),
            ...(request.meaning !== undefined ? { meaning: request.meaning } : {}),
            ...(request.note !== undefined ? { note: request.note } : {}),
            revision: entry.revision + 1, updatedAt: now,
        });
        this.save(owner, next);
        return { entry: next };
    }
    remove(owner, request) {
        const row = this.db.prepare('SELECT * FROM vocabulary_entries WHERE owner=? AND id=?').get(owner, request.id);
        if (!row)
            throw new TextbookError('missing', '生词已移除，请刷新后重试');
        const entry = this.decode(row);
        if (entry.revision !== request.revision)
            throw new TextbookError('conflict', '生词已更新，请刷新后核对');
        this.db.prepare('DELETE FROM vocabulary_entries WHERE owner=? AND id=?').run(owner, request.id);
        return { removed: request.id };
    }
    save(owner, entry) {
        this.db.prepare('UPDATE vocabulary_entries SET revision=?,body=?,updated_at=? WHERE owner=? AND id=?').run(entry.revision, json(entry), entry.updatedAt, owner, entry.id);
    }
    mergeSource(sources, source) {
        if (sources.some(item => json(item) === json(source)))
            return sources;
        if (sources.length >= 20)
            throw new TextbookError('invalid', '一个生词最多保留 20 个来源');
        return [...sources, source];
    }
}
//# sourceMappingURL=store.js.map