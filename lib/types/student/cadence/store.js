import { cadenceCheckInSchema, } from "./schema.js";
/** Owner-scoped storage for per-window review check-ins. */
export class CadenceStore {
    db;
    constructor(db) {
        this.db = db;
        db.exec(`CREATE TABLE IF NOT EXISTS study_cadence_checkins (
      owner TEXT NOT NULL,
      window_key TEXT NOT NULL,
      body TEXT NOT NULL CHECK(json_valid(body)),
      PRIMARY KEY(owner, window_key)
    ) STRICT;`);
    }
    /** Read one period check-in record, returning an empty baseline when none exists yet. */
    readCheckIn(owner, period, windowKey, now = Date.now()) {
        const row = this.db.prepare('SELECT body FROM study_cadence_checkins WHERE owner=? AND window_key=?').get(owner, `${period}:${windowKey}`);
        if (row)
            return cadenceCheckInSchema.parse(JSON.parse(String(row.body)));
        return { period, windowKey, completedLessonKeys: [], completedMistakeIds: [], examVersionIds: [], updatedAt: now };
    }
    writeCheckIn(owner, record) {
        const parsed = cadenceCheckInSchema.parse(record);
        this.db.prepare(`INSERT INTO study_cadence_checkins(owner, window_key, body) VALUES(?,?,?)
      ON CONFLICT(owner, window_key) DO UPDATE SET body=excluded.body`).run(owner, `${parsed.period}:${parsed.windowKey}`, JSON.stringify(parsed));
        return parsed;
    }
    /** Toggle manual completion of one lesson or mistake item inside a specific review window. */
    setItemDone(owner, period, windowKey, itemKind, itemKey, done, now = Date.now()) {
        const current = this.readCheckIn(owner, period, windowKey, now);
        const field = itemKind === 'lesson' ? 'completedLessonKeys' : 'completedMistakeIds';
        const list = current[field];
        const next = done
            ? [...new Set([...list, itemKey])].slice(0, 200)
            : list.filter(value => value !== itemKey);
        return this.writeCheckIn(owner, { ...current, [field]: next, updatedAt: now });
    }
    /** Record a generated review exam version against a cadence window. */
    recordExamVersion(owner, period, windowKey, versionId, now = Date.now()) {
        const current = this.readCheckIn(owner, period, windowKey, now);
        const examVersionIds = [...new Set([versionId, ...current.examVersionIds])].slice(0, 50);
        return this.writeCheckIn(owner, { ...current, examVersionIds, updatedAt: now });
    }
}
//# sourceMappingURL=store.js.map