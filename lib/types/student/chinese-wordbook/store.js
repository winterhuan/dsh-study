import { createHash } from 'node:crypto';
import { TextbookError } from "../textbooks/schema.js";
import { chineseWordCommandSchema, chineseWordEntrySchema, normalizeChineseTerm, validChineseTerm, } from "./schema.js";
const hash = (value) => createHash('sha256').update(value).digest('hex');
const json = JSON.stringify;
const MAX_ENTRIES = 2000;
/** One current entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
export class ChineseWordbookStore {
    db;
    constructor(db) {
        this.db = db;
        db.exec('CREATE TABLE IF NOT EXISTS chinese_wordbook_entries (owner TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0), category TEXT NOT NULL, normalized TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)), updated_at INTEGER NOT NULL, PRIMARY KEY(owner, id), UNIQUE(owner, category, normalized)) STRICT;' +
            'CREATE INDEX IF NOT EXISTS chinese_wordbook_entries_owner_updated ON chinese_wordbook_entries(owner, updated_at DESC);' +
            'CREATE TABLE IF NOT EXISTS chinese_wordbook_receipts (owner TEXT NOT NULL, request_id TEXT NOT NULL, hash TEXT NOT NULL, result TEXT NOT NULL CHECK(json_valid(result)), PRIMARY KEY(owner, request_id)) STRICT');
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
        return chineseWordEntrySchema.parse(JSON.parse(String(row.body)));
    }
    /** List current entries, optionally filtered by textbook, lesson or category. */
    list(owner, bookId, lessonId, category) {
        return this.db.prepare('SELECT * FROM chinese_wordbook_entries WHERE owner=? ORDER BY updated_at DESC, rowid DESC').all(owner)
            .map(row => this.decode(row))
            .filter(entry => !category || entry.category === category)
            .filter(entry => !bookId || entry.sources.some(source => source.bookId === bookId))
            .filter(entry => !lessonId || entry.sources.some(source => source.lessonId === lessonId));
    }
    /** Count total saved Chinese wordbook entries for one learner owner. */
    count(owner) {
        return Number(this.db.prepare('SELECT COUNT(*) AS n FROM chinese_wordbook_entries WHERE owner=?').get(owner)?.n ?? 0);
    }
    /** Read exact entries in request order; missing or foreign entries are omitted. */
    byIds(owner, ids) {
        const unique = [...new Set(ids)];
        if (!unique.length)
            return [];
        const placeholders = unique.map(() => '?').join(',');
        const rows = new Map(this.db.prepare(`SELECT * FROM chinese_wordbook_entries WHERE owner=? AND id IN (${placeholders})`).all(owner, ...unique).map(row => {
            const entry = this.decode(row);
            return [entry.id, entry];
        }));
        return ids.flatMap(id => rows.get(id) ?? []);
    }
    /** Apply a validated mutation atomically with an owner-scoped retry receipt. */
    command(owner, input, now) {
        const request = chineseWordCommandSchema.parse(input);
        if (request.action === 'list')
            return { entries: this.list(owner, request.bookId, request.lessonId, request.category) };
        if (request.action === 'extract')
            throw new TextbookError('invalid', '请从语文教材读取候选字词');
        return this.transaction(() => {
            const digest = hash(json(request));
            const prior = this.db.prepare('SELECT hash,result FROM chinese_wordbook_receipts WHERE owner=? AND request_id=?').get(owner, request.requestId);
            if (prior) {
                if (prior.hash !== digest)
                    throw new TextbookError('conflict', '同一请求编号不能用于不同的语文字词操作');
                return JSON.parse(String(prior.result));
            }
            const result = request.action === 'add-batch'
                ? this.addBatch(owner, request, now)
                : request.action === 'add'
                    ? this.add(owner, request, now)
                    : request.action === 'update'
                        ? this.update(owner, request, now)
                        : this.remove(owner, request);
            this.db.prepare('INSERT INTO chinese_wordbook_receipts VALUES(?,?,?,?)').run(owner, request.requestId, digest, json(result));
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
        if (!validChineseTerm(term))
            throw new TextbookError('invalid', '语文字词须为 1–60 个包含汉字的有效内容');
        const normalized = normalizeChineseTerm(term);
        const existing = this.db.prepare('SELECT * FROM chinese_wordbook_entries WHERE owner=? AND category=? AND normalized=?').get(owner, request.category, normalized);
        if (existing) {
            const entry = this.decode(existing);
            const sources = this.mergeSource(entry.sources, request.source);
            const changed = json(sources) !== json(entry.sources)
                || Boolean(request.pinyin && !entry.pinyin)
                || Boolean(request.meaning && !entry.meaning)
                || Boolean(request.note && !entry.note);
            const next = chineseWordEntrySchema.parse({
                ...entry,
                ...(request.pinyin && !entry.pinyin ? { pinyin: request.pinyin } : {}),
                ...(request.meaning && !entry.meaning ? { meaning: request.meaning } : {}),
                ...(request.note && !entry.note ? { note: request.note } : {}),
                sources,
                ...(changed ? { revision: entry.revision + 1, updatedAt: now } : {}),
            });
            if (next.revision !== entry.revision)
                this.save(owner, next);
            return { entry: next };
        }
        if (this.count(owner) >= MAX_ENTRIES)
            throw new TextbookError('invalid', '语文字词本最多保存 2000 个词条');
        const entry = chineseWordEntrySchema.parse({
            id: hash(json([owner, request.category, normalized])).slice(0, 40),
            revision: 1,
            term,
            normalized,
            category: request.category,
            pinyin: request.pinyin ?? '',
            meaning: request.meaning ?? '',
            note: request.note ?? '',
            sources: [request.source],
            createdAt: now,
            updatedAt: now,
        });
        this.db.prepare('INSERT INTO chinese_wordbook_entries(owner,id,revision,category,normalized,body,updated_at) VALUES(?,?,?,?,?,?,?)').run(owner, entry.id, entry.revision, entry.category, normalized, json(entry), now);
        return { entry };
    }
    update(owner, request, now) {
        const row = this.db.prepare('SELECT * FROM chinese_wordbook_entries WHERE owner=? AND id=?').get(owner, request.id);
        if (!row)
            throw new TextbookError('missing', '字词已移除，请刷新后重试');
        const entry = this.decode(row);
        if (entry.revision !== request.revision)
            throw new TextbookError('conflict', '字词已更新，请刷新后核对');
        const nextCategory = request.category ?? entry.category;
        if (nextCategory !== entry.category) {
            const collision = this.db.prepare('SELECT id FROM chinese_wordbook_entries WHERE owner=? AND category=? AND normalized=? AND id<>?').get(owner, nextCategory, entry.normalized, entry.id);
            if (collision)
                throw new TextbookError('conflict', '该分类下已有相同词条');
        }
        const next = chineseWordEntrySchema.parse({
            ...entry,
            category: nextCategory,
            ...(request.pinyin !== undefined ? { pinyin: request.pinyin } : {}),
            ...(request.meaning !== undefined ? { meaning: request.meaning } : {}),
            ...(request.note !== undefined ? { note: request.note } : {}),
            revision: entry.revision + 1,
            updatedAt: now,
        });
        this.save(owner, next);
        return { entry: next };
    }
    remove(owner, request) {
        const row = this.db.prepare('SELECT * FROM chinese_wordbook_entries WHERE owner=? AND id=?').get(owner, request.id);
        if (!row)
            throw new TextbookError('missing', '字词已移除，请刷新后重试');
        const entry = this.decode(row);
        if (entry.revision !== request.revision)
            throw new TextbookError('conflict', '字词已更新，请刷新后核对');
        this.db.prepare('DELETE FROM chinese_wordbook_entries WHERE owner=? AND id=?').run(owner, request.id);
        return { removed: request.id };
    }
    save(owner, entry) {
        this.db.prepare('UPDATE chinese_wordbook_entries SET revision=?,category=?,body=?,updated_at=? WHERE owner=? AND id=?').run(entry.revision, entry.category, json(entry), entry.updatedAt, owner, entry.id);
    }
    mergeSource(sources, source) {
        if (sources.some(item => json(item) === json(source)))
            return sources;
        if (sources.length >= 20)
            throw new TextbookError('invalid', '一个字词最多保留 20 个来源');
        return [...sources, source];
    }
}
//# sourceMappingURL=store.js.map