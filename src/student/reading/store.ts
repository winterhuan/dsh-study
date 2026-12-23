/** Additive SQLite storage for the extracurricular reading shelf (paper books) and private imported passage library. */
import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import {
  readingPassageSchema,
  shelfBookSchema,
  type ReadingGenre,
  type ReadingPassage,
  type ShelfBook,
} from './schema.ts'
import type { ParsedImportPassage } from './parse.ts'

/** Owner-scoped storage for physical reading shelf books and private electronic reading passages. */
export class ReadingStore {
  constructor(private readonly db: DatabaseSync) {
    db.exec(`CREATE TABLE IF NOT EXISTS study_reading_books (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      body TEXT NOT NULL CHECK(json_valid(body))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS study_reading_books_owner ON study_reading_books(owner);
    CREATE TABLE IF NOT EXISTS study_reading_passages (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      body TEXT NOT NULL CHECK(json_valid(body))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS study_reading_passages_owner ON study_reading_passages(owner);`)
  }

  /** List all books on the learner's extracurricular reading shelf, reading first then most recently updated. */
  listBooks(owner: string): ShelfBook[] {
    const rows = this.db.prepare('SELECT body FROM study_reading_books WHERE owner=? ORDER BY rowid DESC').all(owner)
    return rows
      .map(r => shelfBookSchema.parse(JSON.parse(String(r.body))))
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'reading' ? -1 : 1
        return b.updatedAt - a.updatedAt
      })
  }

  /** Add a book to the reading shelf (deduplicating by catalogId or exact title). */
  addBook(owner: string, input: { title: string; author?: string; genre: ReadingGenre; totalPages: number; currentPage?: number; catalogId?: string; note?: string; now?: number }): ShelfBook {
    const now = input.now ?? Date.now()
    const existing = this.listBooks(owner).find(b =>
      (input.catalogId && b.catalogId === input.catalogId)
      || b.title.trim().toLowerCase() === input.title.trim().toLowerCase(),
    )
    if (existing) return existing
    const currentPage = Math.min(input.totalPages, Math.max(0, input.currentPage ?? 0))
    const finished = currentPage >= input.totalPages
    const book = shelfBookSchema.parse({
      id: `rbook_${randomUUID().replace(/-/gu, '').slice(0, 14)}`,
      title: input.title,
      author: input.author ?? '',
      genre: input.genre,
      totalPages: input.totalPages,
      currentPage,
      charsPerPage: 220,
      status: finished ? 'finished' : 'reading',
      ...(input.catalogId ? { catalogId: input.catalogId } : {}),
      note: input.note ?? '',
      startedAt: now,
      finishedAt: finished ? now : null,
      updatedAt: now,
    })
    this.db.prepare('INSERT INTO study_reading_books(id, owner, body) VALUES(?,?,?)').run(book.id, owner, JSON.stringify(book))
    return book
  }

  /** Update reading progress on one shelf book and return both the updated book and delta pages read. */
  updateBookProgress(owner: string, id: string, currentPage: number, note?: string, now = Date.now()): { book: ShelfBook; deltaPages: number } {
    const row = this.db.prepare('SELECT body FROM study_reading_books WHERE id=? AND owner=?').get(id, owner)
    if (!row) throw new Error('找不到书架上的这本书')
    const prior = shelfBookSchema.parse(JSON.parse(String(row.body)))
    const clamped = Math.min(prior.totalPages, Math.max(0, currentPage))
    const deltaPages = Math.max(0, clamped - prior.currentPage)
    const finished = clamped >= prior.totalPages
    const next = shelfBookSchema.parse({
      ...prior,
      currentPage: clamped,
      status: finished ? 'finished' : 'reading',
      finishedAt: finished ? (prior.finishedAt ?? now) : null,
      note: note !== undefined ? note : prior.note,
      updatedAt: now,
    })
    this.db.prepare('UPDATE study_reading_books SET body=? WHERE id=? AND owner=?').run(JSON.stringify(next), next.id, owner)
    return { book: next, deltaPages }
  }

  /** Remove one book from the reading shelf. */
  removeBook(owner: string, id: string): boolean {
    return this.db.prepare('DELETE FROM study_reading_books WHERE id=? AND owner=?').run(id, owner).changes > 0
  }

  /** List all imported/pasted passages in the learner's private reading library, newest first. */
  listPassages(owner: string): ReadingPassage[] {
    const rows = this.db.prepare('SELECT body FROM study_reading_passages WHERE owner=? ORDER BY rowid DESC').all(owner)
    return rows
      .map(r => readingPassageSchema.parse(JSON.parse(String(r.body))))
      .sort((a, b) => b.createdAt - a.createdAt)
  }

  /** Lightweight passage metadata for profile and cadence summaries without reading full passage bodies. */
  listPassageMeta(owner: string): Array<Pick<ReadingPassage, 'id' | 'genre' | 'readCount'>> {
    const rows = this.db.prepare(`SELECT id, json_extract(body, '$.genre') AS genre, json_extract(body, '$.readCount') AS read_count FROM study_reading_passages WHERE owner=? ORDER BY rowid DESC`).all(owner)
    return rows.map(row => ({
      id: String(row.id),
      genre: (String(row.genre ?? 'story') as ReadingGenre),
      readCount: Number(row.read_count ?? 0),
    }))
  }

  /** Import one or more parsed passages, deduplicating identical title+content pairs. */
  importPassages(owner: string, genre: ReadingGenre, items: readonly ParsedImportPassage[], now = Date.now()): ReadingPassage[] {
    const existing = this.listPassages(owner)
    const existingKeys = new Set(existing.map(p => `${p.title}::${p.content.slice(0, 120)}`))
    const added: ReadingPassage[] = []
    for (const item of items) {
      const dedupKey = `${item.title}::${item.content.slice(0, 120)}`
      if (existingKeys.has(dedupKey)) continue
      existingKeys.add(dedupKey)
      const passage = readingPassageSchema.parse({
        id: `rpas_${randomUUID().replace(/-/gu, '').slice(0, 14)}`,
        title: item.title,
        author: '',
        genre,
        sourceLabel: item.sourceLabel,
        content: item.content,
        chars: item.chars,
        readCount: 0,
        lastReadAt: null,
        createdAt: now,
        updatedAt: now,
      })
      this.db.prepare('INSERT INTO study_reading_passages(id, owner, body) VALUES(?,?,?)').run(passage.id, owner, JSON.stringify(passage))
      added.push(passage)
    }
    return added
  }

  /** Increment read count for one private reading library passage. */
  markPassageRead(owner: string, id: string, now = Date.now()): ReadingPassage {
    const row = this.db.prepare('SELECT body FROM study_reading_passages WHERE id=? AND owner=?').get(id, owner)
    if (!row) throw new Error('找不到这篇课外阅读短文')
    const prior = readingPassageSchema.parse(JSON.parse(String(row.body)))
    const next = readingPassageSchema.parse({
      ...prior,
      readCount: prior.readCount + 1,
      lastReadAt: now,
      updatedAt: now,
    })
    this.db.prepare('UPDATE study_reading_passages SET body=? WHERE id=? AND owner=?').run(JSON.stringify(next), next.id, owner)
    return next
  }

  /** Delete one private reading library passage. */
  removePassage(owner: string, id: string): boolean {
    return this.db.prepare('DELETE FROM study_reading_passages WHERE id=? AND owner=?').run(id, owner).changes > 0
  }
}
