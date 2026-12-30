/** Shared Host SQLite store primitives for Vocabulary, Chinese Wordbook, and Math Notebook. */
import { createHash } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import type { NotebookSourceRef } from './notebook-review-state.ts'
import { termId } from './records/identity.ts'
import { migrateTables, runImmediateTransaction } from './shared-io.ts'
import { TextbookError } from './textbooks/schema.ts'

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex')
const json = JSON.stringify
const MAX_ENTRIES = 2000

/** Minimal source shape persisted inside a subject notebook entry. */
export interface NotebookPersistedSource extends NotebookSourceRef {
  pageId: string; contentSha256: string; sentence?: string | undefined; excerpt?: string | undefined
}

/** Minimal entry shape shared by all three subject notebooks. */
export interface NotebookEntryBase<Source extends NotebookPersistedSource = NotebookPersistedSource> {
  id: string; revision: number; normalized: string; sources: Source[]; createdAt: number; updatedAt: number; category?: string | undefined
}

/** Minimal normalized command shape handled by `BaseNotebookStore.command`. */
export type NotebookCommandBase<Source extends NotebookPersistedSource = NotebookPersistedSource> =
  | { action: 'extract'; bookId: string; lessonId?: string | undefined }
  | { action: 'list'; bookId?: string | undefined; lessonId?: string | undefined; category?: string | undefined }
  | ({ action: 'add'; requestId: string; source: Source; category?: string | undefined } & Record<string, unknown>)
  | { action: 'add-batch'; requestId: string; items: Array<{ source: Source; category?: string | undefined } & Record<string, unknown>> }
  | ({ action: 'update'; requestId: string; id: string; revision: number; category?: string | undefined } & Record<string, unknown>)
  | { action: 'remove'; requestId: string; id: string; revision: number }

/** Configuration describing one SQLite-backed subject notebook table pair, validation, and error messages. */
export interface NotebookStoreConfig<Entry extends NotebookEntryBase<Source>, Command extends NotebookCommandBase<Source>, Source extends NotebookPersistedSource = Entry['sources'][number]> {
  entriesTable: string; receiptsTable: string; hasCategory: boolean; keyField: 'term' | 'title'; editableFields: readonly string[]
  parseEntry(raw: unknown): Entry; parseCommand(raw: unknown): Command
  validKey(raw: string): boolean; normalizeKey(raw: string): string; maxSourcesMessage?: string | undefined
  messages: {
    extractHint: string; invalidKey: string; receiptConflict: string; maxEntries: string
    missing: string; revisionConflict: string; categoryCollision?: string | undefined
  }
}

const sameSource = (a: NotebookPersistedSource, b: NotebookPersistedSource) =>
  a.bookId === b.bookId && a.pageId === b.pageId && a.lessonId === b.lessonId && a.contentSha256 === b.contentSha256
  && (a.indexSha256 ?? '') === (b.indexSha256 ?? '') && (a.sentence ?? '') === (b.sentence ?? '') && (a.excerpt ?? '') === (b.excerpt ?? '')

/** Shared SQLite transaction, receipt idempotency, lookup, command dispatch, and CAS helpers for subject notebook stores. */
export class BaseNotebookStore<
  Entry extends NotebookEntryBase<Source>,
  Command extends NotebookCommandBase<Source>,
  Reply extends { entry?: Entry; entries?: Entry[]; addedCount?: number; removed?: string },
  Source extends NotebookPersistedSource = Entry['sources'][number],
