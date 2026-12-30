import { z } from 'zod';
import { SessionId } from '@deepseek-ai/dsh-session';
import { createHash } from 'node:crypto';
import { termId } from "../records/identity.js";
import { migrateTables } from "../shared-io.js";
import { rewardCommandSchema, rewardSettingsSchema, REWARD_THEME_ITEM_IDS, } from "./schema.js";
import { rewardKind, rewardQuestion } from "./derive.js";
const schema = `CREATE TABLE IF NOT EXISTS reward_settings (
  term_id TEXT PRIMARY KEY REFERENCES terms(term_id),
  theme TEXT CHECK(theme IS NULL OR theme IN ('ocean','forest','space')),
  started_at INTEGER,
  agreement_title TEXT,
  agreement_start_seq INTEGER CHECK(agreement_start_seq IS NULL OR agreement_start_seq >= 0),
  fulfilled_at INTEGER,
  revision INTEGER NOT NULL DEFAULT 0 CHECK(revision >= 0),
  CHECK((agreement_title IS NULL) = (agreement_start_seq IS NULL)),
  CHECK(agreement_title IS NOT NULL OR fulfilled_at IS NULL)
) STRICT;
CREATE TABLE IF NOT EXISTS reward_receipts (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  seq INTEGER NOT NULL CHECK(seq > 0),
  evidence_id TEXT NOT NULL,
  question_key TEXT NOT NULL,
  session_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('try','progress','remember')),
  claimed_at INTEGER NOT NULL,
  PRIMARY KEY(term_id, seq),
  UNIQUE(term_id, evidence_id),
  UNIQUE(term_id, question_key)
) STRICT;
CREATE TABLE IF NOT EXISTS reward_placements (
  term_id TEXT NOT NULL REFERENCES terms(term_id),
  theme TEXT NOT NULL CHECK(theme IN ('ocean','forest','space')),
  item_id TEXT NOT NULL,
  slot INTEGER NOT NULL CHECK(slot BETWEEN 0 AND 7),
  facing INTEGER NOT NULL CHECK(facing BETWEEN 0 AND 3),
  PRIMARY KEY(term_id, theme, item_id),
  UNIQUE(term_id, theme, slot)
) STRICT;`;
const legacyReceiptSchema = z.object({
    evidenceId: z.string(),
    sessionId: z.string(),
    kind: z.enum(['try', 'progress', 'remember']),
    at: z.number(),
    step: z.number().int().positive(),
});
const tableExists = (db, table) => !!db.prepare("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?").get(table);
const tableColumns = (db, table) => db.prepare(`PRAGMA table_info(${table})`).all().map(row => String(row.name));
/** SQLite-backed reward preferences, evidence receipts, and diorama placements. */
export class LearningRewardStore {
    db;
    constructor(db) {
        this.db = db;
        migrateTables(this.db, () => this.ensure());
    }
    /** Create relational tables and migrate legacy owner/body rows in one idempotent step. */
    ensure() {
        if (tableExists(this.db, 'learning_rewards') && tableColumns(this.db, 'learning_rewards').includes('body')) {
            this.db.exec('ALTER TABLE learning_rewards RENAME TO legacy_learning_rewards');
        }
        if (tableExists(this.db, 'learning_reward_receipts') && tableColumns(this.db, 'learning_reward_receipts').includes('body')) {
            this.db.exec('ALTER TABLE learning_reward_receipts RENAME TO legacy_learning_reward_receipts');
        }
        this.db.exec(schema);
        if (tableExists(this.db, 'legacy_learning_rewards')) {
            this.migrateSettings();
            this.db.exec('DROP TABLE legacy_learning_rewards');
        }
        if (tableExists(this.db, 'legacy_learning_reward_receipts')) {
            this.migrateReceipts();
            this.db.exec('DROP TABLE legacy_learning_reward_receipts');
        }
    }
    migrateSettings() {
        const insertSettings = this.db.prepare(`INSERT INTO reward_settings(term_id,theme,started_at,agreement_title,agreement_start_seq,fulfilled_at,revision)
      VALUES(?,?,?,?,?,?,?)`);
        const insertPlacement = this.db.prepare('INSERT INTO reward_placements(term_id,theme,item_id,slot,facing) VALUES(?,?,?,?,?)');
        for (const row of this.db.prepare('SELECT owner,body FROM legacy_learning_rewards ORDER BY rowid').all()) {
            const settings = rewardSettingsSchema.parse(JSON.parse(String(row.body)));
            const term = termId(this.db, String(row.owner));
            const agreement = settings.agreement;
            insertSettings.run(term, settings.theme, settings.startedAt, agreement ? agreement.title : null, agreement ? agreement.start : null, agreement ? agreement.fulfilledAt : null, settings.revision);
            for (const [theme, items] of Object.entries(settings.diorama ?? {})) {
                for (const [itemId, placement] of Object.entries(items ?? {})) {
                    insertPlacement.run(term, theme, itemId, placement.slot, placement.facing);
                }
            }
        }
    }
    migrateReceipts() {
        const insert = this.db.prepare(`INSERT INTO reward_receipts(term_id,seq,evidence_id,question_key,session_id,kind,claimed_at)
      VALUES(?,?,?,?,?,?,?)`);
        for (const row of this.db.prepare('SELECT owner,question,body FROM legacy_learning_reward_receipts ORDER BY rowid').all()) {
            const receipt = legacyReceiptSchema.parse(JSON.parse(String(row.body)));
            insert.run(termId(this.db, String(row.owner)), receipt.step, receipt.evidenceId, String(row.question), receipt.sessionId, receipt.kind, receipt.at);
        }
    }
    readSettings(term) {
        const row = this.db.prepare(`SELECT theme,started_at,agreement_title,agreement_start_seq,fulfilled_at,revision
      FROM reward_settings WHERE term_id=?`).get(term);
        const placements = this.db.prepare('SELECT theme,item_id,slot,facing FROM reward_placements WHERE term_id=? ORDER BY rowid')
            .all(term);
        const diorama = {};
        for (const placement of placements) {
            const theme = String(placement.theme);
            const items = diorama[theme] ?? {};
            items[String(placement.item_id)] = { slot: Number(placement.slot), facing: Number(placement.facing) };
            diorama[theme] = items;
        }
        const agreement = row && row.agreement_title !== null
            ? { title: String(row.agreement_title), start: Number(row.agreement_start_seq), fulfilledAt: row.fulfilled_at === null ? null : Number(row.fulfilled_at) }
            : null;
        const value = {
            revision: row ? Number(row.revision) : 0,
            theme: row && row.theme !== null ? row.theme : null,
            startedAt: row && row.started_at !== null ? Number(row.started_at) : null,
            agreement,
        };
        if (Object.keys(diorama).length)
            value.diorama = diorama;
        return rewardSettingsSchema.parse(value);
    }
    writeSettings(term, settings) {
        const agreement = settings.agreement;
        this.db.prepare(`INSERT INTO reward_settings(term_id,theme,started_at,agreement_title,agreement_start_seq,fulfilled_at,revision)
      VALUES(?,?,?,?,?,?,?)
      ON CONFLICT(term_id) DO UPDATE SET theme=excluded.theme,started_at=excluded.started_at,
        agreement_title=excluded.agreement_title,agreement_start_seq=excluded.agreement_start_seq,
        fulfilled_at=excluded.fulfilled_at,revision=excluded.revision`)
            .run(term, settings.theme, settings.startedAt, agreement ? agreement.title : null, agreement ? agreement.start : null, agreement ? agreement.fulfilledAt : null, settings.revision);
    }
    /** Only currently unlocked placements are shown; locked legacy placements stay stored but hidden. */
    visibleSettings(settings, visibleCount) {
        const diorama = {};
        for (const [theme, items] of Object.entries(settings.diorama ?? {})) {
            const ids = REWARD_THEME_ITEM_IDS[theme];
            if (!ids || !items)
                continue;
            const unlocked = Math.min(ids.length, Math.floor(visibleCount / 5) + 1);
            const visible = {};
            for (const [itemId, placement] of Object.entries(items)) {
                const index = ids.indexOf(itemId);
                if (index >= 0 && index < unlocked)
                    visible[itemId] = placement;
            }
            if (Object.keys(visible).length)
                diorama[theme] = visible;
        }
        const value = {
            revision: settings.revision,
            theme: settings.theme,
            startedAt: settings.startedAt,
            agreement: settings.agreement ? { ...settings.agreement } : null,
        };
        if (Object.keys(diorama).length)
            value.diorama = diorama;
        return rewardSettingsSchema.parse(value);
    }
    ledger(term) {
        const rows = this.db.prepare('SELECT seq,evidence_id,question_key,session_id,kind,claimed_at FROM reward_receipts WHERE term_id=? ORDER BY seq')
            .all(term);
        return rows.map(row => ({
            questionKey: String(row.question_key),
            receipt: {
                evidenceId: String(row.evidence_id),
                sessionId: SessionId(String(row.session_id)),
                kind: row.kind,
                at: Number(row.claimed_at),
                step: Number(row.seq),
            },
        }));
    }
    hash(row) {
        const key = rewardQuestion(row);
        return key ? createHash('sha256').update(key).digest('hex') : null;
    }
    eligible(settings, row, now) {
        return settings.startedAt !== null && row.at !== null && row.at > settings.startedAt && row.at <= now && !!row.feedback.trim() && this.hash(row) !== null;
    }
    view(owner, evidence, allows, now, offset = 0) {
        const term = termId(this.db, owner);
        const settings = this.readSettings(term), ledger = this.ledger(term), claimed = new Set(ledger.map(row => row.questionKey));
        const visible = ledger.filter(row => allows(row.receipt.sessionId));
        const pending = evidence.filter(row => {
            const key = this.hash(row);
            if (!allows(row.sessionId) || !key || claimed.has(key) || !this.eligible(settings, row, now))
                return false;
            claimed.add(key);
            return true;
        });
        const evidenceById = new Map(evidence.map(item => [item.id, item]));
        const agreement = settings.agreement;
        return {
            settings: this.visibleSettings(settings, visible.length),
            count: visible.length,
            receipts: visible.map((row, index) => ({
                ...row.receipt,
                step: index + 1,
                question: evidenceById.get(row.receipt.evidenceId)?.question.slice(0, 160) ?? null,
            })).reverse().slice(offset, offset + 20),
            total: visible.length,
            offset,
            pending: pending.slice(0, 10),
            pendingTotal: pending.length,
            agreementProgress: agreement ? Math.min(5, visible.filter(row => row.receipt.step > agreement.start).length) : 0,
        };
    }
    /** Re-read settings and deduplication keys under one write lock; failure leaves all tables unchanged. */
    command(owner, raw, evidence, allows, now) {
        const command = rewardCommandSchema.parse(raw);
        let result = { receipt: null, added: false };
        migrateTables(this.db, () => {
            const term = termId(this.db, owner);
            const settings = this.readSettings(term), ledger = this.ledger(term);
            let receipt = null, added = false;
            if (command.action === 'claim') {
                const prior = ledger.find(row => row.receipt.evidenceId === command.evidenceId);
                if (prior && allows(prior.receipt.sessionId))
                    receipt = prior.receipt;
                else {
                    const row = evidence.find(item => item.id === command.evidenceId && allows(item.sessionId));
                    if (!row || !this.eligible(settings, row, now))
                        throw new Error('这次作答暂不能记录成长，请先完成新题并查看反馈');
                    const question = this.hash(row), duplicate = ledger.find(item => item.questionKey === question);
                    if (duplicate) {
                        if (!allows(duplicate.receipt.sessionId))
                            throw new Error('这道题已经记录过成长印记');
                        receipt = duplicate.receipt;
                    }
                    else {
                        const seq = ledger.reduce((max, item) => Math.max(max, item.receipt.step), 0) + 1;
                        receipt = { evidenceId: row.id, sessionId: row.sessionId, kind: rewardKind(row, evidence), at: now, step: seq };
                        this.db.prepare(`INSERT INTO reward_receipts(term_id,seq,evidence_id,question_key,session_id,kind,claimed_at)
              VALUES(?,?,?,?,?,?,?)`).run(term, seq, row.id, question, String(row.sessionId), receipt.kind, now);
                        added = true;
                    }
                }
            }
            else {
                if (command.revision !== settings.revision)
                    throw new Error('成长探险册已更新，请刷新后核对再保存');
                if (command.action === 'diorama') {
                    if (!settings.theme || settings.theme !== command.theme)
                        throw new Error('只能摆放当前已选主题的收藏品');
                    const ids = REWARD_THEME_ITEM_IDS[command.theme];
                    const visibleCount = ledger.filter(row => allows(row.receipt.sessionId)).length;
                    const unlocked = Math.min(ids.length, Math.floor(visibleCount / 5) + 1), slots = new Set();
                    for (const [itemId, placement] of Object.entries(command.placements)) {
                        const itemIndex = ids.indexOf(itemId);
                        if (itemIndex < 0)
                            throw new Error('收藏品不属于当前主题');
                        if (itemIndex >= unlocked)
                            throw new Error('这件收藏品还未解锁');
                        if (slots.has(placement.slot))
                            throw new Error('同一个生态箱槽位不能摆放两件收藏品');
                        slots.add(placement.slot);
                    }
                    const visibleItems = new Set(ids.slice(0, unlocked));
                    const existing = this.db.prepare('SELECT item_id,slot FROM reward_placements WHERE term_id=? AND theme=?')
                        .all(term, command.theme);
                    for (const row of existing) {
                        if (!visibleItems.has(String(row.item_id)) && slots.has(Number(row.slot)))
                            throw new Error('成长探险册已更新，请刷新后核对再保存');
                    }
                    const remove = this.db.prepare('DELETE FROM reward_placements WHERE term_id=? AND theme=? AND item_id=?');
                    for (const row of existing)
                        if (visibleItems.has(String(row.item_id)))
                            remove.run(term, command.theme, String(row.item_id));
                    const insert = this.db.prepare('INSERT INTO reward_placements(term_id,theme,item_id,slot,facing) VALUES(?,?,?,?,?)');
                    for (const [itemId, placement] of Object.entries(command.placements))
                        insert.run(term, command.theme, itemId, placement.slot, placement.facing);
                    settings.revision++;
                    this.writeSettings(term, settings);
                }
                else if (command.action === 'theme') {
                    settings.theme = command.theme;
                    settings.startedAt ??= now;
                    settings.revision++;
                    this.writeSettings(term, settings);
                }
                else {
                    if (!settings.theme)
                        throw new Error('请先选择探险主题');
                    if (command.action === 'agreement') {
                        const maxSeq = ledger.reduce((max, item) => Math.max(max, item.receipt.step), 0);
                        settings.agreement = { title: command.title, start: maxSeq, fulfilledAt: null };
                    }
                    else {
                        const agreement = settings.agreement;
                        const progress = agreement ? ledger.filter(row => row.receipt.step > agreement.start && allows(row.receipt.sessionId)).length : 0;
                        if (!agreement || progress < 5)
                            throw new Error('约定还在积累中，完成五个新目标后再一起安排');
                        agreement.fulfilledAt ??= now;
                    }
                    settings.revision++;
                    this.writeSettings(term, settings);
                }
            }
            if (receipt) {
                const rank = this.ledger(term).filter(row => row.receipt.step <= receipt.step && allows(row.receipt.sessionId)).length;
                receipt = { ...receipt, step: rank };
            }
            result = { receipt, added };
        });
        return result;
    }
}
//# sourceMappingURL=store.js.map