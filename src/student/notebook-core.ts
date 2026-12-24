/** Shared Host SQLite store primitives for Vocabulary, Chinese Wordbook, and Math Notebook. */
import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { NotebookSourceRef } from './notebook-review-state.ts'
import { TextbookError } from './textbooks/schema.ts'

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
const json = JSON.stringify
const MAX_ENTRIES = 2000

/** Minimal entry shape shared by all three subject notebooks. */
export interface NotebookEntryBase<Source extends NotebookSourceRef = NotebookSourceRef> {
  id: string
  revision: number
  normalized: string
  sources: Source[]
  updatedAt: number
  category?: string | undefined
}

/** Configuration describing one SQLite-backed subject notebook table pair and error messages. */
export interface NotebookStoreConfig<Entry extends NotebookEntryBase> {
  entriesTable: string
  receiptsTable: string
  hasCategory: boolean
  parseEntry(raw: unknown): Entry
  messages: {
    extractHint: string
    receiptConflict: string
    maxEntries: string
    missing: string
    revisionConflict: string
    categoryCollision?: string | undefined
  }
}

/** Shared SQLite transaction, receipt idempotency, lookup, and CAS helpers for subject notebook stores. */
export class BaseNotebookStore<Entry extends NotebookEntryBase, Reply extends { entry?: Entry; entries?: Entry[]; addedCount?: number; removed?: string }> {
  constructor(
    protected readonly db: DatabaseSync,
    protected readonly cfg: NotebookStoreConfig<Entry>,
  ) {
    const categoryCol = cfg.hasCategory ? 'category TEXT NOT NULL, ' : ''
    const uniqueKey = cfg.hasCategory ? 'UNIQUE(owner, category, normalized)' : 'UNIQUE(owner, normalized)'
    db.exec(
      `CREATE TABLE IF NOT EXISTS ${cfg.entriesTable} (owner TEXT NOT NULL, id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0), ${categoryCol}normalized TEXT NOT NULL, body TEXT NOT NULL CHECK(json_valid(body)), updated_at INTEGER NOT NULL, PRIMARY KEY(owner, id), ${uniqueKey}) STRICT;` +
      `CREATE INDEX IF NOT EXISTS ${cfg.entriesTable}_owner_updated ON ${cfg.entriesTable}(owner, updated_at DESC);` +
      `CREATE TABLE IF NOT EXISTS ${cfg.receiptsTable} (owner TEXT NOT NULL, request_id TEXT NOT NULL, hash TEXT NOT NULL, result TEXT NOT NULL CHECK(json_valid(result)), PRIMARY KEY(owner, request_id)) STRICT`,
    )
  }

  protected transaction<T>(operation: () => T): T {
    this.db.exec('BEGIN IMMEDIATE')
    try { const result = operation(); this.db.exec('COMMIT'); return result } catch (error) { this.db.exec('ROLLBACK'); throw error }
  }

  protected decode(row: Record<string, unknown>): Entry {
    return this.cfg.parseEntry(JSON.parse(String(row.body)))
  }