> {
  private readonly fields: string[]
  private readonly sources: string
  private readonly quote: 'sentence' | 'excerpt'

  constructor(protected readonly db: DatabaseSync, protected readonly cfg: NotebookStoreConfig<Entry, Command, Source>) {
    this.fields = [cfg.keyField, ...cfg.editableFields, ...(cfg.hasCategory ? ['category'] : [])]
    this.sources = cfg.entriesTable.replace(/_entries$/u, '_sources')
    this.quote = cfg.keyField === 'title' ? 'excerpt' : 'sentence'
    migrateTables(db, () => this.ensure())
  }

  private ensure() {
    const { db, cfg: { entriesTable: entries, receiptsTable: receipts, hasCategory } } = this
    const legacy = db.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name='body'").get(entries)
    if (legacy) db.exec(`ALTER TABLE ${entries} RENAME TO old_${entries}`)
    const term = db.prepare("SELECT 1 FROM sqlite_schema WHERE name='terms'").get() ? 'REFERENCES terms(term_id)' : ''
    db.exec(`CREATE TABLE IF NOT EXISTS ${entries} (
        term_id TEXT NOT NULL ${term}, id TEXT NOT NULL, revision INTEGER NOT NULL CHECK(revision > 0),
        normalized TEXT NOT NULL, ${this.fields.map(key => key+' TEXT NOT NULL').join(', ')},
        created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, PRIMARY KEY(term_id,id),
        UNIQUE(term_id,${hasCategory ? 'category,' : ''}normalized)
      ) STRICT;
      CREATE INDEX IF NOT EXISTS ${entries}_term_updated ON ${entries}(term_id, updated_at DESC);
      CREATE TABLE IF NOT EXISTS ${this.sources} (
        term_id TEXT NOT NULL, entry_id TEXT NOT NULL, position INTEGER NOT NULL CHECK(position>=0),
        book_id TEXT NOT NULL, lesson_id TEXT NOT NULL, page_id TEXT NOT NULL,
        index_sha256 TEXT, content_sha256 TEXT NOT NULL, ${this.quote} TEXT,
        PRIMARY KEY(term_id,entry_id,position),
        FOREIGN KEY(term_id,entry_id) REFERENCES ${entries}(term_id,id) ON DELETE CASCADE
      ) STRICT;`)
    if (legacy) {
      for (const row of db.prepare(`SELECT * FROM old_${entries} ORDER BY rowid`).all()) {
        const entry = this.cfg.parseEntry(JSON.parse(String(row.body)))
        if (row.id !== entry.id || row.revision !== entry.revision || row.normalized !== entry.normalized ||
          (hasCategory && row.category !== entry.category)) throw new Error('积累本条目与索引不一致')
        this.saveEntry(termId(db,String(row.owner)),entry,true)
      }
      db.exec(`DROP TABLE old_${entries}`)
    }
    const prior = db.prepare("SELECT 1 FROM pragma_table_info(?) WHERE name='owner'").get(receipts)
    if (prior) db.exec(`ALTER TABLE ${receipts} RENAME TO old_${receipts}`)
    db.exec(`CREATE TABLE IF NOT EXISTS ${receipts} (term_id TEXT NOT NULL ${term}, request_id TEXT NOT NULL,
      hash TEXT NOT NULL, result TEXT NOT NULL CHECK(json_valid(result)), PRIMARY KEY(term_id, request_id)) STRICT`)
    if (prior) {
      const insert = db.prepare(`INSERT INTO ${receipts} VALUES(?,?,?,?)`)
      for (const row of db.prepare(`SELECT * FROM old_${receipts}`).all()) {
        insert.run(termId(db,String(row.owner)),row.request_id!,row.hash!,row.result!)
      }
      db.exec(`DROP TABLE old_${receipts}`)
    }
  }

  protected decode(row: Record<string, unknown>): Entry {
    const sources = this.db.prepare(`SELECT book_id AS bookId, lesson_id AS lessonId, page_id AS pageId,
      index_sha256 AS indexSha256, content_sha256 AS contentSha256, ${this.quote}
      FROM ${this.sources} WHERE term_id=? AND entry_id=? ORDER BY position`).all(String(row.term_id),String(row.id))
      .map(source => Object.fromEntries(Object.entries(source).filter(([,value]) => value !== null)))
    const { term_id, created_at, updated_at, ...fields } = row
    return this.cfg.parseEntry({ ...fields, createdAt: created_at, updatedAt: updated_at, sources })
  }

  /** List current entries, optionally limited to one textbook, lesson, or category. */
  list(owner: string, bookId?: string, lessonId?: string, category?: string): Entry[] {
    return this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE term_id=? ORDER BY updated_at DESC, rowid DESC`).all(termId(this.db,owner))
      .map(row => this.decode(row))
      .filter(entry => (!category || entry.category === category) && (!bookId || entry.sources.some(s => s.bookId === bookId)) && (!lessonId || entry.sources.some(s => s.lessonId === lessonId)))
  }

  /** Count total saved entries for one learner owner. */
  count(owner: string): number { return Number(this.db.prepare(`SELECT COUNT(*) AS n FROM ${this.cfg.entriesTable} WHERE term_id=?`).get(termId(this.db,owner))?.n ?? 0) }

  /** Read exact entries in request order; missing or foreign entries are omitted. */
  byIds(owner: string, ids: readonly string[]): Entry[] {
    const unique = [...new Set(ids)]
    if (!unique.length) return []
    const rows = new Map(this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE term_id=? AND id IN (${unique.map(() => '?').join(',')})`).all(termId(this.db,owner), ...unique).map(row => {
      const entry = this.decode(row)
      return [entry.id, entry] as const
    }))
    return ids.flatMap(id => rows.get(id) ?? [])
  }

  /** Apply a validated notebook command atomically with an owner-scoped retry receipt. */
  command(owner: string, input: Command, now: number): Reply {
    const request = this.cfg.parseCommand(input)
    if (request.action === 'list') return { entries: this.list(owner, request.bookId, request.lessonId, request.category) } as Reply
    if (request.action === 'extract') throw new TextbookError('invalid', this.cfg.messages.extractHint)
    return runImmediateTransaction(this.db, () => {
      owner = termId(this.db, owner)
      const digest = sha256(json(request))
      const prior = this.db.prepare(`SELECT hash,result FROM ${this.cfg.receiptsTable} WHERE term_id=? AND request_id=?`).get(owner, request.requestId) as Record<string, unknown> | undefined
      if (prior) {
        if (prior.hash !== digest) throw new TextbookError('conflict', this.cfg.messages.receiptConflict)
        return JSON.parse(String(prior.result)) as Reply
      }
      let result: Reply
      if (request.action === 'add-batch') {
        const before = this.count(owner)
        const ids = request.items.map(item => this.addItem(owner, item, now).entry!.id)
        result = { entries: this.byIds(owner, [...new Set(ids)]), addedCount: this.count(owner) - before } as Reply
      } else if (request.action === 'add') result = this.addItem(owner, request, now)
      else if (request.action === 'update') result = this.updateItem(owner, request, now)
      else {
        const entry = this.loadForCas(owner, request.id, request.revision)
        this.db.prepare(`DELETE FROM ${this.cfg.entriesTable} WHERE term_id=? AND id=?`).run(owner, entry.id)
        result = { removed: entry.id } as Reply
      }
      this.db.prepare(`INSERT INTO ${this.cfg.receiptsTable} VALUES(?,?,?,?)`).run(owner, request.requestId, digest, json(result))
      return result
    })
  }

  private addItem(owner: string, item: { source: Source; category?: string | undefined } & Record<string, unknown>, now: number): Reply {
    const rawKey = String(item[this.cfg.keyField] ?? '').trim()
    if (!this.cfg.validKey(rawKey)) throw new TextbookError('invalid', this.cfg.messages.invalidKey)
    const normalized = this.cfg.normalizeKey(rawKey)
    const row = this.cfg.hasCategory
      ? this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE term_id=? AND category=? AND normalized=?`).get(owner, item.category!, normalized)
      : this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE term_id=? AND normalized=?`).get(owner, normalized)
    if (row) {
      const entry = this.decode(row as Record<string, unknown>)
      const sources = this.mergeSource(entry.sources, item.source)
      const record: Record<string, unknown> = { ...Object.fromEntries(Object.entries(entry)), sources }
      let changed = sources !== entry.sources
      for (const field of this.cfg.editableFields) {
        if (typeof item[field] === 'string' && item[field] && !record[field]) { record[field] = item[field]; changed = true }
      }
      if (changed) { record.revision = entry.revision + 1; record.updatedAt = now }
      const next = this.cfg.parseEntry(record)
      if (next.revision !== entry.revision) this.saveEntry(owner, next)
      return { entry: next } as Reply
    }
    if (this.count(owner) >= MAX_ENTRIES) throw new TextbookError('invalid', this.cfg.messages.maxEntries)
    const draft: Record<string, unknown> = {
      id: sha256(json(this.cfg.hasCategory ? [owner, item.category, normalized] : [owner, normalized])).slice(0, 40),
      revision: 1, [this.cfg.keyField]: rawKey, normalized, ...(this.cfg.hasCategory ? { category: item.category } : {}),
      sources: [item.source], createdAt: now, updatedAt: now,
    }
    for (const field of this.cfg.editableFields) draft[field] = typeof item[field] === 'string' ? item[field] : ''
    const created = this.cfg.parseEntry(draft)
    this.saveEntry(owner, created, true)
    return { entry: created } as Reply
  }

  private updateItem(owner: string, request: { id: string; revision: number; category?: string | undefined } & Record<string, unknown>, now: number): Reply {
    const entry = this.loadForCas(owner, request.id, request.revision)
    const record: Record<string, unknown> = { ...Object.fromEntries(Object.entries(entry)), revision: entry.revision + 1, updatedAt: now }
    if (this.cfg.hasCategory) {
      const nextCategory = request.category ?? entry.category!
      if (nextCategory !== entry.category && this.db.prepare(`SELECT id FROM ${this.cfg.entriesTable} WHERE term_id=? AND category=? AND normalized=? AND id<>?`).get(owner, nextCategory, entry.normalized, entry.id)) {
        throw new TextbookError('conflict', this.cfg.messages.categoryCollision ?? this.cfg.messages.revisionConflict)
      }
      record.category = nextCategory
    }
    for (const field of this.cfg.editableFields) if (request[field] !== undefined) record[field] = request[field]
    const next = this.cfg.parseEntry(record)
    this.saveEntry(owner, next)
    return { entry: next } as Reply
  }

  private mergeSource(sources: Source[], incoming: Source): Source[] {
    if (sources.some(item => sameSource(item, incoming))) return sources
    if (sources.length >= 20) {
      if (this.cfg.maxSourcesMessage) throw new TextbookError('invalid', this.cfg.maxSourcesMessage)
      return [...sources, incoming].slice(-20)
    }
    return [...sources, incoming]
  }

  private loadForCas(owner: string, id: string, revision: number): Entry {
    const row = this.db.prepare(`SELECT * FROM ${this.cfg.entriesTable} WHERE term_id=? AND id=?`).get(owner, id) as Record<string, unknown> | undefined
    if (!row) throw new TextbookError('missing', this.cfg.messages.missing)
    const entry = this.decode(row)
    if (entry.revision !== revision) throw new TextbookError('conflict', this.cfg.messages.revisionConflict)
    return entry
  }

  private saveEntry(term: string, entry: Entry, insert = false): void {
    const { entriesTable } = this.cfg
    const fields = new Map(Object.entries(entry))
    const values = this.fields.map(key => String(fields.get(key)))
    if (insert) {
      this.db.prepare(`INSERT INTO ${entriesTable}(term_id,id,revision,normalized,${this.fields.join(',')},created_at,updated_at)
        VALUES(?,?,?,?,${values.map(() => '?').join(',')},?,?)`)
        .run(term,entry.id,entry.revision,entry.normalized,...values,entry.createdAt,entry.updatedAt)
    } else {
      this.db.prepare(`UPDATE ${entriesTable} SET revision=?,${this.fields.map(key => key+'=?').join(',')},updated_at=? WHERE term_id=? AND id=?`)
        .run(entry.revision,...values,entry.updatedAt,term,entry.id)
      this.db.prepare(`DELETE FROM ${this.sources} WHERE term_id=? AND entry_id=?`).run(term,entry.id)
    }
    const add = this.db.prepare(`INSERT INTO ${this.sources} VALUES(?,?,?,?,?,?,?,?,?)`)
    for (const [position, source] of entry.sources.entries()) {
      add.run(term,entry.id,position,source.bookId,source.lessonId,source.pageId,source.indexSha256 ?? null,source.contentSha256,source[this.quote] ?? null)
    }
  }
}
