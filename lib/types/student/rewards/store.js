import { z } from 'zod';
import { SessionId } from '@deepseek-ai/dsh-session';
import { createHash } from 'node:crypto';
import { rewardCommandSchema, rewardSettingsSchema, REWARD_THEME_ITEM_IDS } from "./schema.js";
import { rewardKind, rewardQuestion } from "./derive.js";
const receiptSchema = z.object({ evidenceId: z.string(), sessionId: z.string(), kind: z.enum(['try', 'progress', 'remember']), at: z.number(), step: z.number().int().positive() });
/** SQLite-backed reward preferences, evidence receipts, and diorama placements. */
export class LearningRewardStore {
    db;
    constructor(db) {
        this.db = db;
        db.exec('CREATE TABLE IF NOT EXISTS learning_rewards (owner TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT; CREATE TABLE IF NOT EXISTS learning_reward_receipts (owner TEXT NOT NULL, question TEXT NOT NULL, evidence_id TEXT NOT NULL, session_id TEXT NOT NULL, body TEXT NOT NULL, PRIMARY KEY(owner,question), UNIQUE(owner,evidence_id)) STRICT');
    }
    settings(owner) {
        const row = this.db.prepare('SELECT body FROM learning_rewards WHERE owner=?').get(owner);
        return row ? rewardSettingsSchema.parse(JSON.parse(String(row.body))) : { revision: 0, theme: null, startedAt: null, agreement: null };
    }
    ledger(owner) {
        return this.db.prepare('SELECT question,body FROM learning_reward_receipts WHERE owner=? ORDER BY rowid').all(owner).map(row => {
            const saved = receiptSchema.parse(JSON.parse(String(row.body)));
            return { question: String(row.question), receipt: { ...saved, sessionId: SessionId(saved.sessionId) } };
        });
    }
    hash(row) {
        const key = rewardQuestion(row);
        return key ? createHash('sha256').update(key).digest('hex') : null;
    }
    eligible(settings, row, now) {
        return settings.startedAt !== null && row.at !== null && row.at > settings.startedAt && row.at <= now && !!row.feedback.trim() && this.hash(row) !== null;
    }
    view(owner, evidence, allows, now, offset = 0) {
        const settings = this.settings(owner), ledger = this.ledger(owner), claimed = new Set(ledger.map(row => row.question));
        const receipts = ledger.map(row => row.receipt).filter(row => allows(row.sessionId));
        const pending = evidence.filter(row => {
            const key = this.hash(row);
            if (!allows(row.sessionId) || !key || claimed.has(key) || !this.eligible(settings, row, now))
                return false;
            claimed.add(key);
            return true;
        });
        const evidenceById = new Map(evidence.map(item => [item.id, item]));
        return { settings, count: receipts.length, receipts: receipts.map((row, index) => ({ ...row, step: index + 1, question: evidenceById.get(row.evidenceId)?.question.slice(0, 160) ?? null })).reverse().slice(offset, offset + 20), total: receipts.length, offset, pending: pending.slice(0, 10), pendingTotal: pending.length,
            agreementProgress: settings.agreement ? Math.min(5, receipts.filter(row => row.step > settings.agreement.start).length) : 0 };
    }
    /** Re-read settings and deduplication keys under one write lock; failure leaves both tables unchanged. */
    command(owner, command, evidence, allows, now) {
        command = rewardCommandSchema.parse(command);
        this.db.exec('BEGIN IMMEDIATE');
        try {
            const settings = this.settings(owner), ledger = this.ledger(owner);
            let receipt = null, added = false;
            if (command.action === 'claim') {
                const prior = ledger.find(row => row.receipt.evidenceId === command.evidenceId);
                if (prior && allows(prior.receipt.sessionId))
                    receipt = prior.receipt;
                else {
                    const row = evidence.find(item => item.id === command.evidenceId && allows(item.sessionId));
                    if (!row || !this.eligible(settings, row, now))
                        throw new Error('这次作答暂不能记录成长，请先完成新题并查看反馈');
                    const question = this.hash(row);
                    const duplicate = ledger.find(item => item.question === question);
                    if (duplicate) {
                        if (!allows(duplicate.receipt.sessionId))
                            throw new Error('这道题已经记录过成长印记');
                        receipt = duplicate.receipt;
                    }
                    else {
                        receipt = { evidenceId: row.id, sessionId: row.sessionId, kind: rewardKind(row, evidence), at: now, step: ledger.length + 1 };
                        this.db.prepare('INSERT INTO learning_reward_receipts VALUES(?,?,?,?,?)').run(owner, question, row.id, row.sessionId, JSON.stringify(receipt));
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
                    const unlocked = Math.min(ids.length, Math.floor(ledger.length / 5) + 1);
                    const slots = new Set();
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
                    settings.diorama = { ...settings.diorama, [command.theme]: command.placements };
                }
                else if (command.action === 'theme') {
                    settings.theme = command.theme;
                    settings.startedAt ??= now;
                }
                else {
                    if (!settings.theme)
                        throw new Error('请先选择探险主题');
                    if (command.action === 'agreement')
                        settings.agreement = { title: command.title, start: ledger.length, fulfilledAt: null };
                    else {
                        if (!settings.agreement || ledger.filter(row => row.receipt.step > settings.agreement.start && allows(row.receipt.sessionId)).length < 5)
                            throw new Error('约定还在积累中，完成五个新目标后再一起安排');
                        settings.agreement.fulfilledAt ??= now;
                    }
                }
                settings.revision++;
                this.db.prepare('INSERT INTO learning_rewards VALUES(?,?) ON CONFLICT(owner) DO UPDATE SET body=excluded.body').run(owner, JSON.stringify(settings));
            }
            if (receipt) {
                const ordinal = this.ledger(owner).filter(row => row.receipt.step <= receipt.step && allows(row.receipt.sessionId)).length;
                receipt = { ...receipt, step: ordinal };
            }
            this.db.exec('COMMIT');
            return { receipt, added };
        }
        catch (error) {
            this.db.exec('ROLLBACK');
            throw error;
        }
    }
}
//# sourceMappingURL=store.js.map