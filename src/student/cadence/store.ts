/** Additive SQLite storage for cadence review check-ins, English continuity touches, and Chinese reading logs. */
import type { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import {
  cadenceCheckInSchema,
  englishTouchSchema,
  readingEntrySchema,
  type CadenceCheckIn,
  type CadencePeriod,
  type EnglishTouch,
  type ReadingEntry,
} from './schema.ts'

/** Owner-scoped storage for cadence check-ins, English daily touches, and Chinese reading accumulation. */
export class CadenceStore {
  constructor(private readonly db: DatabaseSync) {
    db.exec(`CREATE TABLE IF NOT EXISTS study_cadence_checkins (
      owner TEXT NOT NULL,
      window_key TEXT NOT NULL,
      body TEXT NOT NULL CHECK(json_valid(body)),
      PRIMARY KEY(owner, window_key)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS study_english_touches (
      owner TEXT NOT NULL,
      touch_date TEXT NOT NULL,
      body TEXT NOT NULL CHECK(json_valid(body)),
      PRIMARY KEY(owner, touch_date)
    ) STRICT;
    CREATE TABLE IF NOT EXISTS study_reading_entries (
      id TEXT PRIMARY KEY,
      owner TEXT NOT NULL,
      read_date TEXT NOT NULL,
      source_key TEXT,
      body TEXT NOT NULL CHECK(json_valid(body))
    ) STRICT;
    CREATE INDEX IF NOT EXISTS study_reading_entries_owner_date ON study_reading_entries(owner, read_date DESC);`)
  }

  /** Read one period check-in record, returning an empty baseline when none exists yet. */
  readCheckIn(owner: string, period: CadencePeriod, windowKey: string, now = Date.now()): CadenceCheckIn {
    const row = this.db.prepare('SELECT body FROM study_cadence_checkins WHERE owner=? AND window_key=?').get(owner, `${period}:${windowKey}`)
    if (row) return cadenceCheckInSchema.parse(JSON.parse(String(row.body)))
    return { period, windowKey, completedLessonKeys: [], completedMistakeIds: [], examVersionIds: [], updatedAt: now }
  }

  private writeCheckIn(owner: string, record: CadenceCheckIn): CadenceCheckIn {
    const parsed = cadenceCheckInSchema.parse(record)
    this.db.prepare(`INSERT INTO study_cadence_checkins(owner, window_key, body) VALUES(?,?,?)
      ON CONFLICT(owner, window_key) DO UPDATE SET body=excluded.body`).run(owner, `${parsed.period}:${parsed.windowKey}`, JSON.stringify(parsed))
    return parsed
  }

  /** Toggle manual completion of one lesson or mistake item inside a specific review window. */
  setItemDone(owner: string, period: CadencePeriod, windowKey: string, itemKind: 'lesson' | 'mistake', itemKey: string, done: boolean, now = Date.now()): CadenceCheckIn {
    const current = this.readCheckIn(owner, period, windowKey, now)
    const field = itemKind === 'lesson' ? 'completedLessonKeys' : 'completedMistakeIds'
    const list = current[field]
    const next = done
      ? [...new Set([...list, itemKey])].slice(0, 200)
      : list.filter(value => value !== itemKey)
    return this.writeCheckIn(owner, { ...current, [field]: next, updatedAt: now })
  }

  /** Record a generated review exam version against a cadence window. */
  recordExamVersion(owner: string, period: CadencePeriod, windowKey: string, versionId: string, now = Date.now()): CadenceCheckIn {
    const current = this.readCheckIn(owner, period, windowKey, now)
    const examVersionIds = [...new Set([versionId, ...current.examVersionIds])].slice(0, 50)
    return this.writeCheckIn(owner, { ...current, examVersionIds, updatedAt: now })
  }

  /** List daily English continuity touch records for one owner. */
  listEnglishTouches(owner: string): EnglishTouch[] {
    const rows = this.db.prepare('SELECT body FROM study_english_touches WHERE owner=? ORDER BY touch_date DESC').all(owner)
    return rows.map(row => englishTouchSchema.parse(JSON.parse(String(row.body))))
  }

  /** Idempotently record a daily English continuity touch (e.g., casual listening or 5-minute review). */
  recordEnglishTouch(owner: string, input: { date: string; kind: EnglishTouch['kind']; note?: string; at?: number }): EnglishTouch {
    const entry = englishTouchSchema.parse({
      date: input.date,
      kind: input.kind,
      note: input.note ?? '',
      at: input.at ?? Date.now(),
    })
    this.db.prepare(`INSERT INTO study_english_touches(owner, touch_date, body) VALUES(?,?,?)
      ON CONFLICT(owner, touch_date) DO UPDATE SET body=excluded.body`).run(owner, entry.date, JSON.stringify(entry))
    return entry
  }

  /** List Chinese reading accumulation entries for one owner, newest first. */
  listReadings(owner: string): ReadingEntry[] {
    const rows = this.db.prepare('SELECT body FROM study_reading_entries WHERE owner=? ORDER BY read_date DESC, rowid DESC').all(owner)
    return rows.map(row => readingEntrySchema.parse(JSON.parse(String(row.body))))
  }

  /** Add one Chinese reading accumulation entry; deduplicates by sourceKey when marking a built-in passage read. */
  logReading(owner: string, input: Omit<ReadingEntry, 'id' | 'at'> & { at?: number }): ReadingEntry {
    const now = input.at ?? Date.now()
    if (input.sourceKey) {
      const existing = this.db.prepare('SELECT id, body FROM study_reading_entries WHERE owner=? AND source_key=?').get(owner, input.sourceKey)
      if (existing) {
        const prior = readingEntrySchema.parse(JSON.parse(String(existing.body)))
        const updated = readingEntrySchema.parse({
          ...prior,
          date: input.date,
          title: input.title,
          chars: input.chars || prior.chars,
          pages: input.pages || prior.pages,
          note: input.note || prior.note,
          at: now,
        })
        this.db.prepare('UPDATE study_reading_entries SET read_date=?, body=? WHERE id=? AND owner=?').run(updated.date, JSON.stringify(updated), prior.id, owner)
        return updated
      }
    }
    const entry = readingEntrySchema.parse({
      ...input,
      id: `read_${randomUUID().replace(/-/gu, '').slice(0, 16)}`,
      note: input.note ?? '',
      at: now,
    })
    this.db.prepare('INSERT INTO study_reading_entries(id, owner, read_date, source_key, body) VALUES(?,?,?,?,?)').run(
      entry.id, owner, entry.date, entry.sourceKey ?? null, JSON.stringify(entry),
    )
    return entry
  }

  /** Delete one Chinese reading entry owned by this learner/term. */
  removeReading(owner: string, id: string): boolean {
    return this.db.prepare('DELETE FROM study_reading_entries WHERE id=? AND owner=?').run(id, owner).changes > 0
  }
}
