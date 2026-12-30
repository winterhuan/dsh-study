import { randomUUID } from 'node:crypto';
import { termId } from "../records/identity.js";
import { migrateTables } from "../shared-io.js";
import { englishTouchSchema, readingEntrySchema, } from "./schema.js";
const schema = `CREATE TABLE IF NOT EXISTS cadence_lessons (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  period TEXT NOT NULL CHECK(period IN ('daily','weekly','monthly')),
  window_start TEXT NOT NULL CHECK(length(window_start)=10 AND date(window_start) IS window_start),
  lesson_id TEXT NOT NULL,
  completed_at INTEGER,
  PRIMARY KEY(term_id, period, window_start, lesson_id),
  CHECK(period <> 'weekly' OR strftime('%w', window_start) IS '1'),
  CHECK(period <> 'monthly' OR substr(window_start, 9) = '01')
) STRICT;
CREATE TABLE IF NOT EXISTS cadence_mistakes (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  period TEXT NOT NULL CHECK(period IN ('daily','weekly','monthly')),
  window_start TEXT NOT NULL CHECK(length(window_start)=10 AND date(window_start) IS window_start),
  mistake_id TEXT NOT NULL,
  completed_at INTEGER,
  PRIMARY KEY(term_id, period, window_start, mistake_id),
  CHECK(period <> 'weekly' OR strftime('%w', window_start) IS '1'),
  CHECK(period <> 'monthly' OR substr(window_start, 9) = '01')
) STRICT;
CREATE TABLE IF NOT EXISTS cadence_papers (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  period TEXT NOT NULL CHECK(period IN ('daily','weekly','monthly')),
  window_start TEXT NOT NULL CHECK(length(window_start)=10 AND date(window_start) IS window_start),
  paper_id TEXT NOT NULL,
  position INTEGER NOT NULL CHECK(position >= 0),
  PRIMARY KEY(term_id, period, window_start, paper_id),
  UNIQUE(term_id, period, window_start, position),
  CHECK(period <> 'weekly' OR strftime('%w', window_start) IS '1'),
  CHECK(period <> 'monthly' OR substr(window_start, 9) = '01')
) STRICT;
CREATE TABLE IF NOT EXISTS english_touches (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  touch_date TEXT NOT NULL CHECK(length(touch_date)=10 AND date(touch_date) IS touch_date),
  kind TEXT NOT NULL CHECK(kind IN ('listening','reading','vocab')),
  note TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY(term_id, touch_date)
) STRICT;
CREATE TABLE IF NOT EXISTS reading_entries (
  id TEXT PRIMARY KEY,
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  read_date TEXT NOT NULL CHECK(length(read_date)=10 AND date(read_date) IS read_date),
  title TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('workbook','book','story','poem','science')),
  chars INTEGER NOT NULL CHECK(chars >= 0),
  pages INTEGER NOT NULL CHECK(pages >= 0),
  source_key TEXT,
  content TEXT,
  note TEXT NOT NULL,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS reading_entries_term_date ON reading_entries(term_id, read_date DESC);
CREATE UNIQUE INDEX IF NOT EXISTS reading_entries_source_key ON reading_entries(term_id, source_key) WHERE source_key IS NOT NULL;`;
const DAY = 86_400_000;
const pad2 = (value) => String(value).padStart(2, '0');
const isoDate = (date) => `${date.getUTCFullYear()}-${pad2(date.getUTCMonth() + 1)}-${pad2(date.getUTCDate())}`;
/** Convert a Host window key into its local calendar start without consulting the migration day. */
function windowStartOf(period, windowKey) {
    if (period === 'daily')
        return windowKey;
    if (period === 'monthly')
        return `${windowKey}-01`;
    const match = /^(\d{4})-W(\d{2})$/u.exec(windowKey);
    if (!match)
        throw new Error('Invalid cadence window key');
    const year = Number(match[1]), week = Number(match[2]);
    const januaryFourth = new Date(Date.UTC(year, 0, 4));
    const mondayOfWeekOne = new Date(Date.UTC(year, 0, 4 - ((januaryFourth.getUTCDay() || 7) - 1)));
    return isoDate(new Date(mondayOfWeekOne.getTime() + (week - 1) * 7 * DAY));
}
const tableExists = (db, table) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table);
const tableColumns = (db, table) => db.prepare(`PRAGMA table_info(${table})`).all().map(row => String(row.name));
const isPeriod = (value) => value === 'daily' || value === 'weekly' || value === 'monthly';
function transaction(db, fn) {
    let result;
    migrateTables(db, () => { result = fn(); });
    return result;
}
/** Read legacy check-in JSON without applying the old 200/50 truncation limits. */
function legacyCheckIn(raw) {
    const value = JSON.parse(raw);
    if (!value || typeof value !== 'object' || !isPeriod(value.period) || typeof value.windowKey !== 'string' ||
        !Array.isArray(value.completedLessonKeys) || !Array.isArray(value.completedMistakeIds) || !Array.isArray(value.examVersionIds)) {
        throw new Error('Invalid legacy cadence check-in');
    }
    return {
        period: value.period, windowKey: value.windowKey,
        completedLessonKeys: value.completedLessonKeys.map(String), completedMistakeIds: value.completedMistakeIds.map(String),
        examVersionIds: value.examVersionIds.map(String), updatedAt: Number(value.updatedAt),
    };
}
/** Owner-scoped relational storage for cadence check-ins, English daily touches, and Chinese reading accumulation. */
export class CadenceStore {
    db;
    constructor(db) {
        this.db = db;
        transaction(db, () => this.ensure());
    }
    ensure() {
        this.db.exec(schema);
        if (tableExists(this.db, 'study_cadence_checkins') && tableColumns(this.db, 'study_cadence_checkins').includes('body')) {
            this.migrateCheckIns();
            this.db.exec('DROP TABLE study_cadence_checkins');
        }
        if (tableExists(this.db, 'study_english_touches') && tableColumns(this.db, 'study_english_touches').includes('body')) {
            this.migrateEnglishTouches();
            this.db.exec('DROP TABLE study_english_touches');
        }
        if (tableExists(this.db, 'study_reading_entries') && tableColumns(this.db, 'study_reading_entries').includes('body')) {
            this.migrateReadings();
            this.db.exec('DROP TABLE study_reading_entries');
        }
    }
    migrateCheckIns() {
        const insertLesson = this.db.prepare('INSERT OR IGNORE INTO cadence_lessons(term_id,period,window_start,lesson_id,completed_at) VALUES(?,?,?,?,NULL)');
        const insertMistake = this.db.prepare('INSERT OR IGNORE INTO cadence_mistakes(term_id,period,window_start,mistake_id,completed_at) VALUES(?,?,?,?,NULL)');
        const insertPaper = this.db.prepare('INSERT INTO cadence_papers(term_id,period,window_start,paper_id,position) VALUES(?,?,?,?,?)');
        for (const row of this.db.prepare('SELECT owner,body FROM study_cadence_checkins ORDER BY rowid').all()) {
            const checkIn = legacyCheckIn(String(row.body));
            const term = termId(this.db, String(row.owner));
            const windowStart = windowStartOf(checkIn.period, checkIn.windowKey);
            for (const lessonId of new Set(checkIn.completedLessonKeys))
                insertLesson.run(term, checkIn.period, windowStart, lessonId);
            for (const mistakeId of new Set(checkIn.completedMistakeIds))
                insertMistake.run(term, checkIn.period, windowStart, mistakeId);
            const resolve = this.db.prepare("SELECT 1 FROM sqlite_schema WHERE name='paper_version_aliases'").get()
                ? this.db.prepare('SELECT paper_id FROM paper_version_aliases WHERE version_id=?') : undefined;
            const papers = [...new Set(checkIn.examVersionIds.map(id => String(resolve?.get(id)?.paper_id ?? id)))];
            papers.forEach((paperId, index) => insertPaper.run(term, checkIn.period, windowStart, paperId, index));
        }
    }
    migrateEnglishTouches() {
        const insert = this.db.prepare('INSERT OR REPLACE INTO english_touches(term_id,touch_date,kind,note,at) VALUES(?,?,?,?,?)');
        for (const row of this.db.prepare('SELECT owner,body FROM study_english_touches ORDER BY rowid').all()) {
            const touch = englishTouchSchema.parse(JSON.parse(String(row.body)));
            insert.run(termId(this.db, String(row.owner)), touch.date, touch.kind, touch.note, touch.at);
        }
    }
    migrateReadings() {
        const insert = this.db.prepare(`INSERT OR IGNORE INTO reading_entries(id,term_id,read_date,title,category,chars,pages,source_key,content,note,created_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?)`);
        for (const row of this.db.prepare('SELECT owner,body FROM study_reading_entries ORDER BY rowid').all()) {
            const entry = readingEntrySchema.parse(JSON.parse(String(row.body)));
            insert.run(entry.id, termId(this.db, String(row.owner)), entry.date, entry.title, entry.category, entry.chars, entry.pages, entry.sourceKey ?? null, entry.content ?? null, entry.note, entry.at);
        }
    }
    /** Read one period check-in record, returning an empty baseline when none exists yet. */
    readCheckIn(owner, period, windowKey, now = Date.now()) {
        const term = termId(this.db, owner);
        const windowStart = windowStartOf(period, windowKey);
        const lessons = this.db.prepare('SELECT lesson_id,completed_at FROM cadence_lessons WHERE term_id=? AND period=? AND window_start=? ORDER BY rowid')
            .all(term, period, windowStart);
        const mistakes = this.db.prepare('SELECT mistake_id,completed_at FROM cadence_mistakes WHERE term_id=? AND period=? AND window_start=? ORDER BY rowid')
            .all(term, period, windowStart);
        const papers = this.db.prepare('SELECT paper_id FROM cadence_papers WHERE term_id=? AND period=? AND window_start=? ORDER BY position')
            .all(term, period, windowStart);
        let updatedAt = 0;
        for (const row of [...lessons, ...mistakes])
            if (row.completed_at !== null)
                updatedAt = Math.max(updatedAt, Number(row.completed_at));
        return {
            period, windowKey, completedLessonKeys: lessons.map(row => String(row.lesson_id)),
            completedMistakeIds: mistakes.map(row => String(row.mistake_id)), examVersionIds: papers.map(row => String(row.paper_id)),
            updatedAt: updatedAt || now,
        };
    }
    /** Toggle manual completion of one lesson or mistake item inside a specific review window without truncation. */
    setItemDone(owner, period, windowKey, itemKind, itemKey, done, now = Date.now()) {
        const term = termId(this.db, owner), windowStart = windowStartOf(period, windowKey);
        transaction(this.db, () => {
            const table = itemKind === 'lesson' ? 'cadence_lessons' : 'cadence_mistakes';
            const column = itemKind === 'lesson' ? 'lesson_id' : 'mistake_id';
            if (done) {
                this.db.prepare(`INSERT INTO ${table}(term_id,period,window_start,${column},completed_at) VALUES(?,?,?,?,?)
          ON CONFLICT(term_id,period,window_start,${column}) DO UPDATE SET completed_at=COALESCE(${table}.completed_at,excluded.completed_at)`)
                    .run(term, period, windowStart, itemKey, now);
            }
            else {
                this.db.prepare(`DELETE FROM ${table} WHERE term_id=? AND period=? AND window_start=? AND ${column}=?`).run(term, period, windowStart, itemKey);
            }
        });
        return this.readCheckIn(owner, period, windowKey, now);
    }
    /** Record a generated review paper against a cadence window, newest first, retaining every reference. */
    recordExamVersion(owner, period, windowKey, versionId, now = Date.now()) {
        const term = termId(this.db, owner), windowStart = windowStartOf(period, windowKey);
        transaction(this.db, () => {
            const prior = this.db.prepare('SELECT paper_id FROM cadence_papers WHERE term_id=? AND period=? AND window_start=? ORDER BY position')
                .all(term, period, windowStart).map(row => String(row.paper_id));
            const papers = [versionId, ...prior.filter(id => id !== versionId)];
            this.db.prepare('DELETE FROM cadence_papers WHERE term_id=? AND period=? AND window_start=?').run(term, period, windowStart);
            const insert = this.db.prepare('INSERT INTO cadence_papers(term_id,period,window_start,paper_id,position) VALUES(?,?,?,?,?)');
            papers.forEach((paperId, index) => insert.run(term, period, windowStart, paperId, index));
        });
        return this.readCheckIn(owner, period, windowKey, now);
    }
    /** List daily English continuity touch records for one owner. */
    listEnglishTouches(owner) {
        const term = termId(this.db, owner);
        const rows = this.db.prepare('SELECT touch_date,kind,note,at FROM english_touches WHERE term_id=? ORDER BY touch_date DESC').all(term);
        return rows.map(row => englishTouchSchema.parse({ date: String(row.touch_date), kind: row.kind, note: String(row.note), at: Number(row.at) }));
    }
    /** Idempotently record a daily English continuity touch; the last touch of the day replaces earlier ones. */
    recordEnglishTouch(owner, input) {
        const entry = englishTouchSchema.parse({ date: input.date, kind: input.kind, note: input.note ?? '', at: input.at ?? Date.now() });
        const term = termId(this.db, owner);
        this.db.prepare(`INSERT INTO english_touches(term_id,touch_date,kind,note,at) VALUES(?,?,?,?,?)
      ON CONFLICT(term_id,touch_date) DO UPDATE SET kind=excluded.kind,note=excluded.note,at=excluded.at`)
            .run(term, entry.date, entry.kind, entry.note, entry.at);
        return entry;
    }
    /** List Chinese reading accumulation entries for one owner, newest first. */
    listReadings(owner) {
        const term = termId(this.db, owner);
        const rows = this.db.prepare(`SELECT id,read_date,title,category,chars,pages,source_key,content,note,created_at
      FROM reading_entries WHERE term_id=? ORDER BY read_date DESC, rowid DESC`).all(term);
        return rows.map(row => readingEntrySchema.parse({
            id: String(row.id), date: String(row.read_date), title: String(row.title), category: row.category,
            chars: Number(row.chars), pages: Number(row.pages), note: String(row.note), at: Number(row.created_at),
            ...(row.source_key !== null ? { sourceKey: String(row.source_key) } : {}),
            ...(row.content !== null ? { content: String(row.content) } : {}),
        }));
    }
    /** Add one Chinese reading accumulation entry; deduplicates by sourceKey when marking a built-in passage read. */
    logReading(owner, input) {
        const term = termId(this.db, owner), now = input.at ?? Date.now();
        return transaction(this.db, () => {
            if (input.sourceKey) {
                const existing = this.db.prepare('SELECT id,read_date,title,category,chars,pages,source_key,content,note,created_at FROM reading_entries WHERE term_id=? AND source_key=?')
                    .get(term, input.sourceKey);
                if (existing) {
                    const prior = readingEntrySchema.parse({
                        id: String(existing.id), date: String(existing.read_date), title: String(existing.title), category: existing.category,
                        chars: Number(existing.chars), pages: Number(existing.pages), note: String(existing.note), at: Number(existing.created_at),
                        ...(existing.source_key !== null ? { sourceKey: String(existing.source_key) } : {}),
                        ...(existing.content !== null ? { content: String(existing.content) } : {}),
                    });
                    const updated = readingEntrySchema.parse({
                        ...prior, date: input.date, title: input.title,
                        chars: input.chars || prior.chars, pages: input.pages || prior.pages, note: input.note || prior.note, at: now,
                    });
                    this.db.prepare('UPDATE reading_entries SET read_date=?,title=?,chars=?,pages=?,note=?,created_at=? WHERE id=? AND term_id=?')
                        .run(updated.date, updated.title, updated.chars, updated.pages, updated.note, updated.at, prior.id, term);
                    return updated;
                }
            }
            const entry = readingEntrySchema.parse({
                ...input, id: `read_${randomUUID().replace(/-/gu, '').slice(0, 16)}`, note: input.note ?? '', at: now,
            });
            this.db.prepare(`INSERT INTO reading_entries(id,term_id,read_date,title,category,chars,pages,source_key,content,note,created_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?)`).run(entry.id, term, entry.date, entry.title, entry.category, entry.chars, entry.pages, entry.sourceKey ?? null, entry.content ?? null, entry.note, entry.at);
            return entry;
        });
    }
    /** Delete one Chinese reading entry owned by this learner/term. */
    removeReading(owner, id) {
        const term = termId(this.db, owner);
        return this.db.prepare('DELETE FROM reading_entries WHERE id=? AND term_id=?').run(id, term).changes > 0;
    }
}
//# sourceMappingURL=store.js.map