  /** List current entries, optionally limited to one textbook, lesson, or category. */
  list(owner: string, bookId?: string, lessonId?: string, category?: string): Entry[] {
    return this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? ORDER BY updated_at DESC, rowid DESC`).all(owner)
      .map(row => this.decode(row))
      .filter(entry => !category || entry.category === category)
      .filter(entry => !bookId || entry.sources.some(source => source.bookId === bookId))
      .filter(entry => !lessonId || entry.sources.some(source => source.lessonId === lessonId))
  }

  /** Count total saved entries for one learner owner. */
  count(owner: string): number {
    return Number(this.db.prepare(`SELECT COUNT(*) AS n FROM ${this.cfg.entriesTable} WHERE owner=?`).get(owner)?.n ?? 0)
  }

  /** Read exact entries in request order; missing or foreign entries are omitted. */
  byIds(owner: string, ids: readonly string[]): Entry[] {
    const unique = [...new Set(ids)]
    if (!unique.length) return []
    const placeholders = unique.map(() => '?').join(',')
    const rows = new Map(this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND id IN (${placeholders})`).all(owner, ...unique).map(row => {
      const entry = this.decode(row)
      return [entry.id, entry] as const
    }))
    return ids.flatMap(id => rows.get(id) ?? [])
  }

  protected withReceipt(owner: string, requestId: string, request: unknown, execute: () => Reply): Reply {
    return this.transaction(() => {
      const digest = sha256(json(request))
      const prior = this.db.prepare(`SELECT hash,result FROM ${this.cfg.receiptsTable} WHERE owner=? AND request_id=?`).get(owner, requestId) as Record<string, unknown> | undefined
      if (prior) {
        if (prior.hash !== digest) throw new TextbookError('conflict', this.cfg.messages.receiptConflict)
        return JSON.parse(String(prior.result)) as Reply
      }
      const result = execute()
      this.db.prepare(`INSERT INTO ${this.cfg.receiptsTable} VALUES(?,?,?,?)`).run(owner, requestId, digest, json(result))
      return result
    })
  }

  protected loadForCas(owner: string, id: string, revision: number): Entry {
    const row = this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND id=?`).get(owner, id) as Record<string, unknown> | undefined
    if (!row) throw new TextbookError('missing', this.cfg.messages.missing)
    const entry = this.decode(row)
    if (entry.revision !== revision) throw new TextbookError('conflict', this.cfg.messages.revisionConflict)
    return entry
  }

  protected findByNormalized(owner: string, normalized: string, category?: string): Entry | undefined {
    const row = this.cfg.hasCategory
      ? this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND category=? AND normalized=?`).get(owner, category!, normalized)
      : this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE owner=? AND normalized=?`).get(owner, normalized)
    return row ? this.decode(row as Record<string, unknown>) : undefined
  }

  protected assertCategoryAvailable(owner: string, nextCategory: string, normalized: string, excludeId: string): void {
    const collision = this.db.prepare(`SELECT id FROM ${this.cfg.entriesTable} WHERE owner=? AND category=? AND normalized=? AND id<>?`).get(owner, nextCategory, normalized, excludeId)
    if (collision) throw new TextbookError('conflict', this.cfg.messages.categoryCollision ?? this.cfg.messages.revisionConflict)
  }

  protected assertBelowLimit(owner: string): void {
    if (this.count(owner) >= MAX_ENTRIES) throw new TextbookError('invalid', this.cfg.messages.maxEntries)
  }

  protected insertEntry(owner: string, entry: Entry): void {
    if (this.cfg.hasCategory) {
      this.db.prepare(`INSERT INTO ${this.cfg.entriesTable}(owner,id,revision,category,normalized,body,updated_at) VALUES(?,?,?,?,?,?,?)`)
        .run(owner, entry.id, entry.revision, entry.category!, entry.normalized, json(entry), entry.updatedAt)
    } else {
      this.db.prepare(`INSERT INTO ${this.cfg.entriesTable}(owner,id,revision,normalized,body,updated_at) VALUES(?,?,?,?,?,?)`)
        .run(owner, entry.id, entry.revision, entry.normalized, json(entry), entry.updatedAt)
    }
  }

  protected saveEntry(owner: string, entry: Entry): void {
    if (this.cfg.hasCategory) {
      this.db.prepare(`UPDATE ${this.cfg.entriesTable} SET revision=?,category=?,body=?,updated_at=? WHERE owner=? AND id=?`)
        .run(entry.revision, entry.category!, json(entry), entry.updatedAt, owner, entry.id)
    } else {
      this.db.prepare(`UPDATE ${this.cfg.entriesTable} SET revision=?,body=?,updated_at=? WHERE owner=? AND id=?`)
        .run(entry.revision, json(entry), entry.updatedAt, owner, entry.id)
    }
  }

  protected removeEntry(owner: string, id: string, revision: number): Reply {
    const entry = this.loadForCas(owner, id, revision)
    this.db.prepare(`DELETE FROM ${this.cfg.entriesTable} WHERE owner=? AND id=?`).run(owner, entry.id)
    return { removed: entry.id } as Reply
  }

  protected static entryId(parts: readonly unknown[]): string {
    return sha256(json(parts)).slice(0, 40)
  }
}
