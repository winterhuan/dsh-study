import { createHash } from 'node:crypto';
import { TextbookError } from "../textbooks/schema.js";
import { mathNotebookCommandSchema, mathNotebookEntrySchema, normalizeMathNotebookTitle, validMathNotebookTitle, } from "./schema.js";
const hash = (value) => createHash('sha256').update(value).digest('hex');
const json = JSON.stringify;
const MAX_ENTRIES = 2000;
/** One current math notebook entry per `(owner, category, normalized)`; mutations are idempotent by request identity. */
export class MathNotebookStore {
    db;
    constructor(db) {
        this.db = db;
        db.exec('CREATE TABLE IF NOT EXISTS math_notebook_entries (owner TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0), category TEXT NOT NULL, normalized TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)), updated_at INTEGER NOT NULL, PRIMARY KEY(owner, id), UNIQUE(owner, category, normalized)) STRICT;' +
            'CREATE INDEX IF NOT EXISTS math_notebook_entries_owner_updated ON math_notebook_entries(owner, updated_at DESC);' +
            'CREATE TABLE IF NOT EXISTS math_notebook_receipts (owner TEXT NOT NULL, request_id TEXT NOT NULL, hash TEXT NOT NULL, result TEXT NOT NULL CHECK(json_valid(result)), PRIMARY KEY(owner, request_id)) STRICT');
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
        return mathNotebookEntrySchema.parse(JSON.parse(String(row.body)));
    }
    /** List current entries, optionally filtered by textbook, lesson or category. */
    list(owner, bookId, lessonId, category) {
        return this.db.prepare('SELECT * FROM math_notebook_entries WHERE owner=? ORDER BY updated_at DESC, rowid DESC').all(owner)
            .map(row => this.decode(row))
            .filter(entry => !category || entry.category === category)
            .filter(entry => !bookId || entry.sources.some(source => source.bookId === bookId))
            .filter(entry => !lessonId || entry.sources.some(source => source.lessonId === lessonId));
    }
    /** Count total saved math notebook entries for one learner owner. */
    count(owner) {
        return Number(this.db.prepare('SELECT COUNT(*) AS n FROM math_notebook_entries WHERE owner=?').get(owner)?.n ?? 0);
    }
    /** Read exact entries in request order; missing or foreign entries are omitted. */
    byIds(owner, ids) {
        const unique = [...new Set(ids)];
        if (!unique.length)
            return [];
        const placeholders = unique.map(() => '?').join(',');
        const rows = new Map(this.db.prepare(`SELECT * FROM math_notebook_entries WHERE owner=? AND id IN (${placeholders})`).all(owner, ...unique).map(row => {
            const entry = this.decode(row);
            return [entry.id, entry];
        }));
        return ids.flatMap(id => rows.get(id) ?? []);
    }
    /** Apply a validated mutation atomically with an owner-scoped retry receipt. */
    command(owner, input, now) {
        const request = mathNotebookCommandSchema.parse(input);
        if (request.action === 'list')
            return { entries: this.list(owner, request.bookId, request.lessonId, request.category) };
        if (request.action === 'extract')
            throw new TextbookError('invalid', '请从数学教材读取候选公式与方法');
        return this.transaction(() => {
            const digest = hash(json(request));
            const prior = this.db.prepare('SELECT hash,result FROM math_notebook_receipts WHERE owner=? AND request_id=?').get(owner, request.requestId);
            if (prior) {
                if (prior.hash !== digest)
                    throw new TextbookError('conflict', '同一请求编号不能用于不同的数学方法本操作');
                return JSON.parse(String(prior.result));
            }
            const result = request.action === 'add-batch'
                ? this.addBatch(owner, request, now)
                : request.action === 'add'
                    ? this.add(owner, request, now)
                    : request.action === 'update'
                        ? this.update(owner, request, now)
                        : this.remove(owner, request);
            this.db.prepare('INSERT INTO math_notebook_receipts VALUES(?,?,?,?)').run(owner, request.requestId, digest, json(result));
            return result;
        });
    }
    addBatch(owner, request, now) {
        const before = this.count(owner);
        const ids = request.items.map(item => this.add(owner, { ...item, action: 'add', requestId: request.requestId }, now).entry.id);
        return { entries: this.byIds(owner, [...new Set(ids)]), addedCount: this.count(owner) - before };
    }
    add(owner, request, now) {
        const title = request.title.trim();
        if (!validMathNotebookTitle(title))
            throw new TextbookError('invalid', '数学条目标题须为 1–80 个有效字符');
        const normalized = normalizeMathNotebookTitle(title);
        const existing = this.db.prepare('SELECT * FROM math_notebook_entries WHERE owner=? AND category=? AND normalized=?').get(owner, request.category, normalized);
        if (existing) {
            const entry = this.decode(existing);
            const sources = this.mergeSource(entry.sources, request.source);
            const changed = json(sources) !== json(entry.sources)
                || Boolean(request.expression && !entry.expression)
                || Boolean(request.example && !entry.example)
                || Boolean(request.note && !entry.note);
            const next = mathNotebookEntrySchema.parse({
                ...entry,
                ...(request.expression && !entry.expression ? { expression: request.expression } : {}),
                ...(request.example && !entry.example ? { example: request.example } : {}),
                ...(request.note && !entry.note ? { note: request.note } : {}),
                sources,
                ...(changed ? { revision: entry.revision + 1, updatedAt: now } : {}),
            });
            if (next.revision !== entry.revision)
                this.save(owner, next);
            return { entry: next };
        }
        if (this.count(owner) >= MAX_ENTRIES)
            throw new TextbookError('invalid', '数学公式与方法本最多保存 2000 个条目');
        const entry = mathNotebookEntrySchema.parse({
            id: hash(json([owner, request.category, normalized])).slice(0, 40),
            revision: 1,
            title,
            normalized,
            category: request.category,
            expression: request.expression ?? '',
            example: request.example ?? '',
            note: request.note ?? '',
            sources: [request.source],
            createdAt: now,
            updatedAt: now,
        });
        this.db.prepare('INSERT INTO math_notebook_entries(owner,id,revision,category,normalized,body,updated_at) VALUES(?,?,?,?,?,?,?)').run(owner, entry.id, entry.revision, entry.category, normalized, json(entry), now);
        return { entry };
    }
    update(owner, request, now) {
        const row = this.db.prepare('SELECT * FROM math_notebook_entries WHERE owner=? AND id=?').get(owner, request.id);
        if (!row)
            throw new TextbookError('missing', '条目已移除，请刷新后重试');
        const entry = this.decode(row);
        if (entry.revision !== request.revision)
            throw new TextbookError('conflict', '条目已更新，请刷新后核对');
        const nextCategory = request.category ?? entry.category;
        if (nextCategory !== entry.category) {
            const collision = this.db.prepare('SELECT id FROM math_notebook_entries WHERE owner=? AND category=? AND normalized=? AND id<>?').get(owner, nextCategory, entry.normalized, entry.id);
            if (collision)
                throw new TextbookError('conflict', '该分类下已有相同条目');
        }
        const next = mathNotebookEntrySchema.parse({
            ...entry,
            category: nextCategory,
            ...(request.expression !== undefined ? { expression: request.expression } : {}),
            ...(request.example !== undefined ? { example: request.example } : {}),
            ...(request.note !== undefined ? { note: request.note } : {}),
            revision: entry.revision + 1,
            updatedAt: now,
        });
        this.save(owner, next);
        return { entry: next };
    }
    remove(owner, request) {
        const row = this.db.prepare('SELECT * FROM math_notebook_entries WHERE owner=? AND id=?').get(owner, request.id);
        if (!row)
            throw new TextbookError('missing', '条目已移除，请刷新后重试');
        const entry = this.decode(row);
        if (entry.revision !== request.revision)
            throw new TextbookError('conflict', '条目已更新，请刷新后核对');
        this.db.prepare('DELETE FROM math_notebook_entries WHERE owner=? AND id=?').run(owner, entry.id);
        return { removed: entry.id };
    }
    mergeSource(sources, incoming) {
        const same = (a, b) => a.bookId === b.bookId && a.pageId === b.pageId && a.lessonId === b.lessonId && a.contentSha256 === b.contentSha256 && (a.indexSha256 ?? '') === (b.indexSha256 ?? '') && (a.excerpt ?? '') === (b.excerpt ?? '');
        if (sources.some(item => same(item, incoming)))
            return sources;
        return [...sources, incoming].slice(-20);
    }
    save(owner, entry) {
        this.db.prepare('UPDATE math_notebook_entries SET revision=?, category=?, body=?, updated_at=? WHERE owner=? AND id=?').run(entry.revision, entry.category, json(entry), entry.updatedAt, owner, entry.id);
    }
}
//# sourceMappingURL=store.js.map