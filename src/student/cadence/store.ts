/** Additive SQLite storage for daily/weekly/monthly review check-ins and generated review papers. */
import type { DatabaseSync } from 'node:sqlite'
import {
  cadenceCheckInSchema,
  type CadenceCheckIn,
  type CadencePeriod,
} from './schema.ts'

/** Owner-scoped storage for per-window review check-ins. */
export class CadenceStore {
  constructor(private readonly db: DatabaseSync) {
    db.exec(`CREATE TABLE IF NOT EXISTS study_cadence_checkins (
      owner TEXT NOT NULL,
      window_key TEXT NOT NULL,
      body TEXT NOT NULL CHECK(json_valid(body)),
      PRIMARY KEY(owner, window_key)
    ) STRICT;`)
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
}
