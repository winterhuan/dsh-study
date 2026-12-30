/** Workspace review budget, per-request reservations and per-item scores in fixed nanodollars. */
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { z } from 'zod';
import { migrateTables } from "../shared-io.js";
export const REVIEW_MODEL = 'jev-1.14.0';
export const REVIEW_LEDGER_PATH = '.study/textbooks/.review/ledger.json';
/** 0.042 USD per million input tokens = 42 nanodollars per token at 1e9 precision. */
export const REVIEW_PRICE_NANO = 42;
export const REVIEW_RESERVE_NANO = 65_536 * REVIEW_PRICE_NANO;
const NANO_DOLLARS = 1_000_000_000;
export const REVIEW_RESERVE = REVIEW_RESERVE_NANO / NANO_DOLLARS;
export function dollarsToNano(dollars) {
    const amount = Math.round(dollars * NANO_DOLLARS);
    if (!Number.isSafeInteger(amount))
        throw new Error('Review amount exceeds safe precision.');
    return amount;
}
export const nanoToDollars = (nano) => nano / NANO_DOLLARS;
export const reviewResponseSchema = z.object({ model: z.literal(REVIEW_MODEL), usage: z.object({ input_tokens: z.number().int().min(0).max(65_536) }), answers: z.record(z.string(), z.object({ type: z.literal('noul'), noul: z.number().min(0).max(1) })) });
export const ledgerSchema = z.object({ spent: z.number().nonnegative(), requests: z.record(z.string(), z.object({ job: z.string(), state: z.enum(['pending', 'done']), response: reviewResponseSchema.optional() })) });
const schema = `CREATE TABLE IF NOT EXISTS textbook_review_budget (
  singleton INTEGER PRIMARY KEY CHECK(singleton = 1),
  occupied_nano INTEGER NOT NULL CHECK(occupied_nano >= 0),
  updated_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_review_reservations (
  reservation_id INTEGER PRIMARY KEY,
  request_hash TEXT NOT NULL CHECK(length(request_hash) = 64 AND request_hash NOT GLOB '*[^0-9a-f]*'),
  cached INTEGER NOT NULL DEFAULT 1 CHECK(cached IN (0,1)),
  job_id TEXT NOT NULL,
  state TEXT NOT NULL CHECK(state IN ('pending', 'done')),
  reserved_nano INTEGER NOT NULL CHECK(reserved_nano >= 0),
  model TEXT NOT NULL,
  input_tokens INTEGER CHECK(input_tokens IS NULL OR input_tokens BETWEEN 0 AND 65536),
  actual_nano INTEGER CHECK(actual_nano IS NULL OR actual_nano >= 0),
  response_hash TEXT CHECK(response_hash IS NULL OR (length(response_hash) = 64 AND response_hash NOT GLOB '*[^0-9a-f]*')),
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
) STRICT;
CREATE TABLE IF NOT EXISTS textbook_review_scores (
  reservation_id INTEGER NOT NULL REFERENCES textbook_review_reservations(reservation_id),
  item_key TEXT NOT NULL,
  noul REAL NOT NULL CHECK(noul >= 0 AND noul <= 1),
  PRIMARY KEY (reservation_id, item_key)
) STRICT;
CREATE UNIQUE INDEX IF NOT EXISTS textbook_review_cached ON textbook_review_reservations(request_hash) WHERE cached=1;
CREATE INDEX IF NOT EXISTS textbook_review_reservations_job ON textbook_review_reservations(job_id);`;
const responseHash = (response) => createHash('sha256').update(JSON.stringify(response)).digest('hex');
/** The cumulative occupancy already contains pending reservations, so writes replace it directly. */
export function writeReviewLedger(db, raw) {
    const ledger = ledgerSchema.parse(raw);
    migrateTables(db, () => {
        const now = Date.now();
        db.prepare(`INSERT INTO textbook_review_budget(singleton,occupied_nano,updated_at) VALUES(1,?,?)
      ON CONFLICT(singleton) DO UPDATE SET occupied_nano=excluded.occupied_nano,updated_at=excluded.updated_at`).run(dollarsToNano(ledger.spent), now);
        const existing = new Map(db.prepare(`SELECT reservation_id,request_hash,job_id,state,response_hash
      FROM textbook_review_reservations WHERE cached=1`).all().map(row => [String(row.request_hash), row]));
        const insert = db.prepare(`INSERT INTO textbook_review_reservations(request_hash,job_id,state,reserved_nano,model,input_tokens,actual_nano,response_hash,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?)`);
        const settle = db.prepare(`UPDATE textbook_review_reservations SET state='done',model=?,input_tokens=?,actual_nano=?,response_hash=?,updated_at=? WHERE reservation_id=?`);
        const retire = db.prepare('UPDATE textbook_review_reservations SET cached=0 WHERE reservation_id=?');
        const insertScore = db.prepare('INSERT INTO textbook_review_scores(reservation_id,item_key,noul) VALUES(?,?,?)');
        for (const [id, entry] of Object.entries(ledger.requests)) {
            const response = entry.response;
            const input = response?.usage.input_tokens ?? null;
            const actual = input === null ? null : input * REVIEW_PRICE_NANO;
            const hash = response ? responseHash(response) : null;
            const previous = existing.get(id);
            existing.delete(id);
            if (previous?.job_id === entry.job && previous.state === entry.state && previous.response_hash === hash)
                continue;
            let reservation;
            if (previous?.job_id === entry.job && previous.state === 'pending' && entry.state === 'done' && response) {
                reservation = previous.reservation_id;
                settle.run(response.model, input, actual, hash, now, reservation);
            }
            else {
                // A retry is a new charge. The previous unknown outcome must remain in the audit trail.
                if (previous)
                    retire.run(previous.reservation_id);
                reservation = insert.run(id, entry.job, entry.state, REVIEW_RESERVE_NANO, REVIEW_MODEL, input, actual, hash, now, now).lastInsertRowid;
            }
            if (response)
                for (const [key, answer] of Object.entries(response.answers))
                    insertScore.run(reservation, key, answer.noul);
        }
        for (const row of existing.values()) {
            if (row.state === 'pending')
                throw new Error('Cannot trim a pending review reservation.');
            retire.run(row.reservation_id);
        }
    });
}
/** Reassemble the legacy single-document projection from the split tables. */
export function readReviewLedger(db) {
    const budget = db.prepare('SELECT occupied_nano FROM textbook_review_budget WHERE singleton=1').get();
    if (!budget)
        return undefined;
    const answers = new Map();
    for (const row of db.prepare(`SELECT request_hash,item_key,noul FROM textbook_review_reservations
    CROSS JOIN textbook_review_scores s USING(reservation_id) WHERE cached=1 ORDER BY s.rowid`).all()) {
        const id = String(row.request_hash);
        let items = answers.get(id);
        if (!items) {
            items = {};
            answers.set(id, items);
        }
        items[String(row.item_key)] = { type: 'noul', noul: Number(row.noul) };
    }
    const requests = {};
    for (const row of db.prepare('SELECT request_hash,job_id,state,model,input_tokens FROM textbook_review_reservations WHERE cached=1 ORDER BY reservation_id').all()) {
        const id = String(row.request_hash);
        requests[id] = {
            job: row.job_id, state: row.state,
            ...(row.input_tokens !== null && { response: { model: row.model, usage: { input_tokens: row.input_tokens }, answers: answers.get(id) ?? {} } }),
        };
    }
    return ledgerSchema.parse({ spent: nanoToDollars(budget.occupied_nano), requests });
}
/** Migrate the legacy single-row ledger table; cumulative spend is authoritative and not re-added. */
export function ensureReviewLedger(db, readLegacyFile) {
    const exists = (name) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(name);
    migrateTables(db, () => {
        const legacy = exists('textbook_review_ledger');
        const singleAttempt = db.prepare("SELECT 1 FROM pragma_table_info('textbook_review_reservations') WHERE name='request_hash' AND pk=1").get();
        if (singleAttempt)
            db.exec(`CREATE TEMP TABLE textbook_review_legacy_scores AS SELECT * FROM textbook_review_scores ORDER BY rowid;
      CREATE TEMP TABLE textbook_review_legacy_reservations AS SELECT rowid AS old_rowid,* FROM textbook_review_reservations;
      DROP TABLE textbook_review_scores; DROP TABLE textbook_review_reservations`);
        db.exec(schema);
        if (singleAttempt) {
            db.prepare(`INSERT INTO textbook_review_reservations(reservation_id,request_hash,job_id,state,reserved_nano,model,input_tokens,actual_nano,response_hash,created_at,updated_at)
        SELECT old_rowid,request_hash,job_id,state,reserved_nano,coalesce(model,?),input_tokens,actual_nano,response_hash,created_at,updated_at
        FROM temp.textbook_review_legacy_reservations`).run(REVIEW_MODEL);
            db.exec(`INSERT INTO textbook_review_scores SELECT r.reservation_id,s.item_key,s.noul FROM temp.textbook_review_legacy_scores s
        LEFT JOIN textbook_review_reservations r USING(request_hash) ORDER BY s.rowid;
        DROP TABLE temp.textbook_review_legacy_scores; DROP TABLE temp.textbook_review_legacy_reservations`);
        }
        const occupied = db.prepare('SELECT 1 FROM textbook_review_budget WHERE singleton=1').get();
        if (!occupied && db.prepare('SELECT 1 FROM textbook_review_reservations LIMIT 1').get())
            throw new Error('Textbook review reservations have no workspace total.');
        const row = legacy && db.prepare('SELECT body FROM textbook_review_ledger WHERE singleton=1').get();
        const raw = row ? JSON.parse(String(row.body)) : !occupied ? readLegacyFile?.() : undefined;
        if (raw !== undefined) {
            const saved = ledgerSchema.parse(raw);
            saved.spent = nanoToDollars(dollarsToNano(saved.spent));
            if (!occupied)
                writeReviewLedger(db, saved);
            else if (!isDeepStrictEqual(readReviewLedger(db), saved))
                throw new Error('Conflicting textbook review ledgers.');
        }
        if ((occupied || raw !== undefined) && exists('record_revisions')) {
            db.prepare('INSERT INTO record_revisions(path,revision) VALUES(?,1) ON CONFLICT(path) DO NOTHING').run(REVIEW_LEDGER_PATH);
        }
        if (legacy)
            db.exec('DROP TABLE textbook_review_ledger');
    });
}
//# sourceMappingURL=review-ledger.js.map